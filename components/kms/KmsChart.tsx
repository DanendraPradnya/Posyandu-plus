"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
  type ChartOptions,
} from "chart.js";
import { Line } from "react-chartjs-2";
import { Card } from "@/components/ui";
import {
  buildKmsTabModel,
  computeNtByMeasurementId,
  type ChartXYPoint,
  type KmsAgeRange,
  type KmsChartTab,
  type ThresholdGuideItem,
} from "@/lib/kms/chart-data";
import type { Measurement, Sex } from "@/lib/types";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

export type { KmsChartTab };

export interface KmsChartProps {
  sex: Sex;
  currentAgeMonths: number;
  measurements: Measurement[];
}

const TAB_ITEMS: readonly { id: KmsChartTab; label: string; shortLabel: string }[] = [
  { id: "bbu", label: "KMS BB/U", shortLabel: "KMS BB/U" },
  { id: "pbtbu", label: "PB/TB per Usia", shortLabel: "PB/TB / Usia" },
  { id: "bbpbtb", label: "BB per PB/TB", shortLabel: "BB / PB-TB" },
];

const TONE_BADGE_CLASS: Record<ThresholdGuideItem["tone"], string> = {
  kritis: "border-red-200 bg-[#FEE2E2] text-[#B91C1C]",
  berisiko: "border-orange-200 bg-[#FFEDD5] text-[#C2410C]",
  waspada: "border-amber-200 bg-[#FEF3C7] text-[#B45309]",
  normal: "border-emerald-200 bg-[#DCFCE7] text-[#15803D]",
};

function formatDecimalId(val: number, digits = 2): string {
  return val.toFixed(digits).replace(/\.?0+$/, "").replace(".", ",");
}

