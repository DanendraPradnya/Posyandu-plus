/**
 * Generator Insight & Analisis Profil Kesehatan Balita (LLM OpenAI + Fallback Deterministik).
 * - Bebas PII: hanya mengirim konteks klinis anonim (usia, jenis kelamin, klasifikasi Z-Score,
 *   delta BB vs KBM, aturan R1-R8 terpicu, LiLA, ASI, dan imunisasi).
 * - Kepatuhan penuh OpenAI Structured Outputs (`strict: true`, tanpa keyword terlarang).
 * - Safety Guardrail Klinis: tidak boleh mengubah status_keseluruhan, tidak boleh mendiagnosis
 *   atau meresepkan obat, dan wajib konsisten dengan status deterministik (terutama Kritis/R5).
 */

import { z } from "zod";
import { logger } from "../logger";
import { CRITICAL_FIXED_TEMPLATE } from "../rules";
import {
  buildProfileExecutiveSummary,
  type GrowthDeltaSummary,
} from "../clinical/profile-insights";
import type {
  HealthProfile,
  HealthProfileAiInsight,
  IndicatorType,
  OverallHealthStatus,
  Sex,
  TriggeredRule,
  ZScoreResult,
} from "../types";
import {
  checkLlmBudgetAndRateLimit,
  estimateOpenAiCostUsd,
  type LlmBudgetConfig,
  type OpenAiTokenUsage,
} from "./cost-tracker";
import {
  logExtractionAttempt,
  type SupabaseLikeInsertClient,
} from "./extraction-logger";

export const PROFILE_INSIGHT_AI_PROMPT_VERSION = "kia-profile-insight-ai-v1.0" as const;
export const PROFILE_INSIGHT_STATIC_PROMPT_VERSION =
  "kia-profile-insight-static-v1.0" as const;

export const ALLOWED_FOLLOW_UP_LABELS = [
  "Segera (Hari Ini)",
  "1-2 Minggu Lagi",
  "2 Minggu Lagi",
  "2-4 Minggu Lagi",
  "1 Bulan Lagi",
] as const;

export const profileInsightAiOutputSchema = z.object({
  headline: z.string().trim().min(20).max(260),
  priority_action: z.string().trim().min(20).max(280),
  next_follow_up_label: z.enum(ALLOWED_FOLLOW_UP_LABELS),
  key_highlights: z.array(z.string().trim().min(15).max(220)).min(2).max(3),
  monitoring_focus: z.string().trim().min(20).max(260),
});

/**
 * Skema JSON Strict untuk OpenAI Structured Outputs (`strict: true`).
 * Bebas kata kunci yang tidak didukung validator OpenAI (tanpa minItems/maxItems/minimum/maximum).
 */
export const OPENAI_PROFILE_INSIGHT_RESPONSE_FORMAT = {
  type: "json_schema",
  json_schema: {
    name: "kia_health_profile_insight",
    description:
      "Insight analitis dan langkah tindak lanjut bahasa awam untuk Profil Kesehatan Balita Posyandu+",
    strict: true,
    schema: {
      type: "object",
      properties: {
        headline: {
          type: "string",
          description:
            "Ringkasan kondisi pertumbuhan balita saat ini dalam 1-2 kalimat bahasa Indonesia yang hangat dan mudah dipahami.",
        },
        priority_action: {
          type: "string",
          description:
            "Satu tindakan prioritas utama yang konkret bagi Kader dan Orang Tua sesuai status kesehatan anak.",
        },
        next_follow_up_label: {
          type: "string",
          enum: [
            "Segera (Hari Ini)",
            "1-2 Minggu Lagi",
            "2 Minggu Lagi",
            "2-4 Minggu Lagi",
            "1 Bulan Lagi",
          ],
          description: "Jadwal kontrol atau pemantauan ulang yang disarankan.",
        },
        key_highlights: {
          type: "array",
          description:
            "Array berisi 2 hingga 3 poin sorotan klinis terpenting (kombinasi hal yang sudah baik dan hal yang perlu diperhatikan).",
          items: { type: "string" },
        },
        monitoring_focus: {
          type: "string",
          description:
            "Satu kalimat fokus pemantauan khusus pada kunjungan Posyandu berikutnya.",
        },
      },
      required: [
        "headline",
        "priority_action",
        "next_follow_up_label",
        "key_highlights",
        "monitoring_focus",
      ],
      additionalProperties: false,
    },
  },
} as const;

