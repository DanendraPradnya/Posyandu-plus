/**
 * Pipeline Klinis Terpusat (Server-Side):
 * 1. Menghitung & menyimpan Z-Score deterministik untuk kunjungan yang belum terhitung.
 * 2. Merekalkulasi `health_profiles` dan `alerts` secara kronologis (aman untuk input backdate).
 * 3. Membangkitkan & menyimpan Insight Profil Kesehatan (LLM OpenAI atau fallback deterministik).
 * 4. Membangkitkan & menyimpan rekomendasi edukasi (`education`) untuk kunjungan terbaru
 *    (LLM OpenAI atau fallback deterministik Buku KIA).
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { generateEducationRecommendation } from "../ai/generate-education";
import { generateProfileInsight } from "../ai/generate-profile-insight";
import { logger } from "../logger";
import { evaluateHealthRulesAndProfile, type VisitHistoryEntry } from "../rules";
import type {
  EducationRecord,
  HealthProfile,
  HealthProfileAiInsight,
  IndicatorType,
  Measurement,
  Sex,
  ZScoreResult,
} from "../types";
import { calculateAllZScores } from "../zscore";
import { computeGrowthDelta, extractProfileAiInsight } from "./profile-insights";

export interface SyncChildClinicalPipelineInput {
  adminClient: SupabaseClient;
  childId: string;
  /** Jika diisi, rekalkulasi dimulai dari kunjungan paling awal di daftar ini hingga kunjungan terbaru. */
  affectedMeasurementIds?: string[];
  /** Jika true, membangkitkan insight profil kesehatan via LLM/fallback (default: true). */
  generateInsight?: boolean;
  /** Jika true, memaksa pembuatan ulang insight profil terbaru (default: false). */
  forceRegenerateInsight?: boolean;
  /** Jika true, membangkitkan rekomendasi `education` untuk kunjungan terbaru (default: true). */
  generateEducation?: boolean;
  /** Jika true, tetap membuat baris `education` baru meski kunjungan terbaru sudah memilikinya. */
  forceRegenerateEducation?: boolean;
  /** Mode generator LLM: `auto` (pakai AI bila key ada, else statis) atau `static_only`. */
  educationMode?: "auto" | "static_only";
  userId?: string;
}

export interface SyncChildClinicalPipelineResult {
  latestMeasurement: Measurement | null;
  latestHealthProfile: HealthProfile | null;
  profileInsight: HealthProfileAiInsight | null;
  zscores: ZScoreResult[];
  alerts: Array<Record<string, unknown>>;
  education: EducationRecord | null;
  recomputedCount: number;
}

async function getCurrentMonthLlmSpendUsd(
  adminClient: SupabaseClient,
  nowIso: string
): Promise<number> {
  const monthStartIso = `${nowIso.slice(0, 7)}-01T00:00:00.000Z`;
  const { data: monthlyLogs } = await adminClient
    .from("extraction_logs")
    .select("estimasi_biaya_usd")
    .gte("created_at", monthStartIso);

  return (monthlyLogs ?? []).reduce(
    (sum, row) => sum + Number(row.estimasi_biaya_usd ?? 0),
    0
  );
}

/**
 * Menyimpan `ai_insight` ke `health_profiles.ai_insight` (migrasi 006),
 * atau secara mulus menyimpannya ke dalam `status_per_indikator._ai_insight`
 * apabila kolom `ai_insight` belum dimigrasi di database Supabase live.
 */
async function persistHealthProfileInsight(params: {
  adminClient: SupabaseClient;
  profile: HealthProfile;
  insight: HealthProfileAiInsight;
}): Promise<HealthProfile> {
  const { adminClient, profile, insight } = params;

  const { data: updatedDirect, error: directErr } = await adminClient
    .from("health_profiles")
    .update({ ai_insight: insight })
    .eq("id", profile.id)
    .select("*")
    .single();

  if (!directErr && updatedDirect) {
    return updatedDirect as HealthProfile;
  }

  // Fallback kompatibel mundur sebelum migrasi 006 dijalankan
  const mergedIndicators = {
    ...(profile.status_per_indikator ?? {}),
    _ai_insight: insight,
  };

  const { data: updatedFallback, error: fallbackErr } = await adminClient
    .from("health_profiles")
    .update({ status_per_indikator: mergedIndicators })
    .eq("id", profile.id)
    .select("*")
    .single();

  if (!fallbackErr && updatedFallback) {
    return {
      ...(updatedFallback as HealthProfile),
      ai_insight: insight,
    };
  }

  logger.warn("Gagal menyimpan insight AI pada health_profiles", {
    profileId: profile.id,
    directError: directErr?.message,
    fallbackError: fallbackErr?.message,
  });

  return {
    ...profile,
    ai_insight: insight,
  };
}