export function KmsChart({
  sex,
  currentAgeMonths,
  measurements,
}: KmsChartProps) {
  const [activeTab, setActiveTab] = useState<KmsChartTab>("bbu");
  const [kmsRange, setKmsRange] = useState<KmsAgeRange>(
    currentAgeMonths <= 24 ? "0-2" : "2-5"
  );
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const tabRefs = useRef<Record<KmsChartTab, HTMLButtonElement | null>>({
    bbu: null,
    pbtbu: null,
    bbpbtb: null,
  });

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPrefersReducedMotion(mq.matches);
    const onChange = (event: MediaQueryListEvent) => {
      setPrefersReducedMotion(event.matches);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const sortedMeasurements = useMemo(
    () =>
      [...measurements].sort((a, b) => a.tgl_ukur.localeCompare(b.tgl_ukur)),
    [measurements]
  );

  const ntByMeasurementId = useMemo(
    () => computeNtByMeasurementId(sortedMeasurements, sex),
    [sortedMeasurements, sex]
  );

  const model = useMemo(
    () =>
      buildKmsTabModel({
        tab: activeTab,
        sex,
        kmsRange,
        sortedMeasurements,
        ntByMeasurementId,
      }),
    [activeTab, sex, kmsRange, sortedMeasurements, ntByMeasurementId]
  );

  const primaryColor = sex === "M" ? "#0284C7" : "#DB2777";
  const latestPointIndex = model.childPoints.length - 1;

  const chartData = useMemo(() => {
    const curveMeaningByLabel = new Map<string, string>();
    for (const curve of model.sdCurves) {
      curveMeaningByLabel.set(curve.label, curve.meaning);
    }

    return {
      datasets: [
        {
          label: model.childDatasetLabel,
          data: model.childPoints,
          borderColor: primaryColor,
          backgroundColor: primaryColor,
          borderWidth: 3,
          pointBackgroundColor: primaryColor,
          pointBorderColor: "#FFFFFF",
          pointBorderWidth: 2,
          pointRadius: (ctx: { dataIndex: number }) =>
            ctx.dataIndex === latestPointIndex ? 7 : 5,
          pointHoverRadius: 8,
          pointHitRadius: 12,
          tension: 0.15,
          order: 0,
        },
        ...model.sdCurves.map((curve, idx) => ({
          label: curve.label,
          data: curve.data,
          borderColor: curve.color,
          backgroundColor: curve.color,
          borderWidth: curve.borderWidth,
          borderDash: curve.dash,
          pointRadius: 0,
          pointHoverRadius: 4,
          pointHitRadius: 4,
          tension: 0.25,
          order: idx + 1,
          // Simpan metadata keterangan untuk callback tooltip
          parsing: undefined,
        })),
      ],
      curveMeaningByLabel,
    };
  }, [model, primaryColor, latestPointIndex]);

  const isUnder2 = kmsRange === "0-2";

  const options: ChartOptions<"line"> = useMemo(() => {
    const meaningMap = chartData.curveMeaningByLabel;
    const isBbpbtb = activeTab === "bbpbtb";
    const xMin = isBbpbtb ? (isUnder2 ? 45 : 65) : isUnder2 ? 0 : 24;
    const xMax = isBbpbtb ? (isUnder2 ? 110 : 120) : isUnder2 ? 24 : 60;

    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: prefersReducedMotion ? false : { duration: 180 },
      interaction: {
        mode: "nearest",
        intersect: true,
      },
      plugins: {
        legend: {
          display: false,
        },
        tooltip: {
          backgroundColor: "#111827",
          titleColor: "#FFFFFF",
          bodyColor: "#F8FAFC",
          cornerRadius: 12,
          padding: 10,
          callbacks: {
            title: (items) => {
              const first = items[0];
              if (!first) return "";
              const raw = first.raw as ChartXYPoint | undefined;
              if (raw?.tgl) {
                if (isBbpbtb) {
                  return `${isUnder2 ? "PB" : "TB"} ${formatDecimalId(raw.x, 1)} cm (Usia ${raw.usiaBulan ?? "-"} bln)`;
                }
                return `Usia ${raw.x} bulan (${raw.tgl})`;
              }
              return isBbpbtb
                ? `PB/TB Referensi: ${formatDecimalId(first.parsed.x ?? 0, 1)} cm`
                : `Usia Referensi: ${first.parsed.x} bulan`;
            },
            label: (ctx) => {
              const raw = ctx.raw as ChartXYPoint | undefined;
              const val = ctx.parsed.y ?? 0;
              const unit = activeTab === "pbtbu" ? "cm" : "kg";
              if (raw?.tgl) {
                const zText =
                  raw.zScore !== null && raw.zScore !== undefined
                    ? ` | Z-Score: ${formatDecimalId(raw.zScore, 2)} SD`
                    : "";
                return `${ctx.dataset.label}: ${formatDecimalId(val, 2)} ${unit}${zText}`;
              }
              return `${ctx.dataset.label}: ${formatDecimalId(val, 2)} ${unit}`;
            },
            afterLabel: (ctx) => {
              const raw = ctx.raw as ChartXYPoint | undefined;
              if (raw?.tgl) {
                const lines: string[] = [];
                if (raw.klasifikasi) {
                  lines.push(`Klasifikasi: ${raw.klasifikasi}`);
                }
                if (activeTab === "bbu") {
                  lines.push(`Tgl: ${raw.tgl} | Status KMS: ${raw.nt ?? "-"}`);
                } else {
                  lines.push(`Tgl Ukur: ${raw.tgl}`);
                }
                return lines;
              }
              const meaning = meaningMap.get(ctx.dataset.label ?? "");
              return meaning ? meaning : undefined;
            },
          },
        },
      },
      scales: {
        x: {
          type: "linear",
          ...(isBbpbtb
            ? { suggestedMin: xMin, suggestedMax: xMax }
            : { min: xMin, max: xMax }),
          ticks: {
            color: "#475569",
            font: { size: 11 },
            stepSize: isBbpbtb ? 10 : isUnder2 ? 3 : 6,
          },
          grid: {
            color: "#E2E8F0",
          },
          title: {
            display: true,
            text: model.xAxisLabel,
            color: "#0F292E",
            font: { size: 11, weight: "bold" },
          },
        },
        y: {
          ticks: {
            color: "#475569",
            font: { size: 11 },
          },
          grid: {
            color: "#E2E8F0",
          },
          title: {
            display: true,
            text: model.yAxisLabel,
            color: "#0F292E",
            font: { size: 11, weight: "bold" },
          },
        },
      },
    };
  }, [
    activeTab,
    isUnder2,
    model.xAxisLabel,
    model.yAxisLabel,
    chartData.curveMeaningByLabel,
    prefersReducedMotion,
  ]);

  const handleTabKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    currentIndex: number
  ) => {
    let nextIndex = currentIndex;
    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % TAB_ITEMS.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + TAB_ITEMS.length) % TAB_ITEMS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = TAB_ITEMS.length - 1;
    } else {
      return;
    }
    event.preventDefault();
    const nextTab = TAB_ITEMS[nextIndex]!.id;
    setActiveTab(nextTab);
    tabRefs.current[nextTab]?.focus();
  };

  return (
    <Card variant="white" padding="md" className="space-y-3 min-w-0 max-w-full">
      {/* Header Judul Klinis & Pengalih Rentang Usia */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5 min-w-0">
        <div className="min-w-0 space-y-0.5">
          <h2 className="text-sm font-bold text-[#0F292E] leading-snug">
            {model.title}
          </h2>
          <p className="text-[11px] text-[#4A666C] leading-snug">
            {model.subtitle}
          </p>
        </div>

        <div
          role="group"
          aria-label="Pilih rentang usia grafik KMS"
          className="inline-flex self-start shrink-0 rounded-xl border border-[#C5E4E8] p-0.5 bg-[#F7FBFC]"
        >
          <button
            type="button"
            aria-pressed={kmsRange === "0-2"}
            onClick={() => setKmsRange("0-2")}
            className={`min-h-[48px] px-3 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0D536B] focus-visible:outline-offset-2 ${
              kmsRange === "0-2"
                ? "bg-[#0D536B] text-white shadow-sm"
                : "text-[#475569] hover:text-[#0F292E]"
            }`}
          >
            0-24 Bln
          </button>
          <button
            type="button"
            aria-pressed={kmsRange === "2-5"}
            onClick={() => setKmsRange("2-5")}
            className={`min-h-[48px] px-3 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0D536B] focus-visible:outline-offset-2 ${
              kmsRange === "2-5"
                ? "bg-[#0D536B] text-white shadow-sm"
                : "text-[#475569] hover:text-[#0F292E]"
            }`}
          >
            24-60 Bln
          </button>
        </div>
      </div>

      {/* Tab Indikator */}
      <div
        role="tablist"
        aria-label="Pilih grafik indikator KMS"
        className="grid grid-cols-3 gap-1 rounded-xl bg-[#EDF8FA] p-1 min-w-0"
      >
        {TAB_ITEMS.map((item, idx) => {
          const isSelected = activeTab === item.id;
          return (
            <button
              key={item.id}
              ref={(el) => {
                tabRefs.current[item.id] = el;
              }}
              id={`kms-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => setActiveTab(item.id)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className={`min-h-[48px] min-w-0 rounded-lg px-1.5 sm:px-2.5 text-[11px] sm:text-xs font-bold border-b-[3px] transition-colors motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0D536B] focus-visible:outline-offset-1 ${
                isSelected
                  ? "bg-white text-[#0D536B] border-[#0D536B] shadow-sm"
                  : "text-[#475569] border-transparent hover:text-[#0F292E]"
              }`}
            >
              <span className="sm:hidden">{item.shortLabel}</span>
              <span className="hidden sm:inline">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Panel Grafik + Legenda + Keterangan Ambang Batas */}
      <figure
        role="tabpanel"
        aria-labelledby={`kms-tab-${activeTab}`}
        className="space-y-3 min-w-0"
      >
        <div className="h-[290px] sm:h-[330px] w-full rounded-xl border border-[#DCEEEF] bg-white p-2 sm:p-3">
          <Line
            data={{ datasets: chartData.datasets }}
            options={options}
            aria-label={model.title}
          />
        </div>

        {/* Status kosong / di luar rentang aktif */}
        {measurements.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#C5E4E8] bg-[#F7FBFC] px-3 py-2 text-xs text-[#4A666C]">
            Belum ada catatan pengukuran anak. Kurva referensi Permenkes No. 2 Tahun 2020 (-3 SD s.d. +3 SD) tetap ditampilkan sebagai acuan.
          </p>
        ) : model.emptyRangeNotice ? (
          <p className="rounded-xl border border-[#C5E4E8] bg-[#F7FBFC] px-3 py-2 text-xs text-[#4A666C]">
            {model.emptyRangeNotice}
          </p>
        ) : null}

        {/* Legenda Garis SD Lengkap (Warna + Pola Garis) */}
        <div className="space-y-1.5 rounded-xl border border-[#DCEEEF] bg-[#F7FBFC] p-2.5">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#475569]">
            Legenda Kurva Standar Deviasi (-3 SD s.d. +3 SD)
          </p>
          <ul className="grid grid-cols-2 sm:grid-cols-4 gap-x-3 gap-y-1.5 text-[11px] text-[#0F292E]">
            <li className="flex items-center gap-1.5 font-semibold min-w-0">
              <span
                aria-hidden="true"
                className="inline-block h-3 w-3 shrink-0 rounded-full border-2 border-white shadow-sm"
                style={{ backgroundColor: primaryColor }}
              />
              <span className="truncate">Data Anak</span>
            </li>
            {model.sdCurves.map((curve) => (
              <li
                key={curve.z}
                className={`flex items-center gap-1.5 min-w-0 ${
                  curve.isPrimaryThreshold ? "font-semibold" : "text-[#475569]"
                }`}
              >
                <svg
                  width="22"
                  height="8"
                  viewBox="0 0 22 8"
                  aria-hidden="true"
                  className="shrink-0"
                >
                  <line
                    x1="0"
                    y1="4"
                    x2="22"
                    y2="4"
                    stroke={curve.color}
                    strokeWidth={curve.isPrimaryThreshold ? 2.5 : 1.75}
                    strokeDasharray={
                      curve.dash.length > 0 ? curve.dash.join(",") : undefined
                    }
                  />
                </svg>
                <span className="truncate">{curve.label}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Keterangan Ambang Batas Klinis (Bukan Warna Semata) */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#475569]">
            Ambang Batas {model.indicatorLabel} (Permenkes No. 2 Tahun 2020)
          </p>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {model.thresholdGuide.map((item) => (
              <li
                key={item.range}
                className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] ${TONE_BADGE_CLASS[item.tone]}`}
              >
                <span className="font-bold tabular-nums shrink-0">
                  {item.range}
                </span>
                <span className="text-right leading-tight">{item.label}</span>
              </li>
            ))}
          </ul>
        </div>

        <figcaption className="sr-only">
          Grafik {model.title} ({model.subtitle}) menampilkan 7 kurva referensi standar deviasi dari -3 SD hingga +3 SD beserta {model.childPoints.length} titik pengukuran anak.
        </figcaption>

        {model.childPoints.length > 0 && (
          <div className="sr-only">
            <table>
              <caption>Ringkasan titik grafik {model.title}</caption>
              <thead>
                <tr>
                  <th scope="col">{model.xAxisLabel}</th>
                  <th scope="col">{model.yAxisLabel}</th>
                  <th scope="col">Z-Score</th>
                  <th scope="col">Klasifikasi</th>
                </tr>
              </thead>
              <tbody>
                {model.childPoints.map((pt, idx) => (
                  <tr key={`${pt.tgl ?? idx}-${pt.x}`}>
                    <td>{pt.x}</td>
                    <td>{pt.y}</td>
                    <td>
                      {pt.zScore !== null && pt.zScore !== undefined
                        ? `${pt.zScore} SD`
                        : "-"}
                    </td>
                    <td>{pt.klasifikasi ?? "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </figure>

      {/* Ringkasan N/T jika ada riwayat pada tab BB/U */}
      {activeTab === "bbu" && sortedMeasurements.length > 0 && (
        <div className="space-y-1 pt-1">
          <p className="text-[11px] font-semibold text-[#475569]">
            Riwayat Kenaikan Berat Badan (KBM):
          </p>
          <div className="flex flex-wrap gap-1.5">
            {sortedMeasurements.map((m) => {
              const nt = ntByMeasurementId.get(m.id) ?? "-";
              return (
                <span
                  key={m.id}
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                    nt === "N"
                      ? "bg-[#DCFCE7] text-[#15803D]"
                      : nt === "T"
                        ? "bg-[#FEF3C7] text-[#B45309]"
                        : "bg-slate-100 text-slate-700"
                  }`}
                >
                  Bln {m.usia_bulan}: {formatDecimalId(m.bb_kg, 2)} kg ({nt})
                </span>
              );
            })}
          </div>
        </div>
      )}
    </Card>
  );
}