export interface ProfileInsightContext {
  usiaBulan: number;
  jenisKelamin: Sex;
  statusKeseluruhan: OverallHealthStatus;
  trenBb?: "Naik (N)" | "Tidak Naik (T)" | "Kunjungan Pertama" | null;
  statusLila?: string | null;
  asiEksklusif?: boolean | null;
  imunisasi?: string | null;
  bbKg: number;
  pbTbCm: number | null;
  lkCm: number | null;
  lilaCm: number | null;
  aturanTerpicu: TriggeredRule[];
  statusPerIndikator: Partial<Record<IndicatorType, ZScoreResult | undefined>>;
  growthDelta?: GrowthDeltaSummary | null;
  totalVisits?: number;
}

export interface GenerateProfileInsightDeps {
  mode?: "auto" | "static_only";
  apiKey?: string;
  model?: string;
  endpoint?: string;
  timeoutMs?: number;
  fetcher?: typeof fetch;
  userId?: string;
  measurementId?: string | null;
  currentMonthlySpendUsd?: number;
  userCallsLastHour?: number;
  budgetConfig?: Partial<LlmBudgetConfig>;
  supabaseClient?: SupabaseLikeInsertClient;
}

export interface GenerateProfileInsightResult {
  insight: HealthProfileAiInsight;
  fallbackReason: string | null;
  estimatedCostUsd: number;
}

const DISALLOWED_PATTERNS: ReadonlyArray<{ label: string; regex: RegExp }> = [
  { label: "diagnosis medis", regex: /\b(didiagnosis|mendiagnosis|diagnosis\s+medis)\b/i },
  {
    label: "resep obat/antibiotik",
    regex: /\b(antibiotik|amoksisilin|parasetamol|ibuprofen|kortikosteroid|sirup\s+obat|resep\s+obat|obat\s+keras)\b/i,
  },
  {
    label: "dosis farmasi",
    regex: /\b\d+\s*(mg\/kg|ml\/kg|tablet\s+sehari|kapsul\s+sehari)\b/i,
  },
  {
    label: "tindakan invasif",
    regex: /\b(suntik\s+sendiri|pasang\s+infus)\b/i,
  },
];

export interface ProfileInsightSafetyCheck {
  safe: boolean;
  violations: string[];
}

/**
 * Memvalidasi keamanan klinis dan konsistensi output LLM terhadap status deterministik balita.
 */
export function validateProfileInsightSafety(
  output: z.infer<typeof profileInsightAiOutputSchema>,
  ctx: ProfileInsightContext
): ProfileInsightSafetyCheck {
  const violations: string[] = [];
  const allTexts = [
    output.headline,
    output.priority_action,
    output.monitoring_focus,
    ...output.key_highlights,
  ];

  for (const text of allTexts) {
    for (const rule of DISALLOWED_PATTERNS) {
      if (rule.regex.test(text)) {
        violations.push(`Melanggar guardrail keamanan (${rule.label}).`);
      }
    }
    if (
      ctx.usiaBulan < 6 &&
      /\b(berikan\s+mpasi|makanan\s+keluarga|nasi\s+tim)\b/i.test(text)
    ) {
      violations.push("Menyarankan makanan padat pada bayi usia < 6 bulan.");
    }
  }

  // Konsistensi status Normal: tidak boleh menimbulkan kepanikan keliru
  if (ctx.statusKeseluruhan === "Normal" && ctx.aturanTerpicu.length === 0) {
    const combined = allTexts.join(" ").toLowerCase();
    if (combined.includes("segera bawa ke rumah sakit") || combined.includes("gizi buruk")) {
      violations.push("Narasi tidak konsisten dengan status Normal.");
    }
  }

  return {
    safe: violations.length === 0,
    violations,
  };
}

