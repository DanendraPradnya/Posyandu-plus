/**
 * Helper Data Grafik KMS & Kurva Standar Deviasi (-3 SD s.d. +3 SD)
 * Sumber referensi: Permenkes RI Nomor 2 Tahun 2020 & Buku KIA.
 */

import { REF_KMS_LINE, getAccumulativeKbmGrams } from "@/lib/rules/ref-data";
import { applyMeasurementMethodCorrection, classifyZScore } from "@/lib/zscore";
import { calculateZScore } from "@/lib/zscore/lms";
import { LMS_TABLE, type LmsPoint } from "@/lib/zscore/lms-data";
import type { IndicatorType, Measurement, Sex } from "@/lib/types";

export type KmsChartTab = "bbu" | "pbtbu" | "bbpbtb";
export type KmsAgeRange = "0-2" | "2-5";
export type SdZLevel = 3 | 2 | 1 | 0 | -1 | -2 | -3;

export interface ChartXYPoint {
  x: number;
  y: number;
  tgl?: string;
  usiaBulan?: number;
  nt?: "N" | "T" | "-";
  zScore?: number | null;
  klasifikasi?: string;
}

export interface SdCurveSeries {
  z: SdZLevel;
  label: string;
  shortLabel: string;
  meaning: string;
  color: string;
  dash: number[];
  borderWidth: number;
  isPrimaryThreshold: boolean;
  data: { x: number; y: number }[];
}

export interface ThresholdGuideItem {
  range: string;
  label: string;
  tone: "kritis" | "berisiko" | "waspada" | "normal";
}

export interface KmsTabChartModel {
  tab: KmsChartTab;
  indicatorLabel: string;
  title: string;
  subtitle: string;
  xAxisLabel: string;
  yAxisLabel: string;
  childDatasetLabel: string;
  childPoints: ChartXYPoint[];
  sdCurves: SdCurveSeries[];
  thresholdGuide: ThresholdGuideItem[];
  emptyRangeNotice: string | null;
}

export const SD_LEVELS_ORDER: readonly SdZLevel[] = [3, 2, 1, 0, -1, -2, -3];

interface SdStyleSpec {
  shortLabel: string;
  label: string;
  meaning: string;
  color: string;
  dash: number[];
  borderWidth: number;
  isPrimaryThreshold: boolean;
}

