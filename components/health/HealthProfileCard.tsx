"use client";

import React, { useMemo } from "react";
import { Button, Card } from "@/components/ui";
import { CRITICAL_FIXED_TEMPLATE } from "@/lib/rules";
import {
  buildProfileExecutiveSummary,
  buildProfileTimeline,
  computeGrowthDelta,
  extractProfileAiInsight,
  getIndicatorSeverity,
  getProfileIndicators,
  getZScoreMeterPercent,
  type IndicatorSeverity,
} from "@/lib/clinical/profile-insights";
import type {
  HealthProfile,
  Measurement,
  OverallHealthStatus,
  Sex,
} from "@/lib/types";

export interface HealthProfileCardProps {
  profile: HealthProfile | null;
  sex?: Sex;
  measurements?: Measurement[];
  profileHistory?: HealthProfile[];
  /** Callback khusus Kader/Bidan untuk menghitung ulang profil & insight AI keseluruhan. */
  onUpdateProfile?: () => void | Promise<void>;
  isUpdatingProfile?: boolean;
}

const STATUS_STYLE: Record<
  OverallHealthStatus,
  { bg: string; border: string; badge: string; label: string; actionBg: string }
> = {
  Normal: {
    bg: "bg-emerald-50",
    border: "border-emerald-200",
    badge: "bg-emerald-600 text-white",
    label: "Normal (Hijau)",
    actionBg: "bg-white/90 border-emerald-200 text-emerald-950",
  },
  Waspada: {
    bg: "bg-amber-50",
    border: "border-amber-300",
    badge: "bg-amber-600 text-white",
    label: "Waspada (Kuning)",
    actionBg: "bg-white/90 border-amber-300 text-amber-950",
  },
  Berisiko: {
    bg: "bg-orange-50",
    border: "border-orange-300",
    badge: "bg-orange-600 text-white",
    label: "Berisiko (Oranye)",
    actionBg: "bg-white/90 border-orange-300 text-orange-950",
  },
  Kritis: {
    bg: "bg-red-50",
    border: "border-red-300",
    badge: "bg-red-600 text-white",
    label: "Kritis (Merah)",
    actionBg: "bg-white/90 border-red-300 text-red-950",
  },
};

const INDICATOR_SEVERITY_STYLE: Record<
  IndicatorSeverity,
  { card: string; text: string; pill: string; dot: string }
> = {
  normal: {
    card: "border-emerald-200 bg-emerald-50/40",
    text: "text-emerald-800",
    pill: "bg-emerald-100 text-emerald-800",
    dot: "bg-emerald-600",
  },
  warning: {
    card: "border-amber-300 bg-amber-50/50",
    text: "text-amber-800",
    pill: "bg-amber-100 text-amber-900",
    dot: "bg-amber-600",
  },
  risk: {
    card: "border-orange-300 bg-orange-50/60",
    text: "text-orange-800",
    pill: "bg-orange-100 text-orange-900",
    dot: "bg-orange-600",
  },
  critical: {
    card: "border-red-300 bg-red-50/70",
    text: "text-red-800",
    pill: "bg-red-100 text-red-900",
    dot: "bg-red-600",
  },
  unknown: {
    card: "border-[#DCEEEF] bg-[#F7FBFC]",
    text: "text-[#4A666C]",
    pill: "bg-slate-100 text-slate-700",
    dot: "bg-slate-400",
  },
};

const RULE_LEVEL_BADGE: Record<Exclude<OverallHealthStatus, "Normal">, string> = {
  Waspada: "bg-amber-100 text-amber-900 border-amber-300",
  Berisiko: "bg-orange-100 text-orange-900 border-orange-300",
  Kritis: "bg-red-100 text-red-900 border-red-300",
};

function formatSignedNumber(val: number, unit: string): string {
  const sign = val > 0 ? "+" : "";
  return `${sign}${val} ${unit}`;
}

