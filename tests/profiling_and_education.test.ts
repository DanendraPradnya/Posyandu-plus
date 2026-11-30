import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  buildStaticEducationRecommendation,
  determineEducationAgeGroup,
  determineEducationFocus,
  EDUCATION_DISCLAIMER,
  type EducationGenerationContext,
} from "../lib/ai/education-fallback";
import {
  OPENAI_KIA_RESPONSE_FORMAT,
} from "../lib/ai/extraction-schema";
import {
  buildEducationUserPrompt,
  generateEducationRecommendation,
  OPENAI_EDUCATION_RESPONSE_FORMAT,
  validateEducationSafety,
} from "../lib/ai/generate-education";
import {
  buildDeterministicProfileInsight,
  buildProfileInsightUserPrompt,
  generateProfileInsight,
  OPENAI_PROFILE_INSIGHT_RESPONSE_FORMAT,
  validateProfileInsightSafety,
  type ProfileInsightContext,
} from "../lib/ai/generate-profile-insight";
import {
  buildProfileExecutiveSummary,
  buildProfileTimeline,
  computeGrowthDelta,
  extractProfileAiInsight,
  filterChildrenByRiskStatus,
  getIndicatorSeverity,
  getProfileIndicators,
  getZScoreMeterPercent,
  selectLatestHealthProfile,
} from "../lib/clinical/profile-insights";
import { CRITICAL_FIXED_TEMPLATE } from "../lib/rules";
import type { HealthProfile, Measurement, ZScoreResult } from "../lib/types";

const ROOT = path.resolve(__dirname, "..");

function makeMeasurement(overrides: Partial<Measurement> = {}): Measurement {
  return {
    id: overrides.id ?? "m-1",
    child_id: overrides.child_id ?? "child-1",
    tgl_ukur: overrides.tgl_ukur ?? "2026-06-01",
    usia_bulan: overrides.usia_bulan ?? 12,
    bb_kg: overrides.bb_kg ?? 9.5,
    pb_tb_cm: overrides.pb_tb_cm !== undefined ? overrides.pb_tb_cm : 75.5,
    cara_ukur: overrides.cara_ukur !== undefined ? overrides.cara_ukur : "berbaring",
    lk_cm: overrides.lk_cm !== undefined ? overrides.lk_cm : 45.5,
    lila_cm: overrides.lila_cm !== undefined ? overrides.lila_cm : 14.0,
    imunisasi: overrides.imunisasi !== undefined ? overrides.imunisasi : "MR",
    asi_eksklusif: overrides.asi_eksklusif !== undefined ? overrides.asi_eksklusif : null,
    sumber: overrides.sumber ?? "manual",
    verified_by: overrides.verified_by ?? "user-1",
    verified_at: overrides.verified_at ?? "2026-06-01T08:00:00.000Z",
    foto_ref: overrides.foto_ref ?? null,
  };
}

function makeZ(
  indikator: ZScoreResult["indikator"],
  nilaiZ: number | null,
  klasifikasi: string,
  extra: Partial<ZScoreResult> = {}
): ZScoreResult {
  return {
    indikator,
    nilai_z: nilaiZ,
    klasifikasi,
    flag_biologis_tidak_mungkin: extra.flag_biologis_tidak_mungkin ?? false,
    koreksi_cara_ukur_cm: extra.koreksi_cara_ukur_cm ?? 0,
    versi_tabel: "WHO-2006-Permenkes-2-2020-v1",
  };
}

function makeProfile(overrides: Partial<HealthProfile> = {}): HealthProfile {
  return {
    id: overrides.id ?? "hp-1",
    child_id: overrides.child_id ?? "child-1",
    measurement_id: overrides.measurement_id ?? "m-1",
    status_keseluruhan: overrides.status_keseluruhan ?? "Normal",
    status_per_indikator: overrides.status_per_indikator ?? {
      "BB/U": makeZ("BB/U", 0.1, "Berat badan normal"),
      "PB/U": makeZ("PB/U", 0.0, "Normal"),
      "TB/U": undefined,
      "BB/PB": makeZ("BB/PB", 0.2, "Gizi baik"),
      "BB/TB": undefined,
      "IMT/U": makeZ("IMT/U", 0.2, "Gizi baik"),
      "LK/U": makeZ("LK/U", 0.0, "Normal"),
    },
    status_lila: overrides.status_lila ?? "Gizi baik (>= 12,5 cm)",
    aturan_terpicu: overrides.aturan_terpicu ?? [],
    tren_bb: overrides.tren_bb ?? "Naik (N)",
    dihitung_pada: overrides.dihitung_pada ?? "2026-06-01T08:05:00.000Z",
  };
}