function getSdStyleSpec(tab: KmsChartTab, z: SdZLevel): SdStyleSpec {
  if (tab === "bbu") {
    switch (z) {
      case 3:
        return {
          shortLabel: "+3 SD",
          label: "+3 SD (Batas Atas)",
          meaning: "Garis bantu batas atas (+3 SD)",
          color: "rgba(107, 33, 168, 0.55)",
          dash: [2, 3],
          borderWidth: 1.25,
          isPrimaryThreshold: false,
        };
      case 2:
        return {
          shortLabel: "+2 SD",
          label: "+2 SD",
          meaning: "Garis bantu +2 SD",
          color: "rgba(180, 83, 9, 0.55)",
          dash: [4, 4],
          borderWidth: 1.25,
          isPrimaryThreshold: false,
        };
      case 1:
        return {
          shortLabel: "+1 SD",
          label: "Garis Oranye (+1 SD)",
          meaning: "Batas risiko berat badan lebih (> +1 SD)",
          color: "#C2410C",
          dash: [8, 4],
          borderWidth: 2,
          isPrimaryThreshold: true,
        };
      case 0:
        return {
          shortLabel: "0 SD",
          label: "Median (0 SD)",
          meaning: "Garis median berat badan normal",
          color: "#15803D",
          dash: [],
          borderWidth: 2,
          isPrimaryThreshold: true,
        };
      case -1:
        return {
          shortLabel: "-1 SD",
          label: "-1 SD",
          meaning: "Garis bantu -1 SD",
          color: "rgba(71, 85, 105, 0.55)",
          dash: [2, 5],
          borderWidth: 1.25,
          isPrimaryThreshold: false,
        };
      case -2:
        return {
          shortLabel: "-2 SD",
          label: "Garis Merah (-2 SD)",
          meaning: "Batas berat badan kurang (< -2 SD)",
          color: "#DC2626",
          dash: [],
          borderWidth: 2,
          isPrimaryThreshold: true,
        };
      case -3:
        return {
          shortLabel: "-3 SD",
          label: "-3 SD (Sangat Kurang)",
          meaning: "Batas kritis berat badan sangat kurang (< -3 SD)",
          color: "#7F1D1D",
          dash: [10, 3, 2, 3],
          borderWidth: 2,
          isPrimaryThreshold: true,
        };
    }
  }

  if (tab === "pbtbu") {
    switch (z) {
      case 3:
        return {
          shortLabel: "+3 SD",
          label: "+3 SD (Tinggi)",
          meaning: "Batas atas tinggi (> +3 SD)",
          color: "#0369A1",
          dash: [2, 3],
          borderWidth: 1.75,
          isPrimaryThreshold: true,
        };
      case 2:
        return {
          shortLabel: "+2 SD",
          label: "+2 SD",
          meaning: "Garis bantu +2 SD",
          color: "rgba(180, 83, 9, 0.55)",
          dash: [4, 4],
          borderWidth: 1.25,
          isPrimaryThreshold: false,
        };
      case 1:
        return {
          shortLabel: "+1 SD",
          label: "+1 SD",
          meaning: "Garis bantu +1 SD",
          color: "rgba(100, 116, 139, 0.55)",
          dash: [8, 4],
          borderWidth: 1.25,
          isPrimaryThreshold: false,
        };
      case 0:
        return {
          shortLabel: "0 SD",
          label: "Median (0 SD)",
          meaning: "Garis median panjang/tinggi normal",
          color: "#15803D",
          dash: [],
          borderWidth: 2,
          isPrimaryThreshold: true,
        };
      case -1:
        return {
          shortLabel: "-1 SD",
          label: "-1 SD",
          meaning: "Garis bantu -1 SD",
          color: "rgba(71, 85, 105, 0.55)",
          dash: [2, 5],
          borderWidth: 1.25,
          isPrimaryThreshold: false,
        };
      case -2:
        return {
          shortLabel: "-2 SD",
          label: "-2 SD (Pendek)",
          meaning: "Batas pendek / stunted (< -2 SD)",
          color: "#DC2626",
          dash: [],
          borderWidth: 2,
          isPrimaryThreshold: true,
        };
      case -3:
        return {
          shortLabel: "-3 SD",
          label: "-3 SD (Sangat Pendek)",
          meaning: "Batas kritis sangat pendek / severely stunted (< -3 SD)",
          color: "#7F1D1D",
          dash: [10, 3, 2, 3],
          borderWidth: 2,
          isPrimaryThreshold: true,
        };
    }
  }

  // Tab bbpbtb (BB/PB & BB/TB)
  switch (z) {
    case 3:
      return {
        shortLabel: "+3 SD",
        label: "+3 SD (Obesitas)",
        meaning: "Batas obesitas (> +3 SD)",
        color: "#6B21A8",
        dash: [2, 3],
        borderWidth: 2,
        isPrimaryThreshold: true,
      };
    case 2:
      return {
        shortLabel: "+2 SD",
        label: "+2 SD (Gizi Lebih)",
        meaning: "Batas gizi lebih (> +2 SD)",
        color: "#B45309",
        dash: [4, 4],
        borderWidth: 1.75,
        isPrimaryThreshold: true,
      };
    case 1:
      return {
        shortLabel: "+1 SD",
        label: "+1 SD (Risiko Gizi Lebih)",
        meaning: "Batas berisiko gizi lebih (> +1 SD)",
        color: "#C2410C",
        dash: [8, 4],
        borderWidth: 1.75,
        isPrimaryThreshold: true,
      };
    case 0:
      return {
        shortLabel: "0 SD",
        label: "Median (0 SD)",
        meaning: "Garis median gizi baik (normal)",
        color: "#15803D",
        dash: [],
        borderWidth: 2,
        isPrimaryThreshold: true,
      };
    case -1:
      return {
        shortLabel: "-1 SD",
        label: "-1 SD",
        meaning: "Garis bantu -1 SD",
        color: "rgba(71, 85, 105, 0.55)",
        dash: [2, 5],
        borderWidth: 1.25,
        isPrimaryThreshold: false,
      };
    case -2:
      return {
        shortLabel: "-2 SD",
        label: "-2 SD (Gizi Kurang)",
        meaning: "Batas gizi kurang / wasted (< -2 SD)",
        color: "#DC2626",
        dash: [],
        borderWidth: 2,
        isPrimaryThreshold: true,
      };
    case -3:
      return {
        shortLabel: "-3 SD",
        label: "-3 SD (Gizi Buruk)",
        meaning: "Batas kritis gizi buruk / severely wasted (< -3 SD)",
        color: "#7F1D1D",
        dash: [10, 3, 2, 3],
        borderWidth: 2,
        isPrimaryThreshold: true,
      };
  }
}

