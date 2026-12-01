import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  REF_KMS_LINE,
  classifyBbuByKmsLine,
  getKmsLinePoint,
} from "../lib/rules/ref-data";
import { calculateZScore, getLmsParameters } from "../lib/zscore";

const ROOT = path.resolve(__dirname, "..");

describe("Referensi Standar Antropometri Anak - Permenkes RI Nomor 2 Tahun 2020", () => {
  it("memuat garis standar deviasi lengkap (-3 SD s.d. +3 SD) untuk anak perempuan 0-2 tahun dan 2-5 tahun sesuai Tabel 8 Permenkes 2/2020", () => {
    const f0 = getKmsLinePoint("F", 0);
    expect(f0).toMatchObject({
      sex: "F",
      chart: "0-2",
      ageMonth: 0,
      redLineKg: 2.4,
      orangeLineKg: 3.7,
      sdNeg3Kg: 2.0,
      sdNeg2Kg: 2.4,
      sdNeg1Kg: 2.8,
      medianKg: 3.2,
      sdPos1Kg: 3.7,
      sdPos2Kg: 4.2,
      sdPos3Kg: 4.8,
    });

    const f12 = getKmsLinePoint("F", 12);
    expect(f12).toMatchObject({
      chart: "0-2",
      sdNeg3Kg: 6.3,
      sdNeg2Kg: 7.0,
      sdNeg1Kg: 7.9,
      medianKg: 8.9,
      sdPos1Kg: 10.1,
      sdPos2Kg: 11.5,
      sdPos3Kg: 13.1,
    });

    const f24 = getKmsLinePoint("F", 24);
    expect(f24).toMatchObject({
      chart: "0-2",
      sdNeg3Kg: 8.1,
      sdNeg2Kg: 9.0,
      sdNeg1Kg: 10.2,
      medianKg: 11.5,
      sdPos1Kg: 13.0,
      sdPos2Kg: 14.8,
      sdPos3Kg: 17.0,
    });

    const f25 = getKmsLinePoint("F", 25);
    expect(f25).toMatchObject({
      chart: "2-5",
      sdNeg3Kg: 8.2,
      sdNeg2Kg: 9.2,
      sdNeg1Kg: 10.3,
      medianKg: 11.7,
      sdPos1Kg: 13.3,
      sdPos2Kg: 15.1,
      sdPos3Kg: 17.3,
    });

    const f36 = getKmsLinePoint("F", 36);
    expect(f36).toMatchObject({
      chart: "2-5",
      sdNeg3Kg: 9.6,
      sdNeg2Kg: 10.8,
      sdNeg1Kg: 12.2,
      medianKg: 13.9,
      sdPos1Kg: 15.8,
      sdPos2Kg: 18.1,
      sdPos3Kg: 20.9,
    });

    const f48 = getKmsLinePoint("F", 48);
    expect(f48).toMatchObject({
      chart: "2-5",
      sdNeg3Kg: 10.9,
      sdNeg2Kg: 12.3,
      sdNeg1Kg: 14.0,
      medianKg: 16.1,
      sdPos1Kg: 18.5,
      sdPos2Kg: 21.5,
      sdPos3Kg: 25.2,
    });

    const f60 = getKmsLinePoint("F", 60);
    expect(f60).toMatchObject({
      chart: "2-5",
      sdNeg3Kg: 12.1,
      sdNeg2Kg: 13.7,
      sdNeg1Kg: 15.8,
      medianKg: 18.2,
      sdPos1Kg: 21.2,
      sdPos2Kg: 24.9,
      sdPos3Kg: 29.5,
    });

    // Pastikan seluruh 122 baris REF_KMS_LINE monoton ketat antar SD dan selaras dengan garis merah/oranye
    expect(REF_KMS_LINE.length).toBe(122);
    for (const row of REF_KMS_LINE) {
      expect(row.redLineKg).toBe(row.sdNeg2Kg);
      expect(row.orangeLineKg).toBe(row.sdPos1Kg);
      expect(row.sdNeg3Kg).toBeLessThan(row.sdNeg2Kg);
      expect(row.sdNeg2Kg).toBeLessThan(row.sdNeg1Kg);
      expect(row.sdNeg1Kg).toBeLessThan(row.medianKg);
      expect(row.medianKg).toBeLessThan(row.sdPos1Kg);
      expect(row.sdPos1Kg).toBeLessThan(row.sdPos2Kg);
      expect(row.sdPos2Kg).toBeLessThan(row.sdPos3Kg);
    }
  });

  it("mengklasifikasikan pertumbuhan BB/U sesuai ambang batas Permenkes No. 2 Tahun 2020", () => {
    // Perempuan 24 bln: -3 SD = 8.1, -2 SD = 9.0, +1 SD = 13.0
    expect(classifyBbuByKmsLine("F", 24, 8.0)).toBe(
      "Berat badan sangat kurang (severely underweight)"
    );
    expect(classifyBbuByKmsLine("F", 24, 8.1)).toBe(
      "Berat badan kurang (underweight)"
    );
    expect(classifyBbuByKmsLine("F", 24, 9.0)).toBe("Berat badan normal");
    expect(classifyBbuByKmsLine("F", 24, 13.0)).toBe("Berat badan normal");
    expect(classifyBbuByKmsLine("F", 24, 13.1)).toBe("Risiko berat badan lebih");
  });

  it("menyediakan tabel lengkap ref_standar_antropometri.csv (Tabel 1-14) dan ref_growth_increment.csv (Tabel 17-23)", () => {
    const antroLines = fs
      .readFileSync(path.join(ROOT, "ref/ref_standar_antropometri.csv"), "utf-8")
      .replace(/\r/g, "")
      .trim()
      .split("\n");
    // 1 header + 854 baris (Tabel 1..14)
    expect(antroLines.length).toBe(855);

    const incLines = fs
      .readFileSync(path.join(ROOT, "ref/ref_growth_increment.csv"), "utf-8")
      .replace(/\r/g, "")
      .trim()
      .split("\n");
    // 1 header + 294 baris (Tabel 17..23 untuk M & F)
    expect(incLines.length).toBe(295);

    // Pastikan resolusi 0.5 cm tersedia di LMS BB/PB dan BB/TB tanpa perlu interpolasi kasar
    expect(getLmsParameters("BB/PB", "F", 72.5)).not.toBeNull();
    expect(getLmsParameters("BB/TB", "F", 88.5)).not.toBeNull();

    // Pastikan IMT/U usia >= 24 bulan memakai standar berdiri (Tabel 7 & Tabel 14 Permenkes 2/2020)
    const imtM24 = calculateZScore("IMT/U", "M", 24, 16.0);
    const imtF24 = calculateZScore("IMT/U", "F", 24, 15.7);
    expect(Math.abs(imtM24.zScore ?? 99)).toBeLessThan(0.05);
    expect(Math.abs(imtF24.zScore ?? 99)).toBeLessThan(0.05);
  });

  it("migrasi 007_permenkes_2_2020_reference.sql dan berkas baru bebas karakter em dash", () => {
    const files = [
      "supabase/migrations/007_permenkes_2_2020_reference.sql",
      "lib/rules/ref-data.ts",
      "scripts/seed_db.ts",
    ];
    for (const rel of files) {
      const content = fs.readFileSync(path.join(ROOT, rel), "utf-8");
      expect(content.includes("\u2014"), `Em dash ditemukan pada ${rel}`).toBe(false);
    }
  });
});
