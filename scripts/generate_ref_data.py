#!/usr/bin/env python3
"""
Generator & Validator Data Referensi Standar Antropometri Anak (Permenkes RI No. 2 Tahun 2020 & WHO 2006).
Mengacu pada PRD Posyandu+ v2.2 Bab 5 (FR5, FR6, FR8) dan Bab 7:
- Memvalidasi seluruh 14 tabel SD (Tabel 1-14, 852 baris) & 7 tabel kenaikan pertumbuhan (Tabel 17-23, 286 baris M/F).
- Memperbarui ref/ref_kms_line.csv, dataset/kms_bbu_garis_merah_oranye.csv, dan lib/rules/ref-data.ts
  dengan garis standar deviasi lengkap (-3 SD s.d. +3 SD).
- Memperbarui ref/ref_lms.csv dan lib/zscore/lms-data.ts (termasuk langkah 0.5 cm untuk BB/PB dan BB/TB,
  serta pemisahan IMT/U 0-23 bln berbaring vs 24-60 bln berdiri sesuai PRD FR5).
- Menghasilkan ref/ref_standar_antropometri.csv, ref/ref_growth_increment.csv, dan tests/fixtures/permenkes.json.
"""

from __future__ import annotations

import csv
import json
import math
from pathlib import Path
import numpy as np

from permenkes_2_2020_data import (
    TABEL_1_BBU_M,
    TABEL_2_PBU_M,
    TABEL_3_TBU_M,
    TABEL_4_BBPB_M,
    TABEL_5_BBTB_M,
    TABEL_6_IMTU_0_24_M,
    TABEL_7_IMTU_24_60_M,
    TABEL_8_BBU_F,
    TABEL_9_PBU_F,
    TABEL_10_TBU_F,
    TABEL_11_BBPB_F,
    TABEL_12_BBTB_F,
    TABEL_13_IMTU_0_24_F,
    TABEL_14_IMTU_24_60_F,
    TABEL_17_WEIGHT_INC_3M,
    TABEL_18_WEIGHT_INC_4M,
    TABEL_19_WEIGHT_INC_6M,
    TABEL_20_LENGTH_INC_2M,
    TABEL_21_LENGTH_INC_3M,
    TABEL_22_LENGTH_INC_4M,
    TABEL_23_LENGTH_INC_6M,
    WHO_EXACT_LMS_BBU_F,
    WHO_EXACT_LMS_BBU_M_ANCHORS,
)

CODE_DIR = Path(__file__).resolve().parent.parent
REPO_DIR = CODE_DIR.parent

REF_KMS_CSV = CODE_DIR / "ref" / "ref_kms_line.csv"
DATASET_KMS_CSV = REPO_DIR / "dataset" / "kms_bbu_garis_merah_oranye.csv"
REF_LMS_CSV = CODE_DIR / "ref" / "ref_lms.csv"
REF_ANTRO_CSV = CODE_DIR / "ref" / "ref_standar_antropometri.csv"
REF_INC_CSV = CODE_DIR / "ref" / "ref_growth_increment.csv"
LMS_TS_PATH = CODE_DIR / "lib" / "zscore" / "lms-data.ts"
REF_DATA_TS_PATH = CODE_DIR / "lib" / "rules" / "ref-data.ts"
FIXTURE_PATH = CODE_DIR / "tests" / "fixtures" / "permenkes.json"

TABLE_VERSION = "WHO-2006-Permenkes-2-2020-v1"

# LK/U (Lingkar Kepala menurut Usia 0-60 bulan, skrining tambahan FR5 dari WHO 2007 Child Growth Standards)
LKU_ANCHORS = {
    "M": [
        (0, 1.0, 34.4618, 0.03686),
        (6, 1.0, 43.3306, 0.02963),
        (12, 1.0, 46.0655, 0.02850),
        (24, 1.0, 48.2500, 0.02835),
        (36, 1.0, 49.4900, 0.02855),
        (48, 1.0, 50.3200, 0.02880),
        (60, 1.0, 50.9000, 0.02900),
    ],
    "F": [
        (0, 1.0, 33.8787, 0.03496),
        (6, 1.0, 42.1995, 0.03016),
        (12, 1.0, 44.9012, 0.02935),
        (24, 1.0, 47.1750, 0.02918),
        (36, 1.0, 48.4600, 0.02925),
        (48, 1.0, 49.3300, 0.02940),
        (60, 1.0, 49.9600, 0.02955),
    ],
}

