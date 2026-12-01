import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  buildKmsTabModel,
  computeNtByMeasurementId,
  SD_LEVELS_ORDER,
} from "../lib/kms/chart-data";
import { getKmsLinePoint } from "../lib/rules/ref-data";
import type { Measurement } from "../lib/types";

const ROOT = path.resolve(__dirname, "..");

const SAMPLE_MEASUREMENTS: Measurement[] = [
  {
    id: "m-18",
    child_id: "child-test",
    tgl_ukur: "2026-01-10",
    usia_bulan: 18,
    bb_kg: 10.2,
    pb_tb_cm: 80.5,
    cara_ukur: "berbaring",
    lk_cm: null,
    lila_cm: null,
    imunisasi: null,
    asi_eksklusif: null,
    sumber: "manual",
    verified_by: "user-1",
    verified_at: "2026-01-10T08:00:00.000Z",
    foto_ref: null,
  },
  {
    id: "m-24",
    child_id: "child-test",
    tgl_ukur: "2026-07-10",
    usia_bulan: 24,
    bb_kg: 11.5,
    pb_tb_cm: 85.7,
    cara_ukur: "berdiri",
    lk_cm: null,
    lila_cm: null,
    imunisasi: null,
    asi_eksklusif: null,
    sumber: "manual",
    verified_by: "user-1",
    verified_at: "2026-07-10T08:00:00.000Z",
    foto_ref: null,
  },
  {
    id: "m-30",
    child_id: "child-test",
    tgl_ukur: "2027-01-10",
    usia_bulan: 30,
    bb_kg: 12.7,
    pb_tb_cm: 90.2,
    cara_ukur: "berdiri",
    lk_cm: null,
    lila_cm: null,
    imunisasi: null,
    asi_eksklusif: null,
    sumber: "manual",
    verified_by: "user-1",
    verified_at: "2027-01-10T08:00:00.000Z",
    foto_ref: null,
  },
];

