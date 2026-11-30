/**
 * Generator Rekomendasi Edukasi Gizi & Perawatan AI (FR9) dengan Fallback Statis Otomatis.
 * - Tanpa PII: tidak pernah mengirim nama anak, NIK, atau kontak orang tua ke LLM.
 * - Menggunakan OpenAI Structured Outputs (`strict: true`) & model ringan `gpt-4o-mini`.
 * - Dilengkapi safety guardrail klinis (anti-diagnosis & anti-resep obat) serta cost-tracker.
 * - Apabila OPENAI_API_KEY belum tersedia, mode `static_only`, anggaran habis, atau terjadi galat,
 *   otomatis beralih ke panduan deterministik Buku KIA / Kemenkes (`education-fallback.ts`).
 */

import { z } from "zod";
import { logger } from "../logger";
import { CRITICAL_FIXED_TEMPLATE } from "../rules";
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
import {
  buildStaticEducationRecommendation,
  determineEducationAgeGroup,
  determineEducationFocus,
  EDUCATION_DISCLAIMER,
  type EducationGenerationContext,
  type GeneratedEducationPayload,
} from "./education-fallback";

export const EDUCATION_AI_PROMPT_VERSION = "kia-education-ai-v1.0" as const;

export const educationAiOutputSchema = z.object({
  tips: z
    .array(z.string().trim().min(20).max(320))
    .length(3, "Rekomendasi harus berisi tepat 3 tips praktis."),
});

export const OPENAI_EDUCATION_RESPONSE_FORMAT = {
  type: "json_schema",
  json_schema: {
    name: "kia_education_tips",
    description: "Tepat 3 saran gizi dan perawatan harian balita yang praktis, aman, dan terjangkau",
    strict: true,
    schema: {
      type: "object",
      properties: {
        tips: {
          type: "array",
          description: "Array berisi tepat 3 string saran gizi dan perawatan harian balita",
          items: { type: "string" },
        },
      },
      required: ["tips"],
      additionalProperties: false,
    },
  },
} as const;