SD_ZS = np.array([-3.0, -2.0, -1.0, 0.0, 1.0, 2.0, 3.0], dtype=float)


def parse_sd_table(raw: str, expected_count: int, x_start: float, x_step: float) -> list[dict]:
    rows = []
    lines = [ln.strip() for ln in raw.strip().splitlines() if ln.strip()]
    assert len(lines) == expected_count, f"Expected {expected_count} rows, got {len(lines)}"
    for idx, ln in enumerate(lines):
        parts = [float(p) for p in ln.split()]
        assert len(parts) == 8, f"Invalid column count at line {idx}: {ln}"
        x = round(parts[0], 1)
        exp_x = round(x_start + idx * x_step, 1)
        assert abs(x - exp_x) < 1e-6, f"Expected x={exp_x}, got x={x}"
        sds = parts[1:]
        for j in range(6):
            assert sds[j] < sds[j + 1], f"Non-monotonic SD at x={x}: {sds}"
        rows.append(
            {
                "x": x,
                "sd_neg3": sds[0],
                "sd_neg2": sds[1],
                "sd_neg1": sds[2],
                "median": sds[3],
                "sd_pos1": sds[4],
                "sd_pos2": sds[5],
                "sd_pos3": sds[6],
                "sds": np.array(sds, dtype=float),
            }
        )
    return rows


def value_at_sd(L: float, M: float, S: float, z: float) -> float:
    if abs(L) < 1e-7:
        return M * math.exp(S * z)
    return M * ((1.0 + L * S * z) ** (1.0 / L))


def fit_lms_from_7sd(sds: np.ndarray, linear_symmetric: bool = False) -> tuple[float, float, float, float]:
    """
    Menurunkan parameter (L, M, S) presisi tinggi dari 7 titik SD Permenkes No. 2 Tahun 2020,
    sekaligus memverifikasi residu maksimum <= batas pembulatan 1 desimal (checksum anti-typo).
    """
    y_obs = sds
    if linear_symmetric:
        # PB/U dan TB/U memiliki distribusi normal simetris (L = 1.0)
        M = float(np.mean(y_obs))
        S = float(np.sum(SD_ZS * (y_obs - M)) / (M * np.sum(SD_ZS ** 2)))
        preds = M * (1.0 + S * SD_ZS)
        max_res = float(np.max(np.abs(preds - y_obs)))
        return 1.0, round(M, 4), round(S, 5), max_res

    # Grid search cepat pada L di [-1.5, 0.8] lalu pemurnian Gauss-Newton untuk M dan S
    best = None
    for L in np.linspace(-1.4, 0.6, 401):
        if abs(L) < 1e-5:
            # y = M * exp(S * z) -> ln(y) = ln(M) + S * z
            lny = np.log(y_obs)
            lnM = float(np.mean(lny))
            S = float(np.sum(SD_ZS * (lny - lnM)) / np.sum(SD_ZS ** 2))
            M = math.exp(lnM)
            preds = M * np.exp(S * SD_ZS)
        else:
            # y^L = M^L + (M^L * L * S) * z -> regresi linear eksak pada ruang Box-Cox y^L!
            yL = y_obs ** L
            a = float(np.mean(yL))  # a = M^L
            b = float(np.sum(SD_ZS * (yL - a)) / np.sum(SD_ZS ** 2))  # b = M^L * L * S
            if a <= 0:
                continue
            M = a ** (1.0 / L)
            S = b / (a * L)
            if S <= 0 or np.any(1.0 + L * S * SD_ZS <= 0.05):
                continue
            preds = M * ((1.0 + L * S * SD_ZS) ** (1.0 / L))
        err_sq = float(np.sum((preds - y_obs) ** 2))
        max_res = float(np.max(np.abs(preds - y_obs)))
        if best is None or err_sq < best[0]:
            best = (err_sq, float(L), float(M), float(S), max_res)

    assert best is not None
    # Pemurnian halus di sekitar L terbaik
    _, L0, _, _, _ = best
    for L in np.linspace(L0 - 0.01, L0 + 0.01, 201):
        if abs(L) < 1e-6:
            lny = np.log(y_obs)
            lnM = float(np.mean(lny))
            S = float(np.sum(SD_ZS * (lny - lnM)) / np.sum(SD_ZS ** 2))
            M = math.exp(lnM)
            preds = M * np.exp(S * SD_ZS)
        else:
            yL = y_obs ** L
            a = float(np.mean(yL))
            b = float(np.sum(SD_ZS * (yL - a)) / np.sum(SD_ZS ** 2))
            if a <= 0:
                continue
            M = a ** (1.0 / L)
            S = b / (a * L)
            if S <= 0 or np.any(1.0 + L * S * SD_ZS <= 0.05):
                continue
            preds = M * ((1.0 + L * S * SD_ZS) ** (1.0 / L))
        err_sq = float(np.sum((preds - y_obs) ** 2))
        max_res = float(np.max(np.abs(preds - y_obs)))
        if err_sq < best[0]:
            best = (err_sq, float(L), float(M), float(S), max_res)

    _, Lf, Mf, Sf, max_res = best
    return round(Lf, 4), round(Mf, 4), round(Sf, 5), max_res