export function valueFromLms(point: LmsPoint, z: number): number {
  const { L, M, S } = point;
  if (Math.abs(L) < 1e-6) {
    return Number((M * Math.exp(S * z)).toFixed(2));
  }
  const base = 1 + L * S * z;
  if (base <= 0) return Number(M.toFixed(2));
  return Number((M * Math.pow(base, 1 / L)).toFixed(2));
}

export function getThresholdGuideForTab(tab: KmsChartTab): ThresholdGuideItem[] {
  if (tab === "bbu") {
    return [
      { range: "< -3 SD", label: "Berat badan sangat kurang", tone: "kritis" },
      { range: "-3 s.d. < -2 SD", label: "Berat badan kurang (bawah garis merah)", tone: "berisiko" },
      { range: "-2 s.d. +1 SD", label: "Berat badan normal", tone: "normal" },
      { range: "> +1 SD", label: "Risiko berat badan lebih (atas garis oranye)", tone: "waspada" },
    ];
  }
  if (tab === "pbtbu") {
    return [
      { range: "< -3 SD", label: "Sangat pendek (severely stunted)", tone: "kritis" },
      { range: "-3 s.d. < -2 SD", label: "Pendek (stunted)", tone: "berisiko" },
      { range: "-2 s.d. +3 SD", label: "Panjang / tinggi badan normal", tone: "normal" },
      { range: "> +3 SD", label: "Tinggi", tone: "waspada" },
    ];
  }
  return [
    { range: "< -3 SD", label: "Gizi buruk (severely wasted)", tone: "kritis" },
    { range: "-3 s.d. < -2 SD", label: "Gizi kurang (wasted)", tone: "berisiko" },
    { range: "-2 s.d. +1 SD", label: "Gizi baik (normal)", tone: "normal" },
    { range: "> +1 s.d. +2 SD", label: "Berisiko gizi lebih", tone: "waspada" },
    { range: "> +2 s.d. +3 SD", label: "Gizi lebih (overweight)", tone: "berisiko" },
    { range: "> +3 SD", label: "Obesitas", tone: "kritis" },
  ];
}

export function computeNtByMeasurementId(
  sortedMeasurements: Measurement[],
  sex: Sex
): Map<string, "N" | "T" | "-"> {
  const map = new Map<string, "N" | "T" | "-">();
  for (let i = 0; i < sortedMeasurements.length; i++) {
    const curr = sortedMeasurements[i]!;
    if (i === 0) {
      map.set(curr.id, "-");
      continue;
    }
    const prev = sortedMeasurements[i - 1]!;
    const gainGram = Math.round((curr.bb_kg - prev.bb_kg) * 1000);
    const reqKbm = getAccumulativeKbmGrams(sex, prev.usia_bulan, curr.usia_bulan);
    map.set(curr.id, curr.bb_kg > prev.bb_kg && gainGram >= reqKbm ? "N" : "T");
  }
  return map;
}

function getKmsLineFieldForZ(
  point: (typeof REF_KMS_LINE)[number],
  z: SdZLevel
): number {
  switch (z) {
    case 3:
      return point.sdPos3Kg;
    case 2:
      return point.sdPos2Kg;
    case 1:
      return point.sdPos1Kg;
    case 0:
      return point.medianKg;
    case -1:
      return point.sdNeg1Kg;
    case -2:
      return point.sdNeg2Kg;
    case -3:
      return point.sdNeg3Kg;
  }
}

