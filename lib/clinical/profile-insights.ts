/**
 * Utilitas Profiling Kesehatan Balita Deterministik (Client & Server Safe).
 * Menyediakan:
 * - Resolusi profil aktif berdasarkan tanggal ukur terbaru (bebas bug backdate).
 * - Perhitungan delta pertumbuhan (BB vs target KBM, PB/TB, catatan pemantauan T1).
 * - Klasifikasi warna semantik per indikator Z-Score.
 * - Ringkasan eksekutif & tindakan prioritas deterministik untuk Kader, Bidan, dan Orang Tua.
 * - Timeline evolusi status kesehatan antar kunjungan & filter risiko dashboard.
 */

import { getAccumulativeKbmGrams } from "../rules/ref-data";
import type {
  HealthProfile,
  HealthProfileAiInsight,
  IndicatorType,
  Measurement,
  OverallHealthStatus,
  Sex,
  ZScoreResult,
} from "../types";

export const OFFICIAL_INDICATORS: readonly IndicatorType[] = [
  "BB/U",
  "PB/U",
  "TB/U",
  "BB/PB",
  "BB/TB",
  "IMT/U",
  "LK/U",
] as const;

/**
 * Mengekstrak daftar ZScoreResult valid khusus 7 indikator resmi WHO/Permenkes
 * (mengabaikan properti metadata internal seperti `_ai_insight` bila ada).
 */
export function getProfileIndicators(profile: HealthProfile): ZScoreResult[] {
  const map = profile.status_per_indikator as
    | Record<string, ZScoreResult | undefined>
    | null
    | undefined;
  if (!map) return [];

  const results: ZScoreResult[] = [];
  for (const key of OFFICIAL_INDICATORS) {
    const val = map[key];
    if (
      val &&
      typeof val === "object" &&
      "indikator" in val &&
      (val.nilai_z !== null || val.klasifikasi !== "Tidak dapat dihitung")
    ) {
      results.push(val);
    }
  }
  return results;
}

/**
 * Membaca insight AI profil kesehatan baik dari kolom `health_profiles.ai_insight`
 * maupun fallback JSONB `_ai_insight` di dalam `status_per_indikator` (kompatibel
 * sebelum migrasi 006 dijalankan di Supabase).
 */
export function extractProfileAiInsight(
  profile: HealthProfile | null
): HealthProfileAiInsight | null {
  if (!profile) return null;
  if (profile.ai_insight && typeof profile.ai_insight.headline === "string") {
    return profile.ai_insight;
  }

  const rawMap = profile.status_per_indikator as
    | Record<string, unknown>
    | null
    | undefined;
  const embedded = rawMap?._ai_insight as HealthProfileAiInsight | undefined;
  if (embedded && typeof embedded === "object" && typeof embedded.headline === "string") {
    return embedded;
  }

  return null;
}

export type IndicatorSeverity =
  | "critical"
  | "risk"
  | "warning"
  | "normal"
  | "unknown";

export type RiskFilter = "all" | OverallHealthStatus;

export interface GrowthDeltaSummary {
  latestMeasurement: Measurement;
  previousMeasurement: Measurement | null;
  weightDiffGram: number | null;
  requiredKbmGram: number | null;
  weightGainStatus: "N" | "T" | "-";
  heightDiffCm: number | null;
  singleNotRisingNote: string | null;
}

export interface ProfileExecutiveSummary {
  headline: string;
  priorityAction: string;
  nextFollowUpLabel: string;
}

export interface ProfileTimelineEntry {
  measurementId: string;
  tglUkur: string;
  usiaBulan: number;
  bbKg: number;
  pbTbCm: number | null;
  statusKeseluruhan: OverallHealthStatus;
  trenBb: HealthProfile["tren_bb"];
}

/**
 * Mengambil HealthProfile milik kunjungan dengan `tgl_ukur` paling terbaru.
 * Menghindari bug di mana input backdate memiliki `dihitung_pada` lebih baru
 * sehingga menimpa tampilan status kunjungan terakhir anak.
 */
export function selectLatestHealthProfile(
  profiles: HealthProfile[],
  measurements: Measurement[]
): {
  profile: HealthProfile | null;
  latestMeasurement: Measurement | null;
} {
  if (measurements.length === 0) {
    return {
      profile: profiles[0] ?? null,
      latestMeasurement: null,
    };
  }

  const sortedDesc = [...measurements].sort((a, b) =>
    b.tgl_ukur.localeCompare(a.tgl_ukur)
  );
  const latestMeasurement = sortedDesc[0] ?? null;

  if (!latestMeasurement) {
    return { profile: null, latestMeasurement: null };
  }

  const profileByMeasurement = new Map<string, HealthProfile>();
  for (const hp of profiles) {
    profileByMeasurement.set(hp.measurement_id, hp);
  }

  // Cari profil milik kunjungan terbaru; jika belum ada, cari kunjungan terdekat yang punya profil
  for (const m of sortedDesc) {
    const matched = profileByMeasurement.get(m.id);
    if (matched) {
      return { profile: matched, latestMeasurement };
    }
  }

  // Fallback terakhir: profil paling baru menurut dihitung_pada
  const sortedProfiles = [...profiles].sort((a, b) =>
    b.dihitung_pada.localeCompare(a.dihitung_pada)
  );
  return {
    profile: sortedProfiles[0] ?? null,
    latestMeasurement,
  };
}