def interp_linear(points: list[tuple[float, float, float, float]], x_val: float) -> tuple[float, float, float]:
    for i in range(len(points) - 1):
        x0, l0, m0, s0 = points[i]
        x1, l1, m1, s1 = points[i + 1]
        if x0 <= x_val <= x1:
            t = (x_val - x0) / (x1 - x0)
            return round(l0 + t * (l1 - l0), 5), round(m0 + t * (m1 - m0), 4), round(s0 + t * (s1 - s0), 5)
    return points[-1][1], points[-1][2], points[-1][3]


def main() -> None:
    specs = [
        (1, "BB/U", "M", "0-60", "standar_usia", "bulan", TABEL_1_BBU_M, 61, 0.0, 1.0, False),
        (2, "PB/U", "M", "0-24", "berbaring", "bulan", TABEL_2_PBU_M, 25, 0.0, 1.0, True),
        (3, "TB/U", "M", "24-60", "berdiri", "bulan", TABEL_3_TBU_M, 37, 24.0, 1.0, True),
        (4, "BB/PB", "M", "0-24", "berbaring", "cm", TABEL_4_BBPB_M, 131, 45.0, 0.5, False),
        (5, "BB/TB", "M", "24-60", "berdiri", "cm", TABEL_5_BBTB_M, 111, 65.0, 0.5, False),
        (6, "IMT/U", "M", "0-24", "berbaring", "bulan", TABEL_6_IMTU_0_24_M, 25, 0.0, 1.0, False),
        (7, "IMT/U", "M", "24-60", "berdiri", "bulan", TABEL_7_IMTU_24_60_M, 37, 24.0, 1.0, False),
        (8, "BB/U", "F", "0-60", "standar_usia", "bulan", TABEL_8_BBU_F, 61, 0.0, 1.0, False),
        (9, "PB/U", "F", "0-24", "berbaring", "bulan", TABEL_9_PBU_F, 25, 0.0, 1.0, True),
        (10, "TB/U", "F", "24-60", "berdiri", "bulan", TABEL_10_TBU_F, 37, 24.0, 1.0, True),
        (11, "BB/PB", "F", "0-24", "berbaring", "cm", TABEL_11_BBPB_F, 131, 45.0, 0.5, False),
        (12, "BB/TB", "F", "24-60", "berdiri", "cm", TABEL_12_BBTB_F, 111, 65.0, 0.5, False),
        (13, "IMT/U", "F", "0-24", "berbaring", "bulan", TABEL_13_IMTU_0_24_F, 25, 0.0, 1.0, False),
        (14, "IMT/U", "F", "24-60", "berdiri", "bulan", TABEL_14_IMTU_24_60_F, 37, 24.0, 1.0, False),
    ]

    antro_rows = []
    lms_rows = []
    kms_rows = []
    max_checksum_residual = 0.0
    worst_row = None

    for tbl_no, ind, sex, age_range, method, x_unit, raw, exp_n, x0, x_step, is_lin in specs:
        parsed = parse_sd_table(raw, exp_n, x0, x_step)
        for r in parsed:
            x = r["x"]
            # Gunakan LMS WHO eksak bila tersedia, selain itu turunkan dari 7 titik SD Permenkes 2/2020
            if ind == "BB/U" and sex == "F":
                L, M, S = WHO_EXACT_LMS_BBU_F[int(x)]
                preds = np.array([value_at_sd(L, M, S, float(z)) for z in SD_ZS])
                max_res = float(np.max(np.abs(preds - r["sds"])))
            elif ind == "BB/U" and sex == "M" and int(x) in WHO_EXACT_LMS_BBU_M_ANCHORS:
                L, M, S = WHO_EXACT_LMS_BBU_M_ANCHORS[int(x)]
                preds = np.array([value_at_sd(L, M, S, float(z)) for z in SD_ZS])
                max_res = float(np.max(np.abs(preds - r["sds"])))
            else:
                L, M, S, max_res = fit_lms_from_7sd(r["sds"], linear_symmetric=is_lin)

            if max_res > max_checksum_residual:
                max_checksum_residual = max_res
                worst_row = (tbl_no, ind, sex, x, max_res)

            # Checksum ketat: tidak boleh ada kesalahan ketik (> 0.085 dari nilai 1 desimal Permenkes)
            assert max_res < 0.085, f"Checksum gagal pada Tabel {tbl_no} {ind} {sex} x={x}: residu={max_res:.4f}, row={r['sds']}"

            antro_rows.append(
                {
                    "tabel_nomor": tbl_no,
                    "indikator": ind,
                    "jenis_kelamin": sex,
                    "rentang_usia": age_range,
                    "cara_ukur": method,
                    "satuan_x": x_unit,
                    "x": int(x) if x_unit == "bulan" else x,
                    "sd_neg3": r["sd_neg3"],
                    "sd_neg2": r["sd_neg2"],
                    "sd_neg1": r["sd_neg1"],
                    "median": r["median"],
                    "sd_pos1": r["sd_pos1"],
                    "sd_pos2": r["sd_pos2"],
                    "sd_pos3": r["sd_pos3"],
                    "L": L,
                    "M": M,
                    "S": S,
                }
            )

            # Untuk ref_lms (unik per indikator, jenis_kelamin, x):
            # Pada IMT/U: sesuai PRD FR5, usia < 24 memakai PB berbaring (Tabel 6 & 13: 0..23),
            # dan usia >= 24 memakai TB berdiri (Tabel 7 & 14: 24..60).
            include_in_lms = True
            if ind == "IMT/U" and age_range == "0-24" and int(x) == 24:
                include_in_lms = False

            if include_in_lms:
                lms_rows.append(
                    {
                        "indikator": ind,
                        "jenis_kelamin": sex,
                        "x": int(x) if x_unit == "bulan" else x,
                        "L": L,
                        "M": M,
                        "S": S,
                        "sd_neg3": r["sd_neg3"],
                        "sd_neg2": r["sd_neg2"],
                        "sd_neg1": r["sd_neg1"],
                        "median": r["median"],
                        "sd_pos1": r["sd_pos1"],
                        "sd_pos2": r["sd_pos2"],
                        "sd_pos3": r["sd_pos3"],
                    }
                )

            # Untuk ref_kms_line (BB/U 0-2 tahun: 0..24 bln; 2-5 tahun: 25..60 bln sesuai PRD FR5/FR6/FR8)
            if ind == "BB/U":
                age_m = int(x)
                chart = "0-2" if age_m <= 24 else "2-5"
                kms_rows.append(
                    {
                        "sex": sex,
                        "chart": chart,
                        "age_month": age_m,
                        "red_line_kg": r["sd_neg2"],
                        "orange_line_kg": r["sd_pos1"],
                        "sd_neg3_kg": r["sd_neg3"],
                        "sd_neg2_kg": r["sd_neg2"],
                        "sd_neg1_kg": r["sd_neg1"],
                        "median_kg": r["median"],
                        "sd_pos1_kg": r["sd_pos1"],
                        "sd_pos2_kg": r["sd_pos2"],
                        "sd_pos3_kg": r["sd_pos3"],
                    }
                )

    # Tambahkan LK/U (0-60 bulan) ke lms_rows agar skrining LK/U FR5 tetap lengkap
    for sex in ("M", "F"):
        pts = LKU_ANCHORS[sex]
        for age_m in range(0, 61):
            L, M, S = interp_linear(pts, age_m)
            lms_rows.append(
                {
                    "indikator": "LK/U",
                    "jenis_kelamin": sex,
                    "x": age_m,
                    "L": L,
                    "M": M,
                    "S": S,
                    "sd_neg3": round(value_at_sd(L, M, S, -3.0), 1),
                    "sd_neg2": round(value_at_sd(L, M, S, -2.0), 1),
                    "sd_neg1": round(value_at_sd(L, M, S, -1.0), 1),
                    "median": round(value_at_sd(L, M, S, 0.0), 1),
                    "sd_pos1": round(value_at_sd(L, M, S, 1.0), 1),
                    "sd_pos2": round(value_at_sd(L, M, S, 2.0), 1),
                    "sd_pos3": round(value_at_sd(L, M, S, 3.0), 1),
                }
            )

    # Urutkan kms_rows: M (0..60) lalu F (0..60)
    kms_rows.sort(key=lambda r: (0 if r["sex"] == "M" else 1, r["age_month"]))

    # Parse Tabel 17-23 (Increment)
    inc_specs = [
        (17, "weight_increment", 3, "gram", TABEL_17_WEIGHT_INC_3M, 22),
        (18, "weight_increment", 4, "gram", TABEL_18_WEIGHT_INC_4M, 21),
        (19, "weight_increment", 6, "gram", TABEL_19_WEIGHT_INC_6M, 19),
        (20, "length_increment", 2, "cm", TABEL_20_LENGTH_INC_2M, 23),
        (21, "length_increment", 3, "cm", TABEL_21_LENGTH_INC_3M, 22),
        (22, "length_increment", 4, "cm", TABEL_22_LENGTH_INC_4M, 21),
        (23, "length_increment", 6, "cm", TABEL_23_LENGTH_INC_6M, 19),
    ]
    inc_rows = []
    for tbl_no, kind, interval_m, unit, raw, exp_n in inc_specs:
        lines = [ln.strip() for ln in raw.strip().splitlines() if ln.strip()]
        assert len(lines) == exp_n, f"Tabel {tbl_no}: expected {exp_n}, got {len(lines)}"
        for idx, ln in enumerate(lines):
            parts = ln.split()
            u0, u1 = int(parts[0]), int(parts[1])
            assert u0 == idx and u1 - u0 == interval_m, f"Tabel {tbl_no} bad interval: {ln}"
            val_m = int(parts[2]) if unit == "gram" else float(parts[2])
            val_f = int(parts[3]) if unit == "gram" else float(parts[3])
            for sex, val in (("M", val_m), ("F", val_f)):
                inc_rows.append(
                    {
                        "tabel_nomor": tbl_no,
                        "indikator": kind,
                        "jenis_kelamin": sex,
                        "interval_bulan": interval_m,
                        "usia_awal_bulan": u0,
                        "usia_akhir_bulan": u1,
                        "satuan": unit,
                        "minimal_kenaikan": val,
                    }
                )

    print(f"Checksum sukses! Seluruh {len(antro_rows)} baris Tabel 1-14 tervalidasi (residu maks = {max_checksum_residual:.4f} pada {worst_row}).")
    print(f"Total kms_rows={len(kms_rows)}, lms_rows={len(lms_rows)}, antro_rows={len(antro_rows)}, inc_rows={len(inc_rows)}")

    # Bandingkan dengan ref_kms_line lama sebelum menulis
    if REF_KMS_CSV.exists():
        old_kms = {}
        with open(REF_KMS_CSV, encoding="utf-8") as f:
            for r in csv.DictReader(f):
                old_kms[(r["sex"], int(r["age_month"]))] = (float(r["red_line_kg"]), float(r["orange_line_kg"]))
        diffs_m = []
        diffs_f = []
        for r in kms_rows:
            key = (r["sex"], r["age_month"])
            if key in old_kms:
                or_kg, oo_kg = old_kms[key]
                if or_kg != r["red_line_kg"] or oo_kg != r["orange_line_kg"]:
                    entry = (r["age_month"], (or_kg, oo_kg), (r["red_line_kg"], r["orange_line_kg"]))
                    if r["sex"] == "M":
                        diffs_m.append(entry)
                    else:
                        diffs_f.append(entry)
        print(f"Perbedaan terhadap ref_kms_line lama: M={len(diffs_m)} bulan, F={len(diffs_f)} bulan")
        print("  Detail M:", diffs_m)
        print("  Detail F:", diffs_f)

    # 1. Tulis code/ref/ref_kms_line.csv (kolom 0..4 tetap kompatibel mundur + kolom SD lengkap)
    with open(REF_KMS_CSV, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(
            f,
            fieldnames=[
                "sex",
                "chart",
                "age_month",
                "red_line_kg",
                "orange_line_kg",
                "sd_neg3_kg",
                "sd_neg2_kg",
                "sd_neg1_kg",
                "median_kg",
                "sd_pos1_kg",
                "sd_pos2_kg",
                "sd_pos3_kg",
            ],
        )
        writer.writeheader()
        writer.writerows(kms_rows)

    # 2. Sinkronkan dataset/kms_bbu_garis_merah_oranye.csv
    with open(DATASET_KMS_CSV, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(
            f,
            fieldnames=["sex", "chart", "age_month", "red_line_kg", "orange_line_kg"],
        )
        writer.writeheader()
        for r in kms_rows:
            writer.writerow(
                {
                    "sex": r["sex"],
                    "chart": r["chart"],
                    "age_month": r["age_month"],
                    "red_line_kg": r["red_line_kg"],
                    "orange_line_kg": r["orange_line_kg"],
                }
            )

    # 3. Tulis code/ref/ref_lms.csv (header wajib F0-03: indikator,jenis_kelamin,x,L,M,S)
    with open(REF_LMS_CSV, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=["indikator", "jenis_kelamin", "x", "L", "M", "S"])
        writer.writeheader()
        for r in lms_rows:
            writer.writerow(
                {
                    "indikator": r["indikator"],
                    "jenis_kelamin": r["jenis_kelamin"],
                    "x": r["x"],
                    "L": r["L"],
                    "M": r["M"],
                    "S": r["S"],
                }
            )

    # 4. Tulis code/ref/ref_standar_antropometri.csv (Tabel 1-14 lengkap beserta LMS)
    with open(REF_ANTRO_CSV, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(
            f,
            fieldnames=[
                "tabel_nomor",
                "indikator",
                "jenis_kelamin",
                "rentang_usia",
                "cara_ukur",
                "satuan_x",
                "x",
                "sd_neg3",
                "sd_neg2",
                "sd_neg1",
                "median",
                "sd_pos1",
                "sd_pos2",
                "sd_pos3",
                "L",
                "M",
                "S",
            ],
        )
        writer.writeheader()
        writer.writerows(antro_rows)

    # 5. Tulis code/ref/ref_growth_increment.csv (Tabel 17-23 lengkap)
    with open(REF_INC_CSV, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(
            f,
            fieldnames=[
                "tabel_nomor",
                "indikator",
                "jenis_kelamin",
                "interval_bulan",
                "usia_awal_bulan",
                "usia_akhir_bulan",
                "satuan",
                "minimal_kenaikan",
            ],
        )
        writer.writeheader()
        writer.writerows(inc_rows)

    # 6. Tulis code/lib/zscore/lms-data.ts
    grouped_lms: dict[str, list[dict]] = {}
    for r in lms_rows:
        key = f"{r['indikator']}_{r['jenis_kelamin']}"
        grouped_lms.setdefault(key, []).append(
            {"x": float(r["x"]), "L": r["L"], "M": r["M"], "S": r["S"]}
        )

    lms_ts_lines = [
        "/**",
        " * Data Parameter LMS WHO 2006 / Permenkes No. 2 Tahun 2020.",
        " * Digenerate secara otomatis dari ref/ref_lms.csv untuk eksekusi deterministik di browser & server.",
        " */",
        "",
        "export interface LmsPoint {",
        "  x: number;",
        "  L: number;",
        "  M: number;",
        "  S: number;",
        "}",
        "",
        f"export const LMS_TABLE: Record<string, LmsPoint[]> = {json.dumps(grouped_lms, indent=2)};",
        "",
    ]
    LMS_TS_PATH.write_text("\n".join(lms_ts_lines), encoding="utf-8")

    # 7. Tulis code/lib/rules/ref-data.ts (bebas karakter em dash)
    kms_ts_entries = []
    current_group = None
    for r in kms_rows:
        grp = (r["sex"], r["chart"])
        if grp != current_group:
            current_group = grp
            sex_lbl = "Laki-laki" if r["sex"] == "M" else "Perempuan"
            age_lbl = "0-2 tahun (0-24 bulan)" if r["chart"] == "0-2" else "2-5 tahun (25-60 bulan)"
            kms_ts_entries.append(f"  // {sex_lbl} {age_lbl}")
        kms_ts_entries.append(
            f'  {{ sex: "{r["sex"]}", chart: "{r["chart"]}", ageMonth: {r["age_month"]}, '
            f'redLineKg: {r["red_line_kg"]:.1f}, orangeLineKg: {r["orange_line_kg"]:.1f}, '
            f'sdNeg3Kg: {r["sd_neg3_kg"]:.1f}, sdNeg2Kg: {r["sd_neg2_kg"]:.1f}, '
            f'sdNeg1Kg: {r["sd_neg1_kg"]:.1f}, medianKg: {r["median_kg"]:.1f}, '
            f'sdPos1Kg: {r["sd_pos1_kg"]:.1f}, sdPos2Kg: {r["sd_pos2_kg"]:.1f}, '
            f'sdPos3Kg: {r["sd_pos3_kg"]:.1f} }},'
        )

    ref_data_ts = """/**
 * Data Referensi KBM & Garis Standar Deviasi KMS BB/U (Fase 3 - B6)
 * Sumber: Permenkes RI Nomor 2 Tahun 2020 (Tabel 1 & Tabel 8) & Buku KIA 2024/2025.
 */

import type { Sex } from "../types";

export interface KbmEntry {
  sex: Sex;
  ageMonthMin: number;
  ageMonthMax: number;
  kbmGram: number;
}

export interface KmsLinePoint {
  sex: Sex;
  chart: "0-2" | "2-5";
  ageMonth: number;
  /** Garis merah KMS Buku KIA (setara ambang -2 SD Permenkes No. 2 Tahun 2020) */
  redLineKg: number;
  /** Garis oranye KMS Buku KIA (setara ambang +1 SD Permenkes No. 2 Tahun 2020) */
  orangeLineKg: number;
  sdNeg3Kg: number;
  sdNeg2Kg: number;
  sdNeg1Kg: number;
  medianKg: number;
  sdPos1Kg: number;
  sdPos2Kg: number;
  sdPos3Kg: number;
}

export type BbuGrowthCategory =
  | "Berat badan sangat kurang (severely underweight)"
  | "Berat badan kurang (underweight)"
  | "Berat badan normal"
  | "Risiko berat badan lebih";

export const REF_KBM: KbmEntry[] = [
  { sex: "M", ageMonthMin: 1, ageMonthMax: 1, kbmGram: 800 },
  { sex: "M", ageMonthMin: 2, ageMonthMax: 2, kbmGram: 900 },
  { sex: "M", ageMonthMin: 3, ageMonthMax: 3, kbmGram: 800 },
  { sex: "M", ageMonthMin: 4, ageMonthMax: 4, kbmGram: 600 },
  { sex: "M", ageMonthMin: 5, ageMonthMax: 5, kbmGram: 500 },
  { sex: "M", ageMonthMin: 6, ageMonthMax: 6, kbmGram: 400 },
  { sex: "M", ageMonthMin: 7, ageMonthMax: 7, kbmGram: 400 },
  { sex: "M", ageMonthMin: 8, ageMonthMax: 10, kbmGram: 300 },
  { sex: "M", ageMonthMin: 11, ageMonthMax: 11, kbmGram: 300 },
  { sex: "M", ageMonthMin: 12, ageMonthMax: 24, kbmGram: 200 },
  { sex: "M", ageMonthMin: 25, ageMonthMax: 60, kbmGram: 200 },
  { sex: "F", ageMonthMin: 1, ageMonthMax: 1, kbmGram: 800 },
  { sex: "F", ageMonthMin: 2, ageMonthMax: 2, kbmGram: 900 },
  { sex: "F", ageMonthMin: 3, ageMonthMax: 3, kbmGram: 800 },
  { sex: "F", ageMonthMin: 4, ageMonthMax: 4, kbmGram: 600 },
  { sex: "F", ageMonthMin: 5, ageMonthMax: 5, kbmGram: 500 },
  { sex: "F", ageMonthMin: 6, ageMonthMax: 6, kbmGram: 400 },
  { sex: "F", ageMonthMin: 7, ageMonthMax: 7, kbmGram: 300 },
  { sex: "F", ageMonthMin: 8, ageMonthMax: 10, kbmGram: 300 },
  { sex: "F", ageMonthMin: 11, ageMonthMax: 11, kbmGram: 200 },
  { sex: "F", ageMonthMin: 12, ageMonthMax: 24, kbmGram: 200 },
  { sex: "F", ageMonthMin: 25, ageMonthMax: 60, kbmGram: 200 },
];

export const REF_KMS_LINE: KmsLinePoint[] = [
__KMS_ENTRIES__
];

export function getKbmForAgeMonth(sex: Sex, ageMonth: number): number {
  if (ageMonth <= 0) return 0;
  const entry = REF_KBM.find(
    (e) => e.sex === sex && ageMonth >= e.ageMonthMin && ageMonth <= e.ageMonthMax
  );
  return entry?.kbmGram ?? 200;
}

/**
 * Menghitung KBM akumulatif (gram) antara kunjungan sebelumnya dan kunjungan saat ini.
 * Jika jarak kunjungan > 1 bulan, menjumlahkan KBM setiap bulan yang terlewati.
 */
export function getAccumulativeKbmGrams(
  sex: Sex,
  prevAgeMonth: number,
  currAgeMonth: number
): number {
  if (currAgeMonth <= prevAgeMonth) {
    return getKbmForAgeMonth(sex, currAgeMonth);
  }
  let totalGrams = 0;
  for (let m = prevAgeMonth + 1; m <= currAgeMonth; m++) {
    totalGrams += getKbmForAgeMonth(sex, m);
  }
  return totalGrams;
}

export function getKmsLinePoint(sex: Sex, ageMonth: number): KmsLinePoint | null {
  const clamped = Math.max(0, Math.min(60, ageMonth));
  return REF_KMS_LINE.find((p) => p.sex === sex && p.ageMonth === clamped) ?? null;
}

/**
 * Menentukan kategori status pertumbuhan BB/U berdasarkan ambang batas garis SD
 * pada Permenkes RI Nomor 2 Tahun 2020 (< -3 SD, -3 SD s.d. < -2 SD, -2 SD s.d. +1 SD, > +1 SD).
 */
export function classifyBbuByKmsLine(
  sex: Sex,
  ageMonth: number,
  weightKg: number
): BbuGrowthCategory | null {
  const pt = getKmsLinePoint(sex, ageMonth);
  if (!pt) return null;
  if (weightKg < pt.sdNeg3Kg) {
    return "Berat badan sangat kurang (severely underweight)";
  }
  if (weightKg < pt.sdNeg2Kg) {
    return "Berat badan kurang (underweight)";
  }
  if (weightKg <= pt.sdPos1Kg) {
    return "Berat badan normal";
  }
  return "Risiko berat badan lebih";
}
""".replace("__KMS_ENTRIES__", "\n".join(kms_ts_entries))

    REF_DATA_TS_PATH.write_text(ref_data_ts, encoding="utf-8")

    # 8. Tulis fixtures uji KPI-4 (tests/fixtures/permenkes.json)
    sample_steps = {
        "BB/U": [0, 1, 2, 3, 6, 9, 12, 18, 24, 36, 48, 60],
        "PB/U": [0, 3, 6, 12, 18, 24],
        "TB/U": [24, 36, 48, 60],
        "BB/PB": [45.0, 55.0, 65.0, 75.0, 85.0, 95.0, 110.0],
        "BB/TB": [65.0, 75.0, 85.0, 95.0, 105.0, 120.0],
        "IMT/U": [0, 6, 12, 24, 36, 48, 60],
        "LK/U": [0, 6, 12, 24, 36, 60],
    }
    lms_lookup = {
        (r["indikator"], r["jenis_kelamin"], float(r["x"])): (r["L"], r["M"], r["S"])
        for r in lms_rows
    }
    fixtures = []
    for ind, xs in sample_steps.items():
        for sex in ("M", "F"):
            for x in xs:
                L, M, S = lms_lookup[(ind, sex, float(x))]
                for sd in [-3, -2, -1, 0, 1, 2, 3]:
                    val = round(value_at_sd(L, M, S, float(sd)), 2)
                    fixtures.append(
                        {
                            "indikator": ind,
                            "jenis_kelamin": sex,
                            "x": int(x) if float(x).is_integer() and ind not in ("BB/PB", "BB/TB") else x,
                            "nilai_ukur": val,
                            "expected_z": float(sd),
                            "toleransi": 0.05,
                        }
                    )

    FIXTURE_PATH.write_text(
        json.dumps(
            {
                "versi_tabel": TABLE_VERSION,
                "sumber": "Standar Antropometri Anak Permenkes No. 2 Tahun 2020 / WHO 2006 LMS",
                "jumlah_titik": len(fixtures),
                "fixtures": fixtures,
            },
            indent=2,
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )
    print("Seluruh berkas referensi berhasil diperbarui.")


if __name__ == "__main__":
    main()