describe("Profiling Kesehatan & Mesin Rekomendasi Edukasi (Bebas LLM + Pluggable AI)", () => {
  describe("1. Mesin Rekomendasi Deterministik Buku KIA (Tanpa API LLM)", () => {
    it("memetakan kelompok usia dengan tepat untuk 0-59 bulan", () => {
      expect(determineEducationAgeGroup(0)).toBe("0-5");
      expect(determineEducationAgeGroup(5)).toBe("0-5");
      expect(determineEducationAgeGroup(6)).toBe("6-8");
      expect(determineEducationAgeGroup(9)).toBe("9-11");
      expect(determineEducationAgeGroup(18)).toBe("12-23");
      expect(determineEducationAgeGroup(36)).toBe("24-59");
    });

    it("memprioritaskan fokus klinis secara deterministik (Kritis > Wasting > Stunting > Growth Faltering > Gizi Lebih > Normal)", () => {
      const criticalCtx: EducationGenerationContext = {
        usiaBulan: 14,
        jenisKelamin: "M",
        statusKeseluruhan: "Kritis",
        aturanTerpicu: [{ kode: "R5", tingkat: "Kritis", alasan_awam: "Z < -3 SD" }],
        statusPerIndikator: {
          "PB/U": makeZ("PB/U", -3.4, "Sangat pendek (severely stunted)"),
        },
      };
      expect(determineEducationFocus(criticalCtx)).toBe("kritis");

      const stuntingCtx: EducationGenerationContext = {
        usiaBulan: 18,
        jenisKelamin: "F",
        statusKeseluruhan: "Berisiko",
        aturanTerpicu: [{ kode: "R4", tingkat: "Berisiko", alasan_awam: "PB/U < -2 SD" }],
        statusPerIndikator: {
          "BB/U": makeZ("BB/U", -1.2, "Berat badan normal"),
          "PB/U": makeZ("PB/U", -2.4, "Pendek (stunted)"),
          "BB/PB": makeZ("BB/PB", -0.5, "Gizi baik"),
        },
      };
      expect(determineEducationFocus(stuntingCtx)).toBe("stunting");

      const growthFalteringCtx: EducationGenerationContext = {
        usiaBulan: 10,
        jenisKelamin: "M",
        statusKeseluruhan: "Waspada",
        trenBb: "Tidak Naik (T)",
        aturanTerpicu: [{ kode: "R1", tingkat: "Waspada", alasan_awam: "2T" }],
        statusPerIndikator: {
          "BB/U": makeZ("BB/U", -0.8, "Berat badan normal"),
        },
      };
      expect(determineEducationFocus(growthFalteringCtx)).toBe("growth_faltering");
    });

    it("menghasilkan tepat 3 tips, template kritis wajib untuk R5, dan disclaimer untuk seluruh kelompok usia", () => {
      const ages = [2, 7, 10, 16, 36];
      for (const usiaBulan of ages) {
        const normalRes = buildStaticEducationRecommendation({
          usiaBulan,
          jenisKelamin: "M",
          statusKeseluruhan: "Normal",
          aturanTerpicu: [],
          statusPerIndikator: {},
        });
        expect(normalRes.tips).toHaveLength(3);
        expect(normalRes.is_fallback_statis).toBe(true);
        expect(normalRes.anjuran_kritis_tetap).toBeNull();
        expect(normalRes.disclaimer).toBe(EDUCATION_DISCLAIMER);

        const criticalRes = buildStaticEducationRecommendation({
          usiaBulan,
          jenisKelamin: "F",
          statusKeseluruhan: "Kritis",
          aturanTerpicu: [{ kode: "R5", tingkat: "Kritis", alasan_awam: "Kritis" }],
          statusPerIndikator: {},
        });
        expect(criticalRes.tips).toHaveLength(3);
        expect(criticalRes.anjuran_kritis_tetap).toBe(CRITICAL_FIXED_TEMPLATE);
      }
    });

    it("tidak menyarankan makanan padat MPASI pada bayi usia 0-5 bulan", () => {
      const babyRes = buildStaticEducationRecommendation({
        usiaBulan: 3,
        jenisKelamin: "M",
        statusKeseluruhan: "Normal",
        asiEksklusif: true,
        aturanTerpicu: [],
        statusPerIndikator: {},
      });
      const safety = validateEducationSafety(babyRes.tips, 3);
      expect(safety.safe).toBe(true);
    });
  });

  describe("2. Generator Rekomendasi Pluggable AI & Safety Guardrail", () => {
    const sampleCtx: EducationGenerationContext = {
      usiaBulan: 14,
      jenisKelamin: "M",
      statusKeseluruhan: "Berisiko",
      trenBb: "Tidak Naik (T)",
      aturanTerpicu: [{ kode: "R4", tingkat: "Berisiko", alasan_awam: "PB/U -2.3 SD" }],
      statusPerIndikator: {
        "PB/U": makeZ("PB/U", -2.3, "Pendek (stunted)"),
      },
    };

    it("otomatis fallback ke panduan statis tanpa error jika OPENAI_API_KEY tidak disetel atau mode static_only", async () => {
      const resStatic = await generateEducationRecommendation(sampleCtx, {
        mode: "static_only",
      });
      expect(resStatic.is_fallback_statis).toBe(true);
      expect(resStatic.fallbackReason).toBe("mode_static_only");
      expect(resStatic.tips).toHaveLength(3);

      const resNoKey = await generateEducationRecommendation(sampleCtx, {
        apiKey: "",
      });
      expect(resNoKey.is_fallback_statis).toBe(true);
      expect(resNoKey.fallbackReason).toBe("openai_key_not_configured");
    });

    it("menolak output AI yang melanggar keamanan (resep obat / MPASI bayi < 6 bln) dan jatuh ke fallback statis", async () => {
      const unsafeSafety = validateEducationSafety(
        [
          "Berikan antibiotik amoksisilin 250 mg setiap pagi untuk mempercepat kenaikan berat badan.",
          "Sajikan telur ayam rebus dan ikan kembung setiap hari bersama nasi hangat.",
          "Datang rutin ke Posyandu untuk pemantauan berat badan setiap bulan.",
        ],
        14
      );
      expect(unsafeSafety.safe).toBe(false);

      const mockUnsafeFetch = (async () =>
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    tips: [
                      "Berikan antibiotik sirup obat sesuai perkiraan sendiri agar anak cepat gemuk.",
                      "Berikan nasi tim dengan protein hewani setiap hari sesuai jadwal makan.",
                      "Pantau berat badan di Posyandu secara rutin setiap bulan sekali.",
                    ],
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )) as unknown as typeof fetch;

      const res = await generateEducationRecommendation(sampleCtx, {
        apiKey: "test-key",
        fetcher: mockUnsafeFetch,
      });
      expect(res.is_fallback_statis).toBe(true);
      expect(res.fallbackReason).toContain("safety_filter_rejected");
    });

    it("menerima output AI yang aman dan valid serta menjaga prompt bebas PII", async () => {
      const prompt = buildEducationUserPrompt(sampleCtx);
      expect(prompt).not.toContain("NIK");
      expect(prompt).toContain("Usia balita: 14 bulan");

      const mockSafeFetch = (async () =>
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    tips: [
                      "Berikan 1 butir telur ayam dan lauk ikan lokal setiap hari pada makanan keluarga anak.",
                      "Tambahkan 1 sendok teh minyak kelapa atau santan matang pada lauk untuk mendukung kejar tumbuh.",
                      "Jadwalkan penimbangan ulang di Posyandu dalam 2 minggu bersama Bidan Desa.",
                    ],
                  }),
                },
              },
            ],
            usage: { prompt_tokens: 300, completion_tokens: 120 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )) as unknown as typeof fetch;

      const res = await generateEducationRecommendation(sampleCtx, {
        apiKey: "test-key",
        fetcher: mockSafeFetch,
      });
      expect(res.is_fallback_statis).toBe(false);
      expect(res.tips).toHaveLength(3);
      expect(res.disclaimer).toBe(EDUCATION_DISCLAIMER);
      expect((res.estimatedCostUsd ?? 0) > 0).toBe(true);
    });
  });

  describe("3. Profiling Insights, Perbaikan Bug Backdate, & Filter Risiko", () => {
    it("memilih HealthProfile milik kunjungan tgl_ukur terbaru meskipun input backdate memiliki dihitung_pada lebih baru", () => {
      const olderVisit = makeMeasurement({
        id: "m-jan",
        tgl_ukur: "2026-01-15",
        usia_bulan: 10,
        bb_kg: 8.0,
      });
      const latestVisit = makeMeasurement({
        id: "m-mar",
        tgl_ukur: "2026-03-15",
        usia_bulan: 12,
        bb_kg: 9.2,
      });

      const hpOlderBackdated = makeProfile({
        id: "hp-jan",
        measurement_id: "m-jan",
        status_keseluruhan: "Berisiko",
        dihitung_pada: "2026-03-20T10:00:00.000Z", // Lebih baru karena input susulan
      });
      const hpLatest = makeProfile({
        id: "hp-mar",
        measurement_id: "m-mar",
        status_keseluruhan: "Normal",
        dihitung_pada: "2026-03-15T09:00:00.000Z",
      });

      const { profile, latestMeasurement } = selectLatestHealthProfile(
        [hpOlderBackdated, hpLatest],
        [olderVisit, latestVisit]
      );

      expect(latestMeasurement?.id).toBe("m-mar");
      expect(profile?.id).toBe("hp-mar");
      expect(profile?.status_keseluruhan).toBe("Normal");
    });

    it("menghitung delta pertumbuhan vs KBM dan menampilkan catatan pemantauan T 1x secara akurat", () => {
      const v1 = makeMeasurement({
        id: "m1",
        tgl_ukur: "2026-01-01",
        usia_bulan: 12,
        bb_kg: 9.5,
        pb_tb_cm: 75.0,
      });
      const v2 = makeMeasurement({
        id: "m2",
        tgl_ukur: "2026-02-01",
        usia_bulan: 13,
        bb_kg: 9.6, // +100 g < KBM 200 g -> T ke-1
        pb_tb_cm: 76.2,
      });

      const delta = computeGrowthDelta("M", [v1, v2]);
      expect(delta).not.toBeNull();
      expect(delta?.weightDiffGram).toBe(100);
      expect(delta?.requiredKbmGram).toBe(200);
      expect(delta?.weightGainStatus).toBe("T");
      expect(delta?.heightDiffCm).toBe(1.2);
      expect(delta?.singleNotRisingNote).toContain("T 1x");
    });

    it("memetakan warna semantik indikator Z-Score, meter visual, timeline, dan filter risiko dashboard", () => {
      expect(getIndicatorSeverity(makeZ("PB/U", -3.2, "Sangat pendek"))).toBe("critical");
      expect(getIndicatorSeverity(makeZ("PB/U", -2.3, "Pendek"))).toBe("risk");
      expect(getIndicatorSeverity(makeZ("BB/PB", 1.5, "Berisiko gizi lebih"))).toBe("warning");
      expect(getIndicatorSeverity(makeZ("BB/U", 0.2, "Normal"))).toBe("normal");
      expect(
        getIndicatorSeverity(
          makeZ("BB/U", 6.2, "Perlu pengukuran ulang", {
            flag_biologis_tidak_mungkin: true,
          })
        )
      ).toBe("critical");

      expect(getZScoreMeterPercent(0)).toBe(50);
      expect(getZScoreMeterPercent(-4)).toBe(0);
      expect(getZScoreMeterPercent(4)).toBe(100);

      const summary = buildProfileExecutiveSummary(
        makeProfile({
          status_keseluruhan: "Kritis",
          aturan_terpicu: [{ kode: "R5", tingkat: "Kritis", alasan_awam: "Kritis" }],
        })
      );
      expect(summary.nextFollowUpLabel).toContain("Segera");

      const timeline = buildProfileTimeline(
        [
          makeProfile({ id: "hp1", measurement_id: "m1", status_keseluruhan: "Waspada" }),
          makeProfile({ id: "hp2", measurement_id: "m2", status_keseluruhan: "Normal" }),
        ],
        [
          makeMeasurement({ id: "m1", tgl_ukur: "2026-01-01" }),
          makeMeasurement({ id: "m2", tgl_ukur: "2026-02-01" }),
        ]
      );
      expect(timeline.map((t) => t.statusKeseluruhan)).toEqual(["Normal", "Waspada"]);

      const children = [
        { id: "c1", latestStatus: "Kritis" as const },
        { id: "c2", latestStatus: "Normal" as const },
        { id: "c3", latestStatus: null },
      ];
      expect(filterChildrenByRiskStatus(children, "Kritis").map((c) => c.id)).toEqual(["c1"]);
      expect(filterChildrenByRiskStatus(children, "all")).toHaveLength(3);
    });
  });

  describe("4. Generator Insight Profil Kesehatan AI & Audit Kepatuhan Semua Skema OpenAI", () => {
    function assertStrictOpenAiSchemaValid(node: unknown, pathLabel: string): void {
      if (!node || typeof node !== "object") return;
      const obj = node as Record<string, unknown>;

      // Kata kunci yang tidak didukung validator OpenAI Structured Outputs strict: true
      const unsupportedKeywords = [
        "minimum",
        "maximum",
        "minItems",
        "maxItems",
        "minLength",
        "maxLength",
        "pattern",
        "format",
      ];
      for (const kw of unsupportedKeywords) {
        expect(
          kw in obj,
          `Kata kunci '${kw}' tidak diizinkan pada OpenAI strict schema di ${pathLabel}`
        ).toBe(false);
      }

      if (obj.type === "object" && obj.properties && typeof obj.properties === "object") {
        expect(
          obj.additionalProperties,
          `additionalProperties wajib false di ${pathLabel}`
        ).toBe(false);
        const propKeys = Object.keys(obj.properties as Record<string, unknown>);
        const req = Array.isArray(obj.required) ? obj.required : [];
        for (const key of propKeys) {
          expect(
            req.includes(key),
            `Properti '${key}' wajib masuk required di ${pathLabel}`
          ).toBe(true);
          assertStrictOpenAiSchemaValid(
            (obj.properties as Record<string, unknown>)[key],
            `${pathLabel}.${key}`
          );
        }
      }

      if (obj.items) {
        assertStrictOpenAiSchemaValid(obj.items, `${pathLabel}[]`);
      }
    }

    it("memastikan seluruh 3 generator OpenAI (KIA Extraction, Education, Profile Insight) patuh penuh pada strict: true", () => {
      const formats = [
        { name: "KIA Extraction", fmt: OPENAI_KIA_RESPONSE_FORMAT },
        { name: "Education", fmt: OPENAI_EDUCATION_RESPONSE_FORMAT },
        { name: "Profile Insight", fmt: OPENAI_PROFILE_INSIGHT_RESPONSE_FORMAT },
      ];

      for (const { name, fmt } of formats) {
        expect(fmt.type, `${name} harus json_schema`).toBe("json_schema");
        expect(fmt.json_schema.strict, `${name} harus strict: true`).toBe(true);
        assertStrictOpenAiSchemaValid(fmt.json_schema.schema, name);
      }
    });

    it("membangkitkan Insight Profil via OpenAI yang valid, mengunci jadwal Kritis, dan fallback aman saat error", async () => {
      const profileCtx: ProfileInsightContext = {
        usiaBulan: 19,
        jenisKelamin: "F",
        statusKeseluruhan: "Berisiko",
        trenBb: "Kunjungan Pertama",
        statusLila: "Gizi baik (>= 12,5 cm)",
        asiEksklusif: true,
        imunisasi: "MR",
        bbKg: 8.4,
        pbTbCm: 74.5,
        lkCm: 44.5,
        lilaCm: 13.5,
        aturanTerpicu: [
          {
            kode: "R4",
            tingkat: "Berisiko",
            alasan_awam: "PB/U -2.45 SD (Pendek (stunted))",
          },
        ],
        statusPerIndikator: {
          "BB/U": makeZ("BB/U", -1.82, "Berat badan normal"),
          "PB/U": makeZ("PB/U", -2.45, "Pendek (stunted)"),
          "BB/PB": makeZ("BB/PB", -1.02, "Gizi baik (normal)"),
          "LK/U": makeZ("LK/U", -1.28, "Normal"),
        },
        totalVisits: 1,
      };

      const prompt = buildProfileInsightUserPrompt(profileCtx);
      expect(prompt).toContain("Usia saat ukur: 19 bulan");
      expect(prompt).toContain("PB/U: -2.45 SD");
      expect(prompt).not.toContain("NIK");

      // 1. Tanpa API key -> fallback deterministik lengkap
      const staticOut = await generateProfileInsight(profileCtx, { apiKey: "" });
      expect(staticOut.insight.is_ai_generated).toBe(false);
      expect(staticOut.insight.key_highlights.length).toBeGreaterThanOrEqual(2);
      expect(staticOut.insight.monitoring_focus.length).toBeGreaterThan(20);

      // 2. Output OpenAI valid & aman -> is_ai_generated = true + catat log biaya
      const loggedRows: Array<Record<string, unknown>> = [];
      const mockValidFetch = (async () =>
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    headline:
                      "Berat badan dan proporsi gizi anak saat ini normal, namun panjang badan berada pada kategori pendek sehingga perlu dukungan gizi kejar tumbuh.",
                    priority_action:
                      "Jadwalkan konseling gizi bersama Bidan Desa dan pantau kenaikan berat serta panjang badan dalam 2 minggu.",
                    next_follow_up_label: "2 Minggu Lagi",
                    key_highlights: [
                      "BB/U (-1.82 SD), BB/PB (-1.02 SD), LK/U (-1.28 SD), dan LiLA (13.5 cm) berada dalam kategori normal.",
                      "PB/U (-2.45 SD) terdeteksi pendek (stunted) dan memicu aturan R4 sehingga membutuhkan fokus protein hewani harian.",
                    ],
                    monitoring_focus:
                      "Pastikan berat badan naik sesuai target KBM pada kunjungan berikutnya dan evaluasi pertumbuhan panjang badan secara berkala.",
                  }),
                },
              },
            ],
            usage: { prompt_tokens: 400, completion_tokens: 180 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )) as unknown as typeof fetch;

      const aiOut = await generateProfileInsight(profileCtx, {
        apiKey: "test-key",
        fetcher: mockValidFetch,
        measurementId: "m-19",
        supabaseClient: {
          from: () => ({
            insert: async (row) => {
              loggedRows.push(row);
              return { error: null };
            },
          }),
        },
      });
      expect(aiOut.insight.is_ai_generated).toBe(true);
      expect(aiOut.insight.key_highlights).toHaveLength(2);
      expect(aiOut.estimatedCostUsd).toBeGreaterThan(0);
      expect(loggedRows).toHaveLength(1);

      // 3. Status Kritis mengunci jadwal kontrol menjadi "Segera (Hari Ini)"
      const criticalCtx: ProfileInsightContext = {
        ...profileCtx,
        statusKeseluruhan: "Kritis",
        aturanTerpicu: [{ kode: "R5", tingkat: "Kritis", alasan_awam: "Z < -3 SD" }],
      };
      const criticalOut = await generateProfileInsight(criticalCtx, {
        apiKey: "test-key",
        fetcher: mockValidFetch,
      });
      expect(criticalOut.insight.is_ai_generated).toBe(true);
      expect(criticalOut.insight.next_follow_up_label).toBe("Segera (Hari Ini)");
      expect(criticalOut.insight.priority_action).toContain("Puskesmas");

      // 4. Safety check menolak resep obat
      const unsafeCheck = validateProfileInsightSafety(
        {
          headline: "Anak perlu segera diberi antibiotik dosis 250 mg/kg setiap hari.",
          priority_action: "Berikan resep obat keras sesuai perkiraan sendiri di rumah.",
          next_follow_up_label: "2 Minggu Lagi",
          key_highlights: [
            "Indikator berat badan masih dalam rentang normal untuk usianya.",
            "Panjang badan perlu dipantau ulang bulan depan di Posyandu.",
          ],
          monitoring_focus: "Pantau pertumbuhan anak pada kunjungan berikutnya di Posyandu.",
        },
        profileCtx
      );
      expect(unsafeCheck.safe).toBe(false);

      // 5. Fallback penyimpanan _ai_insight di status_per_indikator terbaca bersih dan tidak merusak daftar indikator
      const detInsight = buildDeterministicProfileInsight(profileCtx);
      const embeddedProfile = makeProfile({
        status_per_indikator: {
          ...makeProfile().status_per_indikator,
          // @ts-expect-error simulasi metadata fallback sebelum migrasi 006
          _ai_insight: detInsight,
        },
      });
      expect(extractProfileAiInsight(embeddedProfile)?.headline).toBe(detInsight.headline);
      const cleanIndicators = getProfileIndicators(embeddedProfile);
      expect(cleanIndicators.every((z) => z.indikator !== ("_ai_insight" as unknown))).toBe(true);
    });
  });

  describe("5. Keamanan Endpoint Edukasi & Update Profil + Bebas Karakter Em Dash", () => {
    it("endpoint edukasi dan update profil memblokir peran orang_tua (403) dan moderasi khusus Bidan mencatat audit_logs", () => {
      const genRoute = fs.readFileSync(
        path.join(ROOT, "app/api/education/generate/route.ts"),
        "utf-8"
      );
      const reviewRoute = fs.readFileSync(
        path.join(ROOT, "app/api/education/[id]/route.ts"),
        "utf-8"
      );
      const updateProfileRoute = fs.readFileSync(
        path.join(ROOT, "app/api/health-profiles/update/route.ts"),
        "utf-8"
      );

      expect(genRoute).toContain('peran === "orang_tua"');
      expect(genRoute).toContain("403");

      expect(updateProfileRoute).toContain('peran === "orang_tua"');
      expect(updateProfileRoute).toContain("403");

      expect(reviewRoute).toContain('peran !== "bidan"');
      expect(reviewRoute).toContain("403");
      expect(reviewRoute).toContain('from("audit_logs")');
    });

    it("seluruh berkas baru dan yang dimodifikasi bebas dari karakter em dash", () => {
      const filesToCheck = [
        "lib/ai/extraction-schema.ts",
        "lib/ai/education-fallback.ts",
        "lib/ai/generate-education.ts",
        "lib/ai/generate-profile-insight.ts",
        "lib/clinical/profile-insights.ts",
        "lib/clinical/recompute-profile.ts",
        "app/api/health-profiles/update/route.ts",
        "app/api/education/generate/route.ts",
        "app/api/education/[id]/route.ts",
        "app/api/measurements/route.ts",
        "app/api/measurements/manual/route.ts",
        "app/api/extractions/[jobId]/confirm/route.ts",
        "components/health/HealthProfileCard.tsx",
        "app/balita/page.tsx",
        "app/balita/[id]/page.tsx",
        "app/balita/[id]/hasil/page.tsx",
        "app/hasil/[token]/page.tsx",
        "supabase/migrations/006_health_profile_ai_insight.sql",
      ];

      for (const rel of filesToCheck) {
        const content = fs.readFileSync(path.join(ROOT, rel), "utf-8");
        expect(
          content.includes("\u2014"),
          `Ditemukan karakter em dash pada berkas: ${rel}`
        ).toBe(false);
      }
    });
  });
});