/**
 * Menghitung perbandingan pertumbuhan antara kunjungan terbaru (atau target)
 * dengan kunjungan sebelumnya beserta target KBM akumulatif.
 */
export function computeGrowthDelta(
  sex: Sex,
  measurements: Measurement[],
  targetMeasurementId?: string
): GrowthDeltaSummary | null {
  if (measurements.length === 0) return null;

  const sortedAsc = [...measurements].sort((a, b) =>
    a.tgl_ukur.localeCompare(b.tgl_ukur)
  );

  const targetIdx = targetMeasurementId
    ? sortedAsc.findIndex((m) => m.id === targetMeasurementId)
    : sortedAsc.length - 1;
  const idx = targetIdx >= 0 ? targetIdx : sortedAsc.length - 1;

  const curr = sortedAsc[idx]!;
  const prev = idx > 0 ? sortedAsc[idx - 1]! : null;
  const prevPrev = idx > 1 ? sortedAsc[idx - 2]! : null;

  if (!prev) {
    return {
      latestMeasurement: curr,
      previousMeasurement: null,
      weightDiffGram: null,
      requiredKbmGram: null,
      weightGainStatus: "-",
      heightDiffCm: null,
      singleNotRisingNote: null,
    };
  }

  const weightDiffGram = Math.round((curr.bb_kg - prev.bb_kg) * 1000);
  const requiredKbmGram = getAccumulativeKbmGrams(
    sex,
    prev.usia_bulan,
    curr.usia_bulan
  );
  const isRising = curr.bb_kg > prev.bb_kg && weightDiffGram >= requiredKbmGram;
  const weightGainStatus: "N" | "T" = isRising ? "N" : "T";

  const heightDiffCm =
    curr.pb_tb_cm !== null && prev.pb_tb_cm !== null
      ? Number((curr.pb_tb_cm - prev.pb_tb_cm).toFixed(1))
      : null;

  let singleNotRisingNote: string | null = null;
  if (!isRising) {
    let prevWasRising = true;
    if (prevPrev) {
      const prevDiff = Math.round((prev.bb_kg - prevPrev.bb_kg) * 1000);
      const prevKbm = getAccumulativeKbmGrams(
        sex,
        prevPrev.usia_bulan,
        prev.usia_bulan
      );
      prevWasRising = prev.bb_kg > prevPrev.bb_kg && prevDiff >= prevKbm;
    }

    if (prevWasRising) {
      const sign = weightDiffGram >= 0 ? "+" : "";
      singleNotRisingNote = `Catatan pemantauan (T 1x): Kenaikan berat badan ${sign}${weightDiffGram} g belum mencapai target KBM ${requiredKbmGram} g. Evaluasi pola makan dan pantau pada penimbangan berikutnya.`;
    }
  }

  return {
    latestMeasurement: curr,
    previousMeasurement: prev,
    weightDiffGram,
    requiredKbmGram,
    weightGainStatus,
    heightDiffCm,
    singleNotRisingNote,
  };
}

/**
 * Menentukan tingkat warna semantik untuk satu indikator Z-Score.
 */
export function getIndicatorSeverity(z: ZScoreResult): IndicatorSeverity {
  if (z.flag_biologis_tidak_mungkin) return "critical";
  if (z.nilai_z === null) return "unknown";

  const val = z.nilai_z;
  if (val < -3) return "critical";

  switch (z.indikator) {
    case "BB/U":
      if (val < -2) return "risk";
      if (val > 1) return "warning";
      return "normal";
    case "PB/U":
    case "TB/U":
      if (val < -2) return "risk";
      if (val > 3) return "warning";
      return "normal";
    case "BB/PB":
    case "BB/TB":
    case "IMT/U":
      if (val < -2 || val > 2) return "risk";
      if (val > 1) return "warning";
      return "normal";
    case "LK/U":
      if (val < -2 || val > 2) return "risk";
      return "normal";
    default:
      return "normal";
  }
}

/**
 * Menghitung posisi persentase (0-100%) nilai Z-Score pada skala visual -4 SD s.d. +4 SD.
 */
export function getZScoreMeterPercent(nilaiZ: number | null): number | null {
  if (nilaiZ === null || !Number.isFinite(nilaiZ)) return null;
  const clamped = Math.max(-4, Math.min(4, nilaiZ));
  return Math.round(((clamped + 4) / 8) * 100);
}

/**
 * Membentuk ringkasan eksekutif bahasa awam & tindakan prioritas deterministik
 * dari profil kesehatan dan tren pertumbuhan.
 */