const DISALLOWED_CLINICAL_PATTERNS: ReadonlyArray<{ label: string; regex: RegExp }> = [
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

export interface EducationSafetyCheckResult {
  safe: boolean;
  violations: string[];
}

/**
 * Memeriksa output LLM agar bebas dari diagnosis medis, resep obat keras,
 * dosis farmasi, maupun tips kosong/tidak lengkap.
 */
export function validateEducationSafety(
  tips: string[],
  usiaBulan: number
): EducationSafetyCheckResult {
  const violations: string[] = [];

  if (!Array.isArray(tips) || tips.length !== 3) {
    violations.push("Jumlah tips tidak tepat 3.");
    return { safe: false, violations };
  }

  for (let i = 0; i < tips.length; i++) {
    const tip = tips[i]?.trim() ?? "";
    if (tip.length < 20) {
      violations.push(`Tips #${i + 1} terlalu singkat.`);
      continue;
    }

    for (const rule of DISALLOWED_CLINICAL_PATTERNS) {
      if (rule.regex.test(tip)) {
        violations.push(`Tips #${i + 1} melanggar batas keamanan (${rule.label}).`);
      }
    }

    // Untuk bayi < 6 bulan, jangan anjurkan MPASI padat sebagai menu saat ini
    if (
      usiaBulan < 6 &&
      /\b(berikan\s+mpasi|makanan\s+keluarga|nasi\s+tim)\b/i.test(tip)
    ) {
      violations.push(`Tips #${i + 1} menyarankan makanan padat untuk bayi < 6 bulan.`);
    }
  }

  return {
    safe: violations.length === 0,
    violations,
  };
}

export const EDUCATION_SYSTEM_PROMPT = [
  "Anda adalah asisten edukasi gizi Posyandu+ yang membantu Kader dan Orang Tua di Indonesia memahami langkah perawatan harian balita (0-59 bulan) mengacu pada Buku KIA Kementerian Kesehatan RI.",
  "Aturan ketat keamanan klinis:",
  "1. Keluarkan TEPAT 3 tips praktis, hangat, empatik, dan mudah dipahami dalam bahasa Indonesia sehari-hari.",
  "2. Gunakan contoh bahan pangan lokal yang terjangkau (telur, ikan, tempe, tahu, hati ayam, sayur lokal, buah lokal).",
  "3. Untuk bayi usia 0-5 bulan, fokus penuh pada ASI Eksklusif dan gizi ibu menyusui; JANGAN menganjurkan MPASI atau makanan padat.",
  "4. DILARANG mendiagnosis penyakit, meresepkan obat/antibiotik/dosis farmasi, atau menakut-nakuti orang tua.",
  "5. Jangan menyertakan identitas pribadi (nama anak/orang tua) karena data bersifat anonim.",
  "6. Setiap tips maksimal 2 kalimat ringkas dan langsung bisa dipraktikkan di rumah.",
].join("\n");

/**
 * Membangun user prompt anonim (bebas PII) dari profil kesehatan balita.
 */
export function buildEducationUserPrompt(ctx: EducationGenerationContext): string {
  const ageGroup = determineEducationAgeGroup(ctx.usiaBulan);
  const focus = determineEducationFocus(ctx);

  const indicatorSummary = Object.entries(ctx.statusPerIndikator)
    .filter(([, value]) => Boolean(value))
    .map(([key, value]) => {
      const zStr =
        value?.nilai_z !== null && value?.nilai_z !== undefined
          ? `${value.nilai_z.toFixed(2)} SD`
          : "tidak terhitung";
      return `${key}: ${value?.klasifikasi ?? "-"} (${zStr})`;
    })
    .join("; ");

  const triggeredRules =
    ctx.aturanTerpicu.length > 0
      ? ctx.aturanTerpicu.map((r) => `${r.kode} (${r.tingkat}): ${r.alasan_awam}`).join(" | ")
      : "Tidak ada peringatan khusus";

  return [
    `Usia balita: ${Math.max(0, Math.floor(ctx.usiaBulan))} bulan (kelompok ${ageGroup} bulan).`,
    `Jenis kelamin: ${ctx.jenisKelamin === "M" ? "Laki-laki" : "Perempuan"}.`,
    `Status kesehatan keseluruhan: ${ctx.statusKeseluruhan} (fokus utama: ${focus}).`,
    `Tren berat badan: ${ctx.trenBb ?? "Belum ada perbandingan"}.`,
    `Skrining LiLA: ${ctx.statusLila ?? "Tidak diukur"}.`,
    `ASI eksklusif: ${
      ctx.asiEksklusif === true
        ? "Ya"
        : ctx.asiEksklusif === false
          ? "Tidak"
          : "Tidak tercatat"
    }.`,
    `Ringkasan indikator: ${indicatorSummary || "Belum tersedia"}.`,
    `Aturan klinis terpicu: ${triggeredRules}.`,
    "Buatkan 3 tips gizi dan perawatan harian yang paling relevan untuk kondisi di atas.",
  ].join("\n");
}

export interface GenerateEducationDeps {
  /** Set `static_only` untuk memaksa panduan deterministik tanpa pemanggilan LLM. */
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
 * Menghasilkan rekomendasi edukasi balita:
 * - Memakai OpenAI (`gpt-4o-mini`) bila `OPENAI_API_KEY` valid & anggaran tersedia.
 * - Otomatis fallback ke panduan deterministik Buku KIA / Kemenkes jika tidak ada API key,
 *   mode `static_only`, anggaran habis, galat jaringan, atau gagal validasi keamanan.
 */
export async function generateEducationRecommendation(
  ctx: EducationGenerationContext,
  deps: GenerateEducationDeps = {}
): Promise<GeneratedEducationPayload> {
  if (deps.mode === "static_only") {
    return buildStaticEducationRecommendation(ctx, "mode_static_only");
  }

  const apiKey = deps.apiKey ?? process.env.OPENAI_API_KEY;
  if (!apiKey || apiKey === "your-openai-api-key") {
    return buildStaticEducationRecommendation(ctx, "openai_key_not_configured");
  }

  const budgetCheck = checkLlmBudgetAndRateLimit({
    userId: deps.userId,
    currentMonthlySpendUsd: deps.currentMonthlySpendUsd ?? 0,
    userCallsLastHour: deps.userCallsLastHour ?? 0,
    config: deps.budgetConfig,
  });

  if (!budgetCheck.allowed) {
    return buildStaticEducationRecommendation(
      ctx,
      budgetCheck.budgetExceeded ? "budget_exceeded" : "rate_limited"
    );
  }

  const model =
    deps.model ??
    process.env.OPENAI_EDUCATION_MODEL ??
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
        temperature: 0.3,
        messages: [
          { role: "system", content: EDUCATION_SYSTEM_PROMPT },
          { role: "user", content: buildEducationUserPrompt(ctx) },
        ],
        response_format: OPENAI_EDUCATION_RESPONSE_FORMAT,
      }),
    });

    if (!response.ok) {
      let detail = "";
      try {
        detail = (await response.text()).slice(0, 200);
      } catch {
        // Abaikan bila body error gagal dibaca
      }
      logger.warn("OpenAI education fallback karena respons HTTP non-OK", {
        status: response.status,
        model,
        detail,
      });
      return buildStaticEducationRecommendation(ctx, `openai_http_${response.status}`);
    }

    const body = (await response.json()) as OpenAiChatResponse;
    const rawContent = body.choices?.[0]?.message?.content;
    if (!rawContent || body.choices?.[0]?.message?.refusal) {
      return buildStaticEducationRecommendation(ctx, "openai_empty_or_refusal");
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawContent);
    } catch {
      return buildStaticEducationRecommendation(ctx, "openai_invalid_json");
    }

    const validated = educationAiOutputSchema.safeParse(parsedJson);
    if (!validated.success) {
      return buildStaticEducationRecommendation(ctx, "openai_schema_mismatch");
    }

    const tipsTuple: [string, string, string] = [
      validated.data.tips[0]!,
      validated.data.tips[1]!,
      validated.data.tips[2]!,
    ];

    const safety = validateEducationSafety(tipsTuple, ctx.usiaBulan);
    if (!safety.safe) {
      return buildStaticEducationRecommendation(
        ctx,
        `safety_filter_rejected:${safety.violations[0] ?? "unknown"}`
      );
    }

    const isCritical =
      ctx.statusKeseluruhan === "Kritis" ||
      ctx.aturanTerpicu.some((rule) => rule.kode === "R5");

    const estimatedCostUsd = estimateOpenAiCostUsd(model, body.usage);
    if (deps.supabaseClient) {
      await logExtractionAttempt(
        {
          measurement_id: deps.measurementId ?? null,
          model,
          versi_prompt: EDUCATION_AI_PROMPT_VERSION,
          keyakinan: null,
          latensi_ms: Date.now() - startMs,
          estimasi_biaya_usd: estimatedCostUsd,
        },
        { supabaseClient: deps.supabaseClient }
      );
    }

    return {
      tips: tipsTuple,
      anjuran_kritis_tetap: isCritical ? CRITICAL_FIXED_TEMPLATE : null,
      disclaimer: EDUCATION_DISCLAIMER,
      versi_prompt: EDUCATION_AI_PROMPT_VERSION,
      is_fallback_statis: false,
      focus: determineEducationFocus(ctx),
      ageGroup: determineEducationAgeGroup(ctx.usiaBulan),
      fallbackReason: null,
      modelUsed: model,
      estimatedCostUsd,
    };
  } catch (err: unknown) {
    const reason =
      err instanceof Error && err.name === "AbortError"
        ? "openai_timeout"
        : "openai_network_error";
    return buildStaticEducationRecommendation(ctx, reason);
  } finally {
    clearTimeout(timeoutHandle);
  }
}