export function buildKmsTabModel(params: {
  tab: KmsChartTab;
  sex: Sex;
  kmsRange: KmsAgeRange;
  sortedMeasurements: Measurement[];
  ntByMeasurementId: Map<string, "N" | "T" | "-">;
}): KmsTabChartModel {
  const { tab, sex, kmsRange, sortedMeasurements, ntByMeasurementId } = params;
  const isUnder2 = kmsRange === "0-2";
  const minAge = isUnder2 ? 0 : 24;
  const maxAge = isUnder2 ? 24 : 60;
  const sexLabel = sex === "M" ? "Laki-laki" : "Perempuan";
  const rangeText = isUnder2 ? "0-24 bulan" : "24-60 bulan";

  if (tab === "bbu") {
    // Rentang 2-5 tahun dimulai dari bulan ke-24 agar menyambung mulus dengan grafik Buku KIA 0-2 tahun
    const refLines = REF_KMS_LINE.filter(
      (p) => p.sex === sex && p.ageMonth >= minAge && p.ageMonth <= maxAge
    ).sort((a, b) => a.ageMonth - b.ageMonth);

    const childPoints: ChartXYPoint[] = sortedMeasurements
      .filter((m) => m.usia_bulan >= minAge && m.usia_bulan <= maxAge)
      .map((m) => {
        const zOut = calculateZScore("BB/U", sex, m.usia_bulan, m.bb_kg);
        return {
          x: m.usia_bulan,
          y: m.bb_kg,
          tgl: m.tgl_ukur,
          usiaBulan: m.usia_bulan,
          nt: ntByMeasurementId.get(m.id) ?? "-",
          zScore: zOut.zScore,
          klasifikasi: classifyZScore("BB/U", zOut.zScore),
        };
      });

    const sdCurves: SdCurveSeries[] = SD_LEVELS_ORDER.map((z) => {
      const style = getSdStyleSpec("bbu", z);
      return {
        z,
        ...style,
        data: refLines.map((p) => ({
          x: p.ageMonth,
          y: getKmsLineFieldForZ(p, z),
        })),
      };
    });

    return {
      tab,
      indicatorLabel: "BB/U",
      title: `Berat Badan menurut Usia (BB/U) - ${sexLabel}`,
      subtitle: `Rentang ${rangeText} | Standar Buku KIA & Permenkes No. 2 Tahun 2020`,
      xAxisLabel: "Usia (bulan)",
      yAxisLabel: "Berat Badan (kg)",
      childDatasetLabel: "Berat Badan Anak (kg)",
      childPoints,
      sdCurves,
      thresholdGuide: getThresholdGuideForTab("bbu"),
      emptyRangeNotice:
        sortedMeasurements.length > 0 && childPoints.length === 0
          ? `Belum ada catatan penimbangan pada rentang ${rangeText}. Pilih rentang usia lainnya untuk melihat titik pengukuran.`
          : null,
    };
  }

  if (tab === "pbtbu") {
    const indicator: IndicatorType = isUnder2 ? "PB/U" : "TB/U";
    const key = `${indicator}_${sex}`;
    const rawLms = LMS_TABLE[key] ?? [];

    const childPoints: ChartXYPoint[] = sortedMeasurements
      .filter(
        (m) =>
          m.pb_tb_cm !== null && m.usia_bulan >= minAge && m.usia_bulan <= maxAge
      )
      .map((m) => {
        const { correctedPbTbCm } = applyMeasurementMethodCorrection(
          m.cara_ukur,
          m.usia_bulan,
          m.pb_tb_cm
        );
        const yVal = correctedPbTbCm ?? m.pb_tb_cm!;
        const zOut = calculateZScore(indicator, sex, m.usia_bulan, yVal);
        return {
          x: m.usia_bulan,
          y: yVal,
          tgl: m.tgl_ukur,
          usiaBulan: m.usia_bulan,
          zScore: zOut.zScore,
          klasifikasi: classifyZScore(indicator, zOut.zScore),
        };
      });

    const sdCurves: SdCurveSeries[] = SD_LEVELS_ORDER.map((z) => {
      const style = getSdStyleSpec("pbtbu", z);
      return {
        z,
        ...style,
        data: rawLms.map((p) => ({ x: p.x, y: valueFromLms(p, z) })),
      };
    });

    return {
      tab,
      indicatorLabel: indicator,
      title: `${isUnder2 ? "Panjang" : "Tinggi"} Badan menurut Usia (${indicator}) - ${sexLabel}`,
      subtitle: `Rentang ${rangeText} | Kurva -3 SD s.d. +3 SD (Permenkes No. 2 Tahun 2020)`,
      xAxisLabel: "Usia (bulan)",
      yAxisLabel: isUnder2 ? "Panjang Badan (cm)" : "Tinggi Badan (cm)",
      childDatasetLabel: `${indicator} Anak (cm)`,
      childPoints,
      sdCurves,
      thresholdGuide: getThresholdGuideForTab("pbtbu"),
      emptyRangeNotice:
        sortedMeasurements.length > 0 && childPoints.length === 0
          ? `Belum ada data ${isUnder2 ? "panjang" : "tinggi"} badan pada rentang ${rangeText}.`
          : null,
    };
  }

  // Tab bbpbtb: BB/PB (0-24 bulan, 45-110 cm) atau BB/TB (24-60 bulan, 65-120 cm)
  const indicator: IndicatorType = isUnder2 ? "BB/PB" : "BB/TB";
  const key = `${indicator}_${sex}`;
  const fullLms = LMS_TABLE[key] ?? [];
  // Ambil setiap titik bilangan bulat 1 cm (selalu mencakup titik awal & akhir 45-110 cm / 65-120 cm)
  // atau seluruh titik bila jumlah kecil agar kurva mulus dan proporsional tanpa lonjakan.
  const sampledLms = fullLms.filter((p) => Math.abs(p.x - Math.round(p.x)) < 1e-6);

  const childPoints: ChartXYPoint[] = sortedMeasurements
    .filter(
      (m) =>
        m.pb_tb_cm !== null && m.usia_bulan >= minAge && m.usia_bulan <= maxAge
    )
    .map((m) => {
      const { correctedPbTbCm } = applyMeasurementMethodCorrection(
        m.cara_ukur,
        m.usia_bulan,
        m.pb_tb_cm
      );
      const xCm = correctedPbTbCm ?? m.pb_tb_cm!;
      const zOut = calculateZScore(indicator, sex, xCm, m.bb_kg);
      return {
        x: xCm,
        y: m.bb_kg,
        tgl: m.tgl_ukur,
        usiaBulan: m.usia_bulan,
        zScore: zOut.zScore,
        klasifikasi: classifyZScore(indicator, zOut.zScore),
      };
    })
    .sort((a, b) => a.x - b.x);

  const sdCurves: SdCurveSeries[] = SD_LEVELS_ORDER.map((z) => {
    const style = getSdStyleSpec("bbpbtb", z);
    return {
      z,
      ...style,
      data: sampledLms.map((p) => ({ x: p.x, y: valueFromLms(p, z) })),
    };
  });

  const cmDomain = isUnder2 ? "45-110 cm" : "65-120 cm";

  return {
    tab,
    indicatorLabel: indicator,
    title: `Berat Badan menurut ${isUnder2 ? "Panjang" : "Tinggi"} Badan (${indicator}) - ${sexLabel}`,
    subtitle: `Rentang ${rangeText} (${cmDomain}) | Kurva -3 SD s.d. +3 SD (Permenkes No. 2 Tahun 2020)`,
    xAxisLabel: isUnder2 ? "Panjang Badan (cm)" : "Tinggi Badan (cm)",
    yAxisLabel: "Berat Badan (kg)",
    childDatasetLabel: "Pengukuran Anak (kg)",
    childPoints,
    sdCurves,
    thresholdGuide: getThresholdGuideForTab("bbpbtb"),
    emptyRangeNotice:
      sortedMeasurements.length > 0 && childPoints.length === 0
        ? `Belum ada data pasangan BB dan ${isUnder2 ? "PB" : "TB"} pada rentang ${rangeText}.`
        : null,
  };
}