export const PROFILE_INSIGHT_SYSTEM_PROMPT = [
  "Anda adalah analis pertumbuhan balita Posyandu+ yang menyusun ringkasan dan insight Profil Kesehatan Keseluruhan bagi Kader Posyandu, Bidan Desa, dan Orang Tua di Indonesia (mengacu Permenkes No. 2/2020 & Buku KIA).",
  "Aturan ketat:",
  "1. JANGAN mengubah atau membantah status_keseluruhan yang sudah dihitung secara deterministik.",
  "2. Sampaikan bahasa Indonesia yang jelas, empatik, objektif, dan tidak menyalahkan orang tua.",
  "3. key_highlights wajib berisi 2-3 poin spesifik yang merujuk langsung pada indikator/angka anak (sebutkan baik hal yang sudah normal/baik maupun hal yang perlu perhatian).",
  "4. Jika status_keseluruhan = 'Kritis', next_follow_up_label WAJIB 'Segera (Hari Ini)' dan priority_action wajib menganjurkan pemeriksaan segera ke Puskesmas atau rumah sakit.",
  "5. Untuk bayi < 6 bulan, fokus hanya pada ASI Eksklusif dan pemantauan tumbuh kembang, JANGAN menyarankan MPASI atau makanan keluarga.",
  "6. DILARANG mendiagnosis penyakit, meresepkan obat/dosis farmasi, atau menyebut identitas pribadi anak/orang tua.",
].join("\n");

/**
 * Membangun user prompt anonim (bebas PII) untuk generasi insight profil kesehatan.
 */
export function buildProfileInsightUserPrompt(ctx: ProfileInsightContext): string {
  const indicatorLines = Object.entries(ctx.statusPerIndikator)
    .filter(([, val]) => Boolean(val && (val.nilai_z !== null || val.klasifikasi !== "Tidak dapat dihitung")))
    .map(([key, val]) => {
      const zStr =
        val?.nilai_z !== null && val?.nilai_z !== undefined
          ? `${val.nilai_z.toFixed(2)} SD`
          : "-";
      const extra = val?.flag_biologis_tidak_mungkin ? " [ANOMALI BIOLOGIS]" : "";
      return `${key}: ${zStr} (${val?.klasifikasi ?? "-"})${extra}`;
    })
    .join("; ");

  const rulesText =
    ctx.aturanTerpicu.length > 0
      ? ctx.aturanTerpicu.map((r) => `[${r.kode}/${r.tingkat}] ${r.alasan_awam}`).join(" | ")
      : "Tidak ada aturan risiko terpicu";

  const deltaText = ctx.growthDelta?.previousMeasurement
    ? `Perubahan BB: ${ctx.growthDelta.weightDiffGram ?? 0} g (target KBM: ${ctx.growthDelta.requiredKbmGram ?? 0} g, status: ${ctx.growthDelta.weightGainStatus}); Perubahan PB/TB: ${ctx.growthDelta.heightDiffCm !== null ? `${ctx.growthDelta.heightDiffCm} cm` : "tidak tercatat"}.`
    : "Kunjungan pertama (belum ada data pembanding sebelumnya).";

  return [
    `Usia saat ukur: ${Math.max(0, Math.floor(ctx.usiaBulan))} bulan (${ctx.jenisKelamin === "M" ? "Laki-laki" : "Perempuan"}).`,
    `Jumlah kunjungan tercatat: ${ctx.totalVisits ?? 1}.`,
    `Status kesehatan keseluruhan (deterministik): ${ctx.statusKeseluruhan}.`,
    `Pengukuran terakhir: BB ${ctx.bbKg} kg, PB/TB ${ctx.pbTbCm ?? "-"} cm, LK ${ctx.lkCm ?? "-"} cm, LiLA ${ctx.lilaCm ?? "-"} cm.`,
    `Tren BB: ${ctx.trenBb ?? "Kunjungan Pertama"}. ${deltaText}`,
    `Skrining LiLA: ${ctx.statusLila ?? "Tidak diukur"}.`,
    `ASI Eksklusif: ${ctx.asiEksklusif === true ? "Ya" : ctx.asiEksklusif === false ? "Tidak" : "Tidak tercatat"}. Imunisasi: ${ctx.imunisasi ?? "Tidak tercatat"}.`,
    `Indikator Z-Score: ${indicatorLines || "Belum tersedia"}.`,
    `Aturan klinis terpicu: ${rulesText}.`,
    "Susun insight profil kesehatan yang akurat, hangat, dan dapat langsung ditindaklanjuti.",
  ].join("\n");
}