describe("Issue #23 - Penyesuaian Ulang Grafik Z-Score & KMS Digital Permenkes No. 2 Tahun 2020", () => {
  it("Tab KMS BB/U merender 7 kurva standar deviasi (-3 SD s.d. +3 SD) dan memulai rentang 2-5 tahun dari bulan ke-24", () => {
    const ntMap = computeNtByMeasurementId(SAMPLE_MEASUREMENTS, "F");

    const model02 = buildKmsTabModel({
      tab: "bbu",
      sex: "F",
      kmsRange: "0-2",
      sortedMeasurements: SAMPLE_MEASUREMENTS,
      ntByMeasurementId: ntMap,
    });

    expect(model02.sdCurves.map((c) => c.z)).toEqual([...SD_LEVELS_ORDER]);
    for (const curve of model02.sdCurves) {
      expect(curve.data).toHaveLength(25);
      expect(curve.data[0]?.x).toBe(0);
      expect(curve.data[curve.data.length - 1]?.x).toBe(24);
    }

    const pt12 = getKmsLinePoint("F", 12)!;
    const redCurve02 = model02.sdCurves.find((c) => c.z === -2)!;
    const orangeCurve02 = model02.sdCurves.find((c) => c.z === 1)!;
    const neg3Curve02 = model02.sdCurves.find((c) => c.z === -3)!;
    expect(redCurve02.data.find((d) => d.x === 12)?.y).toBe(pt12.redLineKg);
    expect(orangeCurve02.data.find((d) => d.x === 12)?.y).toBe(pt12.orangeLineKg);
    expect(neg3Curve02.data.find((d) => d.x === 12)?.y).toBe(pt12.sdNeg3Kg);

    const model25 = buildKmsTabModel({
      tab: "bbu",
      sex: "F",
      kmsRange: "2-5",
      sortedMeasurements: SAMPLE_MEASUREMENTS,
      ntByMeasurementId: ntMap,
    });

    expect(model25.sdCurves.map((c) => c.z)).toEqual([...SD_LEVELS_ORDER]);
    for (const curve of model25.sdCurves) {
      expect(curve.data).toHaveLength(37); // bulan 24..60 inklusif
      expect(curve.data[0]?.x).toBe(24);
      expect(curve.data[curve.data.length - 1]?.x).toBe(60);
    }
    // Bulan ke-24 termasuk dalam plot titik anak rentang 24-60
    expect(model25.childPoints.map((p) => p.x)).toEqual([24, 30]);
  });

  it("Tab PB/TB per Usia & BB per PB/TB menampilkan seluruh 7 kurva standar (-3 SD s.d. +3 SD) dan titik akhir utuh", () => {
    const ntMap = computeNtByMeasurementId(SAMPLE_MEASUREMENTS, "M");

    const pbu = buildKmsTabModel({
      tab: "pbtbu",
      sex: "M",
      kmsRange: "0-2",
      sortedMeasurements: SAMPLE_MEASUREMENTS,
      ntByMeasurementId: ntMap,
    });
    expect(pbu.sdCurves.map((c) => c.z)).toEqual([...SD_LEVELS_ORDER]);
    expect(pbu.sdCurves[0]?.data[0]?.x).toBe(0);
    expect(pbu.sdCurves[0]?.data.at(-1)?.x).toBe(24);

    const tbu = buildKmsTabModel({
      tab: "pbtbu",
      sex: "M",
      kmsRange: "2-5",
      sortedMeasurements: SAMPLE_MEASUREMENTS,
      ntByMeasurementId: ntMap,
    });
    expect(tbu.sdCurves.map((c) => c.z)).toEqual([...SD_LEVELS_ORDER]);
    expect(tbu.sdCurves[0]?.data[0]?.x).toBe(24);
    expect(tbu.sdCurves[0]?.data.at(-1)?.x).toBe(60);

    const bbpb = buildKmsTabModel({
      tab: "bbpbtb",
      sex: "M",
      kmsRange: "0-2",
      sortedMeasurements: SAMPLE_MEASUREMENTS,
      ntByMeasurementId: ntMap,
    });
    expect(bbpb.sdCurves.map((c) => c.z)).toEqual([...SD_LEVELS_ORDER]);
    expect(bbpb.sdCurves[0]?.data[0]?.x).toBe(45);
    expect(bbpb.sdCurves[0]?.data.at(-1)?.x).toBe(110);

    const bbtb = buildKmsTabModel({
      tab: "bbpbtb",
      sex: "M",
      kmsRange: "2-5",
      sortedMeasurements: SAMPLE_MEASUREMENTS,
      ntByMeasurementId: ntMap,
    });
    expect(bbtb.sdCurves.map((c) => c.z)).toEqual([...SD_LEVELS_ORDER]);
    expect(bbtb.sdCurves[0]?.data[0]?.x).toBe(65);
    expect(bbtb.sdCurves[0]?.data.at(-1)?.x).toBe(120);

    // Pastikan urutan kurva konsisten meningkat dari -3 SD ke +3 SD pada titik awal
    const firstYValues = [...bbtb.sdCurves].reverse().map((c) => c.data[0]!.y);
    for (let i = 1; i < firstYValues.length; i++) {
      expect(firstYValues[i]!).toBeGreaterThan(firstYValues[i - 1]!);
    }
  });

  it("KmsChart.tsx memenuhi aksesibilitas, rentang 24-60 Bln, keterangan ambang batas, dan bebas em dash", () => {
    const kmsChartSource = fs.readFileSync(
      path.join(ROOT, "components/kms/KmsChart.tsx"),
      "utf-8"
    );
    const chartDataSource = fs.readFileSync(
      path.join(ROOT, "lib/kms/chart-data.ts"),
      "utf-8"
    );

    expect(kmsChartSource).toContain("24-60 Bln");
    expect(kmsChartSource).not.toContain("25-60 Bln");
    expect(kmsChartSource).toContain('role="tablist"');
    expect(kmsChartSource).toContain('role="tab"');
    expect(kmsChartSource).toContain('role="tabpanel"');
    expect(kmsChartSource).toContain("aria-selected");
    expect(kmsChartSource).toContain("aria-pressed");
    expect(kmsChartSource).toContain("min-h-[48px]");
    expect(kmsChartSource).toContain("prefers-reduced-motion");
    expect(kmsChartSource).toContain("<figcaption");
    expect(kmsChartSource).toContain("Ambang Batas");

    for (const src of [kmsChartSource, chartDataSource]) {
      expect(src.includes("\u2014")).toBe(false);
    }
  });
});