/**
 * Menjalankan sinkronisasi penuh Z-Score -> Health Profile -> Alerts -> Profile Insight -> Education
 * untuk satu balita secara konsisten di semua endpoint penyimpanan & pembaruan profil.
 */
export async function syncChildClinicalPipeline(
  input: SyncChildClinicalPipelineInput
): Promise<SyncChildClinicalPipelineResult> {
  const {
    adminClient,
    childId,
    affectedMeasurementIds,
    generateInsight = true,
    forceRegenerateInsight = false,
    generateEducation = true,
    forceRegenerateEducation = false,
    educationMode = "auto",
    userId,
  } = input;

  const nowIso = new Date().toISOString();

  const { data: child, error: childErr } = await adminClient
    .from("children")
    .select("id, tgl_lahir, jenis_kelamin")
    .eq("id", childId)
    .maybeSingle();

  if (childErr || !child) {
    throw new Error(
      childErr?.message ?? "Data balita tidak ditemukan saat sinkronisasi profil klinis."
    );
  }

  const { data: allMeasurementsRaw, error: mErr } = await adminClient
    .from("measurements")
    .select("*")
    .eq("child_id", childId)
    .order("tgl_ukur", { ascending: true });

  if (mErr) {
    throw new Error(`Gagal memuat riwayat pengukuran balita: ${mErr.message}`);
  }

  const allMeasurements = (allMeasurementsRaw ?? []) as Measurement[];
  if (allMeasurements.length === 0) {
    return {
      latestMeasurement: null,
      latestHealthProfile: null,
      profileInsight: null,
      zscores: [],
      alerts: [],
      education: null,
      recomputedCount: 0,
    };
  }

  const allMeasurementIds = allMeasurements.map((m) => m.id);
  const { data: existingZRows } = await adminClient
    .from("zscores")
    .select("*")
    .in("measurement_id", allMeasurementIds);

  const zByMeasurement = new Map<string, ZScoreResult[]>();
  for (const z of (existingZRows ?? []) as ZScoreResult[]) {
    const mid = z.measurement_id ?? "";
    const list = zByMeasurement.get(mid) ?? [];
    list.push(z);
    zByMeasurement.set(mid, list);
  }

  const affectedSet = new Set(affectedMeasurementIds ?? []);
  const savedZScores: ZScoreResult[] = [];

  // 1. Pastikan seluruh pengukuran (khususnya yang baru / belum punya zscores) memiliki Z-Score
  for (const m of allMeasurements) {
    const existingForM = zByMeasurement.get(m.id) ?? [];
    const needsCompute = existingForM.length === 0 || affectedSet.has(m.id);

    if (!needsCompute) continue;

    const zOutput = calculateAllZScores({
      birthDate: child.tgl_lahir as string,
      measureDate: m.tgl_ukur,
      ageMonthsOverride: m.usia_bulan,
      sex: child.jenis_kelamin as Sex,
      weightKg: Number(m.bb_kg),
      pbTbCm: m.pb_tb_cm !== null ? Number(m.pb_tb_cm) : null,
      measurementMethod: m.cara_ukur ?? null,
      headCircumferenceCm: m.lk_cm !== null ? Number(m.lk_cm) : null,
      armCircumferenceCm: m.lila_cm !== null ? Number(m.lila_cm) : null,
    });

    const activeIndicators: IndicatorType[] = [
      "BB/U",
      zOutput.activeLengthHeightIndicator,
      zOutput.activeWeightLengthHeightIndicator,
      "IMT/U",
    ];
    if (m.lk_cm !== null && m.lk_cm !== undefined) {
      activeIndicators.push("LK/U");
    }

    const rowsToUpsert = activeIndicators.map((ind) => {
      const res = zOutput.results[ind];
      return {
        measurement_id: m.id,
        indikator: res.indikator,
        nilai_z: res.nilai_z,
        klasifikasi: res.klasifikasi,
        flag_biologis_tidak_mungkin: res.flag_biologis_tidak_mungkin,
        koreksi_cara_ukur_cm: res.koreksi_cara_ukur_cm,
        versi_tabel: res.versi_tabel,
      };
    });

    const { data: upsertedZ, error: zErr } = await adminClient
      .from("zscores")
      .upsert(rowsToUpsert, { onConflict: "measurement_id,indikator" })
      .select("*");

    if (zErr) {
      logger.error("Gagal upsert hasil Z-Score pada pipeline klinis", {
        measurementId: m.id,
        error: zErr.message,
      });
    } else if (upsertedZ) {
      const typedZ = upsertedZ as ZScoreResult[];
      zByMeasurement.set(m.id, typedZ);
      if (affectedSet.size === 0 || affectedSet.has(m.id)) {
        savedZScores.push(...typedZ);
      }
    }
  }

  // 2. Tentukan titik awal rekalkulasi kronologis agar input backdate memperbarui tren kunjungan setelahnya
  let startIdx = 0;
  if (affectedSet.size > 0) {
    const firstAffectedIdx = allMeasurements.findIndex((m) =>
      affectedSet.has(m.id)
    );
    startIdx = firstAffectedIdx >= 0 ? firstAffectedIdx : 0;
  }

  const history: VisitHistoryEntry[] = allMeasurements.map((m) => ({
    measurement: m,
    zscores: zByMeasurement.get(m.id) ?? [],
  }));

  let latestHealthProfile: HealthProfile | null = null;
  const createdAlerts: Array<Record<string, unknown>> = [];
  let recomputedCount = 0;

  // 3. Evaluasi aturan R1-R8, upsert health_profiles, dan sinkronisasi alerts untuk kunjungan terdampak
  for (let i = startIdx; i < allMeasurements.length; i++) {
    const targetM = allMeasurements[i]!;
    const evaluated = evaluateHealthRulesAndProfile({
      sex: child.jenis_kelamin as Sex,
      history,
      targetMeasurementId: targetM.id,
    });

    const { data: upsertedProfile, error: hpErr } = await adminClient
      .from("health_profiles")
      .upsert(
        {
          child_id: childId,
          measurement_id: evaluated.measurementId,
          status_keseluruhan: evaluated.statusKeseluruhan,
          status_per_indikator: evaluated.statusPerIndikator,
          status_lila: evaluated.statusLila,
          aturan_terpicu: evaluated.aturanTerpicu,
          tren_bb: evaluated.trenBb,
          dihitung_pada: nowIso,
        },
        { onConflict: "measurement_id" }
      )
      .select("*")
      .single();

    if (hpErr) {
      logger.error("Gagal menyimpan health_profiles pada pipeline klinis", {
        measurementId: targetM.id,
        error: hpErr.message,
      });
    } else if (upsertedProfile) {
      recomputedCount++;
      if (i === allMeasurements.length - 1) {
        latestHealthProfile = upsertedProfile as HealthProfile;
      }
    }

    // Sinkronkan alerts: hapus alert lama milik measurement ini lalu tulis ulang yang masih aktif
    await adminClient
      .from("alerts")
      .delete()
      .eq("measurement_id", evaluated.measurementId);

    if (evaluated.aturanTerpicu.length > 0) {
      const alertRows = evaluated.aturanTerpicu.map((rule) => ({
        child_id: childId,
        measurement_id: evaluated.measurementId,
        kode_aturan: rule.kode,
        tingkat: rule.tingkat,
        pesan_awam: rule.alasan_awam,
        status_kirim: "ditampilkan_aplikasi",
      }));

      const { data: insertedAlerts, error: alertErr } = await adminClient
        .from("alerts")
        .upsert(alertRows, {
          onConflict: "measurement_id,kode_aturan",
        })
        .select("*");

      if (alertErr) {
        logger.error("Gagal menyinkronkan alerts pada pipeline klinis", {
          measurementId: targetM.id,
          error: alertErr.message,
        });
      } else if (insertedAlerts) {
        createdAlerts.push(...insertedAlerts);
      }
    }
  }

  const latestMeasurement = allMeasurements[allMeasurements.length - 1] ?? null;

  if (!latestHealthProfile && latestMeasurement) {
    const { data: existingLatestHp } = await adminClient
      .from("health_profiles")
      .select("*")
      .eq("measurement_id", latestMeasurement.id)
      .maybeSingle();
    latestHealthProfile = (existingLatestHp ?? null) as HealthProfile | null;
  }

  let currentMonthlySpendUsd = 0;
  const shouldCheckSpend =
    educationMode !== "static_only" &&
    Boolean(process.env.OPENAI_API_KEY) &&
    (generateInsight || generateEducation);
  if (shouldCheckSpend) {
    currentMonthlySpendUsd = await getCurrentMonthLlmSpendUsd(adminClient, nowIso);
  }

  // 4. Bangkitkan & simpan Insight Profil Kesehatan (LLM OpenAI atau fallback deterministik)
  let profileInsight: HealthProfileAiInsight | null =
    extractProfileAiInsight(latestHealthProfile);

  if (generateInsight && latestMeasurement && latestHealthProfile) {
    if (!profileInsight || forceRegenerateInsight) {
      const growthDelta = computeGrowthDelta(
        child.jenis_kelamin as Sex,
        allMeasurements,
        latestMeasurement.id
      );

      const insightOutcome = await generateProfileInsight(
        {
          usiaBulan: latestMeasurement.usia_bulan,
          jenisKelamin: child.jenis_kelamin as Sex,
          statusKeseluruhan: latestHealthProfile.status_keseluruhan,
          trenBb: latestHealthProfile.tren_bb,
          statusLila: latestHealthProfile.status_lila,
          asiEksklusif: latestMeasurement.asi_eksklusif,
          imunisasi: latestMeasurement.imunisasi,
          bbKg: Number(latestMeasurement.bb_kg),
          pbTbCm:
            latestMeasurement.pb_tb_cm !== null
              ? Number(latestMeasurement.pb_tb_cm)
              : null,
          lkCm:
            latestMeasurement.lk_cm !== null ? Number(latestMeasurement.lk_cm) : null,
          lilaCm:
            latestMeasurement.lila_cm !== null
              ? Number(latestMeasurement.lila_cm)
              : null,
          aturanTerpicu: latestHealthProfile.aturan_terpicu ?? [],
          statusPerIndikator: latestHealthProfile.status_per_indikator ?? {},
          growthDelta,
          totalVisits: allMeasurements.length,
        },
        {
          mode: educationMode,
          userId,
          measurementId: latestMeasurement.id,
          currentMonthlySpendUsd,
          supabaseClient: adminClient,
        }
      );

      currentMonthlySpendUsd = Number(
        (currentMonthlySpendUsd + insightOutcome.estimatedCostUsd).toFixed(6)
      );
      profileInsight = insightOutcome.insight;
      latestHealthProfile = await persistHealthProfileInsight({
        adminClient,
        profile: latestHealthProfile,
        insight: insightOutcome.insight,
      });
    }
  }

  // 5. Bangkitkan & simpan rekomendasi edukasi untuk kunjungan terbaru
  let educationRecord: EducationRecord | null = null;
  if (generateEducation && latestMeasurement && latestHealthProfile) {
    const { data: existingEdu } = await adminClient
      .from("education")
      .select("*")
      .eq("measurement_id", latestMeasurement.id)
      .eq("status_review", "aktif")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existingEdu && !forceRegenerateEducation) {
      educationRecord = existingEdu as EducationRecord;
    } else {
      const generated = await generateEducationRecommendation(
        {
          usiaBulan: latestMeasurement.usia_bulan,
          jenisKelamin: child.jenis_kelamin as Sex,
          statusKeseluruhan: latestHealthProfile.status_keseluruhan,
          trenBb: latestHealthProfile.tren_bb,
          statusLila: latestHealthProfile.status_lila,
          asiEksklusif: latestMeasurement.asi_eksklusif,
          imunisasi: latestMeasurement.imunisasi,
          aturanTerpicu: latestHealthProfile.aturan_terpicu ?? [],
          statusPerIndikator: latestHealthProfile.status_per_indikator ?? {},
        },
        {
          mode: educationMode,
          userId,
          measurementId: latestMeasurement.id,
          currentMonthlySpendUsd,
          supabaseClient: adminClient,
        }
      );

      if (forceRegenerateEducation && existingEdu) {
        await adminClient
          .from("education")
          .update({ status_review: "dinonaktifkan" })
          .eq("measurement_id", latestMeasurement.id)
          .eq("status_review", "aktif");
      }

      const { data: insertedEdu, error: eduErr } = await adminClient
        .from("education")
        .insert({
          child_id: childId,
          measurement_id: latestMeasurement.id,
          tips: generated.tips,
          anjuran_kritis_tetap: generated.anjuran_kritis_tetap,
          disclaimer: generated.disclaimer,
          versi_prompt: generated.versi_prompt,
          is_fallback_statis: generated.is_fallback_statis,
          status_review: "aktif",
        })
        .select("*")
        .single();

      if (eduErr) {
        logger.error("Gagal menyimpan rekomendasi edukasi", {
          childId,
          measurementId: latestMeasurement.id,
          error: eduErr.message,
        });
      } else if (insertedEdu) {
        educationRecord = insertedEdu as EducationRecord;
      }
    }
  }

  return {
    latestMeasurement,
    latestHealthProfile,
    profileInsight,
    zscores: savedZScores,
    alerts: createdAlerts,
    education: educationRecord,
    recomputedCount,
  };
}