/**
 * Membangun insight profil kesehatan secara deterministik (bebas LLM) sebagai fallback otomatis.
 */
export function buildDeterministicProfileInsight(
  ctx: ProfileInsightContext
): HealthProfileAiInsight {
  const syntheticProfile: HealthProfile = {
    id: "deterministic",
    child_id: "deterministic",
    measurement_id: "deterministic",
    status_keseluruhan: ctx.statusKeseluruhan,
    status_per_indikator: ctx.statusPerIndikator as HealthProfile["status_per_indikator"],
    status_lila: ctx.statusLila ?? null,
    aturan_terpicu: ctx.aturanTerpicu,
    tren_bb: ctx.trenBb ?? undefined,
    dihitung_pada: new Date().toISOString(),
  };

  const exec = buildProfileExecutiveSummary(syntheticProfile, ctx.growthDelta);
  const highlights: string[] = [];

  // Sorotan 1: Indikator normal/baik
  const normalInds = Object.values(ctx.statusPerIndikator).filter(
    (z): z is ZScoreResult =>
      Boolean(
        z &&
          !z.flag_biologis_tidak_mungkin &&
          z.nilai_z !== null &&
          z.nilai_z >= -2 &&
          z.nilai_z <= 1
      )
  );
  if (normalInds.length > 0) {
    highlights.push(
      `Indikator dalam rentang baik: ${normalInds.map((z) => `${z.indikator} (${z.nilai_z?.toFixed(2)} SD)`).join(", ")}.`
    );
  }

  // Sorotan 2: Indikator yang perlu perhatian atau aturan terpicu
  const attentionInds = Object.values(ctx.statusPerIndikator).filter(
    (z): z is ZScoreResult =>
      Boolean(
        z &&
          (z.flag_biologis_tidak_mungkin ||
            (z.nilai_z !== null && (z.nilai_z < -2 || z.nilai_z > 1)))
      )
  );
  if (attentionInds.length > 0) {
    highlights.push(
      `Perlu perhatian khusus pada: ${attentionInds.map((z) => `${z.indikator} ${z.nilai_z !== null ? `${z.nilai_z.toFixed(2)} SD` : ""} (${z.klasifikasi})`).join(", ")}.`
    );
  } else if (ctx.statusLila) {
    highlights.push(`Hasil skrining lingkar lengan atas (LiLA): ${ctx.statusLila}.`);
  }

  // Sorotan 3: Tren pertumbuhan / KBM / baseline
  if (ctx.growthDelta?.previousMeasurement && ctx.growthDelta.weightDiffGram !== null) {
    const sign = ctx.growthDelta.weightDiffGram >= 0 ? "+" : "";
    highlights.push(
      `Perubahan berat badan ${sign}${ctx.growthDelta.weightDiffGram} g dibanding kunjungan ${ctx.growthDelta.previousMeasurement.tgl_ukur} (target KBM: +${ctx.growthDelta.requiredKbmGram ?? 0} g, status ${ctx.growthDelta.weightGainStatus}).`
    );
  } else {
    highlights.push(
      `Kunjungan ini menjadi baseline awal (BB ${ctx.bbKg} kg${ctx.pbTbCm !== null ? `, PB/TB ${ctx.pbTbCm} cm` : ""}) untuk memantau tren kenaikan berat badan bulan depan.`
    );
  }

  const monitoringFocus =
    ctx.statusKeseluruhan === "Kritis"
      ? "Pastikan rujukan ke Puskesmas/RS terlaksana hari ini dan catat hasil evaluasi tenaga kesehatan pada kunjungan berikutnya."
      : ctx.statusKeseluruhan === "Berisiko"
        ? "Pantau kenaikan berat badan sesuai target KBM dan evaluasi ulang tinggi/panjang badan serta asupan protein hewani dalam 2 minggu."
        : ctx.statusKeseluruhan === "Waspada"
          ? "Evaluasi pola makan harian dan pastikan berat badan kembali naik (N) memenuhi target KBM pada penimbangan berikutnya."
          : "Pertahankan kecukupan gizi harian dan pastikan pengukuran BB serta PB/TB tercatat rutin setiap bulan di Posyandu.";

  return {
    headline: exec.headline,
    priority_action: exec.priorityAction,
    next_follow_up_label: exec.nextFollowUpLabel,
    key_highlights: highlights.slice(0, 3),
    monitoring_focus: monitoringFocus,
    is_ai_generated: false,
    model_used: null,
    prompt_version: PROFILE_INSIGHT_STATIC_PROMPT_VERSION,
    generated_at: new Date().toISOString(),
  };
}