export function buildProfileExecutiveSummary(
  profile: HealthProfile,
  growthDelta?: GrowthDeltaSummary | null
): ProfileExecutiveSummary {
  const ruleCodes = new Set((profile.aturan_terpicu ?? []).map((r) => r.kode));

  if (profile.status_keseluruhan === "Kritis" || ruleCodes.has("R5")) {
    return {
      headline:
        "Terdeteksi kondisi gizi sangat kurang, sangat pendek, atau LiLA kritis (< -3 SD / < 11,5 cm) yang membutuhkan evaluasi medis segera.",
      priorityAction:
        "Rujuk segera ke Puskesmas atau rumah sakit terdekat dengan membawa Buku KIA.",
      nextFollowUpLabel: "Segera (Hari Ini)",
    };
  }

  if (profile.status_keseluruhan === "Berisiko") {
    const reasons: string[] = [];
    if (ruleCodes.has("R4")) reasons.push("indikasi pendek (stunting) atau kurus (wasting)");
    if (ruleCodes.has("R3a")) reasons.push("berat badan di bawah garis merah KMS");
    if (ruleCodes.has("R6")) reasons.push("LiLA gizi kurang");
    if (ruleCodes.has("R7")) reasons.push("indikasi gizi lebih atau obesitas");

    const reasonText =
      reasons.length > 0 ? reasons.join(", ") : "indikator pertumbuhan di luar batas normal";

    return {
      headline: `Pertumbuhan anak memerlukan perhatian khusus karena ditemukan ${reasonText}.`,
      priorityAction:
        "Lakukan konseling gizi intensif bersama Bidan Desa dan jadwalkan penimbangan ulang dalam 2 minggu.",
      nextFollowUpLabel: "2 Minggu Lagi",
    };
  }

  if (profile.status_keseluruhan === "Waspada") {
    const reasons: string[] = [];
    if (ruleCodes.has("R1")) reasons.push("berat badan tidak naik 2 kali berturut-turut");
    if (ruleCodes.has("R2")) reasons.push("kurva BB/U turun melewati pita pertumbuhan");
    if (ruleCodes.has("R3b") || ruleCodes.has("R8")) reasons.push("kecenderungan risiko gizi lebih");

    const reasonText =
      reasons.length > 0 ? reasons.join(" dan ") : "perubahan tren pertumbuhan";

    return {
      headline: `Status waspada terdeteksi akibat ${reasonText}; intervensi dini di rumah sangat dianjurkan.`,
      priorityAction:
        "Evaluasi pola makan harian sesuai usia dan pantau ulang berat badan dalam 2-4 minggu.",
      nextFollowUpLabel: "2-4 Minggu Lagi",
    };
  }

  if (growthDelta?.singleNotRisingNote) {
    return {
      headline:
        "Seluruh indikator utama masih dalam batas normal, namun kenaikan berat badan bulan ini belum mencapai target KBM.",
      priorityAction:
        "Tingkatkan asupan protein hewani dan pantau kembali kenaikan berat badan di Posyandu bulan depan.",
      nextFollowUpLabel: "1 Bulan Lagi",
    };
  }

  return {
    headline:
      "Pertumbuhan anak berada dalam rentang normal dan seluruh indikator utama sesuai standar usia.",
    priorityAction:
      "Pertahankan pola makan gizi seimbang serta jadwalkan penimbangan rutin bulan depan di Posyandu.",
    nextFollowUpLabel: "1 Bulan Lagi",
  };
}

/**
 * Menyusun linimasa evolusi status profil kesehatan antar kunjungan (urut kronologis terbaru dulu).
 */
export function buildProfileTimeline(
  profiles: HealthProfile[],
  measurements: Measurement[]
): ProfileTimelineEntry[] {
  const profileByMeasurement = new Map<string, HealthProfile>();
  for (const hp of profiles) {
    profileByMeasurement.set(hp.measurement_id, hp);
  }

  return [...measurements]
    .sort((a, b) => b.tgl_ukur.localeCompare(a.tgl_ukur))
    .map((m) => {
      const hp = profileByMeasurement.get(m.id);
      if (!hp) return null;
      return {
        measurementId: m.id,
        tglUkur: m.tgl_ukur,
        usiaBulan: m.usia_bulan,
        bbKg: m.bb_kg,
        pbTbCm: m.pb_tb_cm,
        statusKeseluruhan: hp.status_keseluruhan,
        trenBb: hp.tren_bb,
      };
    })
    .filter((item): item is ProfileTimelineEntry => item !== null);
}

/**
 * Memfilter daftar anak pada dashboard berdasarkan status risiko profil kesehatan.
 */
export function filterChildrenByRiskStatus<
  T extends { latestStatus: OverallHealthStatus | null },
>(items: T[], riskFilter: RiskFilter): T[] {
  if (riskFilter === "all") return items;
  return items.filter((item) => item.latestStatus === riskFilter);
}