export function HealthProfileCard({
  profile,
  sex,
  measurements = [],
  profileHistory = [],
  onUpdateProfile,
  isUpdatingProfile = false,
}: HealthProfileCardProps) {
  const growthDelta = useMemo(() => {
    if (!sex || measurements.length === 0) return null;
    return computeGrowthDelta(sex, measurements, profile?.measurement_id);
  }, [sex, measurements, profile?.measurement_id]);

  const timeline = useMemo(() => {
    if (profileHistory.length < 2 || measurements.length < 2) return [];
    return buildProfileTimeline(profileHistory, measurements);
  }, [profileHistory, measurements]);

  if (!profile) {
    return (
      <Card variant="white" padding="md" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[#0F292E]">
            Profil Kesehatan Balita
          </h2>
          {onUpdateProfile && measurements.length > 0 && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={onUpdateProfile}
              disabled={isUpdatingProfile}
            >
              {isUpdatingProfile ? "Memproses Profil..." : "Update Profil Kesehatan"}
            </Button>
          )}
        </div>
        <p className="text-xs text-[#4A666C]">
          {measurements.length > 0
            ? "Data pengukuran sudah tersedia, namun profil kesehatan keseluruhan belum disinkronkan. Klik Update Profil Kesehatan untuk menghitung status gizi dan insight."
            : "Belum ada profil kesehatan. Catat minimal satu pengukuran untuk melihat status gizi dan deteksi dini risiko stunting."}
        </p>
      </Card>
    );
  }

  const style = STATUS_STYLE[profile.status_keseluruhan] ?? STATUS_STYLE.Normal;
  const fallbackSummary = buildProfileExecutiveSummary(profile, growthDelta);
  const aiInsight = extractProfileAiInsight(profile);

  const headline = aiInsight?.headline ?? fallbackSummary.headline;
  const priorityAction = aiInsight?.priority_action ?? fallbackSummary.priorityAction;
  const nextFollowUpLabel =
    aiInsight?.next_follow_up_label ?? fallbackSummary.nextFollowUpLabel;

  const indicators = getProfileIndicators(profile);
  const latestM = growthDelta?.latestMeasurement ?? null;

  return (
    <Card variant="white" padding="md" className="space-y-4">
      {/* 1. Ringkasan Eksekutif & Tindakan Prioritas */}
      <div className={`rounded-2xl border p-4 space-y-3 ${style.bg} ${style.border}`}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wide text-[#4A666C]">
                Profil Kesehatan Keseluruhan
              </span>
              {aiInsight && (
                <span className="rounded-full bg-white/90 border border-[#C5E4E8] px-2 py-0.5 text-[10px] font-semibold text-[#00857C]">
                  {aiInsight.is_ai_generated ? "Insight AI" : "Analisis Standar"}
                </span>
              )}
            </div>
            {latestM && (
              <p className="text-[11px] text-[#4A666C] tabular-nums">
                Kunjungan terakhir: <strong>{latestM.tgl_ukur}</strong> (Usia {latestM.usia_bulan} bln)
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-3 py-1 text-xs font-bold ${style.badge}`}>
              {style.label}
            </span>
            {onUpdateProfile && (
              <button
                type="button"
                onClick={onUpdateProfile}
                disabled={isUpdatingProfile}
                className="inline-flex min-h-[40px] items-center justify-center rounded-full border border-[#00B9AD] bg-white px-3.5 text-xs font-semibold text-[#00857C] shadow-sm transition-colors hover:bg-[#EDF8FA] disabled:opacity-60 whitespace-nowrap"
              >
                {isUpdatingProfile ? "Memperbarui Profil..." : "Update Profil Kesehatan"}
              </button>
            )}
          </div>
        </div>

        <p className="text-xs sm:text-sm font-medium text-[#0F292E] leading-relaxed">
          {headline}
        </p>

        <div className={`rounded-xl border p-3 text-xs space-y-1 ${style.actionBg}`}>
          <div className="flex flex-wrap items-center justify-between gap-1">
            <span className="font-bold uppercase tracking-wide text-[11px]">
              Tindakan Prioritas
            </span>
            <span className="rounded-full bg-white/80 border border-current/20 px-2 py-0.5 text-[10px] font-bold">
              Kontrol: {nextFollowUpLabel}
            </span>
          </div>
          <p className="leading-relaxed">{priorityAction}</p>
        </div>

        {/* Sorotan & Fokus Pemantauan dari Insight AI / Analisis Profil */}
        {aiInsight &&
          (aiInsight.key_highlights.length > 0 || aiInsight.monitoring_focus) && (
            <div className="rounded-xl border border-black/5 bg-white/85 p-3 space-y-2 text-xs text-[#0F292E]">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="text-[11px] font-bold uppercase tracking-wide text-[#00857C]">
                  Insight &amp; Sorotan Pertumbuhan
                </span>
                <span className="text-[10px] text-[#4A666C] tabular-nums">
                  {aiInsight.is_ai_generated
                    ? `Model: ${aiInsight.model_used ?? "AI"}`
                    : "Berbasis Standar KIA"}
                </span>
              </div>

              {aiInsight.key_highlights.length > 0 && (
                <ul className="space-y-1">
                  {aiInsight.key_highlights.map((point, idx) => (
                    <li key={idx} className="flex items-start gap-2 leading-relaxed">
                      <span
                        className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#00B9AD]"
                        aria-hidden="true"
                      />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              )}

              {aiInsight.monitoring_focus && (
                <p className="rounded-lg bg-[#F7FBFC] border border-[#DCEEEF] px-2.5 py-2 text-[11px] text-[#4A666C] leading-relaxed">
                  <strong className="text-[#0F292E]">Fokus Kunjungan Berikutnya: </strong>
                  {aiInsight.monitoring_focus}
                </p>
              )}
            </div>
          )}

        <div className="flex flex-wrap gap-2 text-xs text-[#0F292E]">
          <span className="rounded-lg bg-white/85 border border-black/5 px-2.5 py-1">
            Tren BB: <strong>{profile.tren_bb ?? "-"}</strong>
          </span>
          {profile.status_lila && (
            <span className="rounded-lg bg-white/85 border border-black/5 px-2.5 py-1">
              Skrining LiLA: <strong>{profile.status_lila}</strong>
            </span>
          )}
          {latestM && latestM.asi_eksklusif !== null && (
            <span className="rounded-lg bg-white/85 border border-black/5 px-2.5 py-1">
              ASI Eksklusif: <strong>{latestM.asi_eksklusif ? "Ya" : "Tidak"}</strong>
            </span>
          )}
          {latestM && latestM.imunisasi && (
            <span className="rounded-lg bg-white/85 border border-black/5 px-2.5 py-1">
              Imunisasi: <strong>{latestM.imunisasi}</strong>
            </span>
          )}
        </div>
      </div>

      {/* 2. Peringatan Kritis Wajib (R5) */}
      {profile.status_keseluruhan === "Kritis" && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 bg-red-600 p-3 text-xs font-semibold text-white"
        >
          {CRITICAL_FIXED_TEMPLATE}
        </div>
      )}

      {/* 3. Ringkasan Delta Pertumbuhan & Target KBM */}
      {growthDelta && latestM && (
        <div className="space-y-2">
          <h3 className="text-xs font-bold text-[#0F292E]">
            Ringkasan Antropometri &amp; Perbandingan Kunjungan
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="rounded-xl border border-[#DCEEEF] bg-[#F7FBFC] p-2.5 space-y-0.5">
              <span className="text-[11px] text-[#4A666C] block">Berat Badan</span>
              <span className="text-sm font-bold text-[#0F292E] tabular-nums">
                {latestM.bb_kg} kg
              </span>
              {growthDelta.weightDiffGram !== null && (
                <span
                  className={`block text-[11px] font-semibold tabular-nums ${
                    growthDelta.weightGainStatus === "N"
                      ? "text-emerald-700"
                      : "text-amber-700"
                  }`}
                >
                  {formatSignedNumber(growthDelta.weightDiffGram, "g")} (
                  {growthDelta.weightGainStatus})
                </span>
              )}
            </div>

            <div className="rounded-xl border border-[#DCEEEF] bg-[#F7FBFC] p-2.5 space-y-0.5">
              <span className="text-[11px] text-[#4A666C] block">Target KBM</span>
              <span className="text-sm font-bold text-[#0F292E] tabular-nums">
                {growthDelta.requiredKbmGram !== null
                  ? `+${growthDelta.requiredKbmGram} g`
                  : "Kunjungan 1"}
              </span>
              <span className="block text-[11px] text-[#4A666C]">
                {growthDelta.previousMeasurement
                  ? `vs ${growthDelta.previousMeasurement.tgl_ukur}`
                  : "Baseline awal"}
              </span>
            </div>

            <div className="rounded-xl border border-[#DCEEEF] bg-[#F7FBFC] p-2.5 space-y-0.5">
              <span className="text-[11px] text-[#4A666C] block">Panjang / Tinggi</span>
              <span className="text-sm font-bold text-[#0F292E] tabular-nums">
                {latestM.pb_tb_cm !== null ? `${latestM.pb_tb_cm} cm` : "-"}
              </span>
              {growthDelta.heightDiffCm !== null && (
                <span className="block text-[11px] font-semibold text-[#00857C] tabular-nums">
                  {formatSignedNumber(growthDelta.heightDiffCm, "cm")}
                </span>
              )}
            </div>

            <div className="rounded-xl border border-[#DCEEEF] bg-[#F7FBFC] p-2.5 space-y-0.5">
              <span className="text-[11px] text-[#4A666C] block">LK / LiLA</span>
              <span className="text-sm font-bold text-[#0F292E] tabular-nums">
                {latestM.lk_cm !== null ? `${latestM.lk_cm}` : "-"} /{" "}
                {latestM.lila_cm !== null ? `${latestM.lila_cm}` : "-"} cm
              </span>
              <span className="block text-[11px] text-[#4A666C]">
                {latestM.cara_ukur ? `Ukur: ${latestM.cara_ukur}` : "Standar usia"}
              </span>
            </div>
          </div>

          {growthDelta.singleNotRisingNote && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900">
              {growthDelta.singleNotRisingNote}
            </div>
          )}
        </div>
      )}

      {/* 4. Daftar Aturan Klinis Terpicu (R1-R8) */}
      {profile.aturan_terpicu && profile.aturan_terpicu.length > 0 && (
        <div className="space-y-1.5">
          <h3 className="text-xs font-bold text-[#0F292E]">
            Alasan &amp; Peringatan Terpicu ({profile.aturan_terpicu.length})
          </h3>
          <ul className="space-y-1.5">
            {profile.aturan_terpicu.map((rule) => (
              <li
                key={rule.kode}
                className="rounded-xl border border-[#DCEEEF] bg-[#F7FBFC] p-2.5 text-xs text-[#0F292E] space-y-1"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                      RULE_LEVEL_BADGE[rule.tingkat]
                    }`}
                  >
                    {rule.kode} - {rule.tingkat}
                  </span>
                </div>
                <p className="leading-relaxed">{rule.alasan_awam}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* 5. Status Per Indikator Z-Score dengan Warna Semantik & Skala Visual */}
      {indicators.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-bold text-[#0F292E]">
            Status Per Indikator (Pengukuran Terbaru)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {indicators.map((z) => {
              const severity = getIndicatorSeverity(z);
              const sStyle = INDICATOR_SEVERITY_STYLE[severity];
              const meterPct = getZScoreMeterPercent(z.nilai_z);

              return (
                <div
                  key={z.indikator}
                  className={`rounded-xl border p-3 text-xs space-y-1.5 ${sStyle.card}`}
                >
                  <div className="flex items-center justify-between gap-2 font-bold text-[#0F292E]">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${sStyle.dot}`}
                        aria-hidden="true"
                      />
                      <span>{z.indikator}</span>
                    </div>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${sStyle.pill}`}>
                      {z.nilai_z !== null ? `${z.nilai_z.toFixed(2)} SD` : "-"}
                    </span>
                  </div>

                  <p className={`text-[11px] font-semibold ${sStyle.text}`}>
                    {z.klasifikasi}
                  </p>

                  {meterPct !== null && (
                    <div className="space-y-0.5 pt-0.5">
                      <div className="relative h-1.5 w-full rounded-full bg-gradient-to-r from-red-400 via-emerald-400 to-orange-400 opacity-85">
                        <span
                          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-3 w-3 rounded-full border-2 border-white bg-[#0F292E] shadow-sm"
                          style={{ left: `${meterPct}%` }}
                          aria-hidden="true"
                        />
                      </div>
                      <div className="flex justify-between text-[9px] text-[#4A666C] tabular-nums">
                        <span>-3 SD</span>
                        <span>0 SD</span>
                        <span>+3 SD</span>
                      </div>
                    </div>
                  )}

                  {(z.koreksi_cara_ukur_cm !== 0 || z.flag_biologis_tidak_mungkin) && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {z.koreksi_cara_ukur_cm !== 0 && (
                        <span className="rounded-md bg-white/90 border border-[#C5E4E8] px-1.5 py-0.5 text-[10px] font-medium text-[#0F292E]">
                          Koreksi cara ukur: {z.koreksi_cara_ukur_cm > 0 ? "+" : ""}
                          {z.koreksi_cara_ukur_cm} cm
                        </span>
                      )}
                      {z.flag_biologis_tidak_mungkin && (
                        <span className="rounded-md bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          Anomali Biologis - Perlu Ukur Ulang
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 6. Linimasa Evolusi Profil Antar Kunjungan */}
      {timeline.length >= 2 && (
        <div className="space-y-1.5 pt-1 border-t border-[#EDF8FA]">
          <h3 className="text-xs font-bold text-[#0F292E]">
            Evolusi Status Kesehatan ({timeline.length} Kunjungan)
          </h3>
          <ol className="space-y-1.5">
            {timeline.slice(0, 6).map((item) => {
              const tStyle =
                STATUS_STYLE[item.statusKeseluruhan] ?? STATUS_STYLE.Normal;
              return (
                <li
                  key={item.measurementId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCEEEF] bg-[#F7FBFC] px-3 py-2 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2 tabular-nums text-[#0F292E]">
                    <span className="font-bold">{item.tglUkur}</span>
                    <span className="text-[#4A666C]">Usia {item.usiaBulan} bln</span>
                    <span className="text-[#4A666C]">BB {item.bbKg} kg</span>
                    {item.trenBb && (
                      <span className="rounded-md bg-white border border-[#DCEEEF] px-1.5 py-0.5 text-[10px] font-semibold text-[#4A666C]">
                        {item.trenBb}
                      </span>
                    )}
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${tStyle.badge}`}
                  >
                    {item.statusKeseluruhan}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </Card>
  );
}