interface OpenAiChatResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
      refusal?: string | null;
    };
  }>;
  usage?: OpenAiTokenUsage;
}

/**
 * Menghasilkan Insight Profil Kesehatan Keseluruhan via OpenAI (`gpt-4o-mini`)
 * dengan validasi skema, guardrail klinis, cost-tracker, dan fallback deterministik otomatis.
 */
export async function generateProfileInsight(
  ctx: ProfileInsightContext,
  deps: GenerateProfileInsightDeps = {}
): Promise<GenerateProfileInsightResult> {
  if (deps.mode === "static_only") {
    return {
      insight: buildDeterministicProfileInsight(ctx),
      fallbackReason: "mode_static_only",
      estimatedCostUsd: 0,
    };
  }

  const apiKey = deps.apiKey ?? process.env.OPENAI_API_KEY;
  if (!apiKey || apiKey === "your-openai-api-key") {
    return {
      insight: buildDeterministicProfileInsight(ctx),
      fallbackReason: "openai_key_not_configured",
      estimatedCostUsd: 0,
    };
  }

  const budgetCheck = checkLlmBudgetAndRateLimit({
    userId: deps.userId,
    currentMonthlySpendUsd: deps.currentMonthlySpendUsd ?? 0,
    userCallsLastHour: deps.userCallsLastHour ?? 0,
    config: deps.budgetConfig,
  });

  if (!budgetCheck.allowed) {
    return {
      insight: buildDeterministicProfileInsight(ctx),
      fallbackReason: budgetCheck.budgetExceeded ? "budget_exceeded" : "rate_limited",
      estimatedCostUsd: 0,
    };
  }

  const model =
    deps.model ??
    process.env.OPENAI_PROFILE_MODEL ??
    process.env.OPENAI_TEXT_MODEL ??
    "gpt-4o-mini";
  const endpoint =
    deps.endpoint ?? "https://api.openai.com/v1/chat/completions";
  const timeoutMs = deps.timeoutMs ?? 10_000;
  const fetcher = deps.fetcher ?? fetch;
  const startMs = Date.now();

  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetcher(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        temperature: 0.25,
        messages: [
          { role: "system", content: PROFILE_INSIGHT_SYSTEM_PROMPT },
          { role: "user", content: buildProfileInsightUserPrompt(ctx) },
        ],
        response_format: OPENAI_PROFILE_INSIGHT_RESPONSE_FORMAT,
      }),
    });

    if (!response.ok) {
      let detail = "";
      try {
        detail = (await response.text()).slice(0, 200);
      } catch {
        // Abaikan jika body error gagal dibaca
      }
      logger.warn("OpenAI profile insight fallback karena respons HTTP non-OK", {
        status: response.status,
        model,
        detail,
      });
      return {
        insight: buildDeterministicProfileInsight(ctx),
        fallbackReason: `openai_http_${response.status}`,
        estimatedCostUsd: 0,
      };
    }

    const body = (await response.json()) as OpenAiChatResponse;
    const rawContent = body.choices?.[0]?.message?.content;
    if (!rawContent || body.choices?.[0]?.message?.refusal) {
      return {
        insight: buildDeterministicProfileInsight(ctx),
        fallbackReason: "openai_empty_or_refusal",
        estimatedCostUsd: 0,
      };
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawContent);
    } catch {
      return {
        insight: buildDeterministicProfileInsight(ctx),
        fallbackReason: "openai_invalid_json",
        estimatedCostUsd: 0,
      };
    }

    const validated = profileInsightAiOutputSchema.safeParse(parsedJson);
    if (!validated.success) {
      return {
        insight: buildDeterministicProfileInsight(ctx),
        fallbackReason: "openai_schema_mismatch",
        estimatedCostUsd: 0,
      };
    }

    const safety = validateProfileInsightSafety(validated.data, ctx);
    if (!safety.safe) {
      return {
        insight: buildDeterministicProfileInsight(ctx),
        fallbackReason: `safety_filter_rejected:${safety.violations[0] ?? "unknown"}`,
        estimatedCostUsd: 0,
      };
    }

    const isCritical =
      ctx.statusKeseluruhan === "Kritis" ||
      ctx.aturanTerpicu.some((r) => r.kode === "R5");

    const finalFollowUp = isCritical
      ? "Segera (Hari Ini)"
      : validated.data.next_follow_up_label;

    const finalPriorityAction =
      isCritical &&
      !/puskesmas|rumah\s+sakit|fasilitas\s+kesehatan/i.test(validated.data.priority_action)
        ? CRITICAL_FIXED_TEMPLATE
        : validated.data.priority_action;

    const estimatedCostUsd = estimateOpenAiCostUsd(model, body.usage);

    if (deps.supabaseClient) {
      await logExtractionAttempt(
        {
          measurement_id: deps.measurementId ?? null,
          model,
          versi_prompt: PROFILE_INSIGHT_AI_PROMPT_VERSION,
          keyakinan: null,
          latensi_ms: Date.now() - startMs,
          estimasi_biaya_usd: estimatedCostUsd,
        },
        { supabaseClient: deps.supabaseClient }
      );
    }

    return {
      insight: {
        headline: validated.data.headline,
        priority_action: finalPriorityAction,
        next_follow_up_label: finalFollowUp,
        key_highlights: validated.data.key_highlights.slice(0, 3),
        monitoring_focus: validated.data.monitoring_focus,
        is_ai_generated: true,
        model_used: model,
        prompt_version: PROFILE_INSIGHT_AI_PROMPT_VERSION,
        generated_at: new Date().toISOString(),
      },
      fallbackReason: null,
      estimatedCostUsd,
    };
  } catch (err: unknown) {
    const reason =
      err instanceof Error && err.name === "AbortError"
        ? "openai_timeout"
        : "openai_network_error";
    return {
      insight: buildDeterministicProfileInsight(ctx),
      fallbackReason: reason,
      estimatedCostUsd: 0,
    };
  } finally {
    clearTimeout(timeoutHandle);
  }
}
