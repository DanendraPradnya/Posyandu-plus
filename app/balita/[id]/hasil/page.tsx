"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { calculateAgeInMonths, getTodayIsoLocal } from "@/lib/zscore/age";
import { selectLatestHealthProfile } from "@/lib/clinical/profile-insights";
import {
  BrandLogo,
  Button,
  Card,
  ErrorBox,
  SkeletonCard,
  StatusBadge,
  Toast,
} from "@/components/ui";
import { HealthProfileCard } from "@/components/health/HealthProfileCard";
import { KmsChart } from "@/components/kms/KmsChart";
import { ShareLinkManager } from "@/components/share/ShareLinkManager";
import type {
  Child,
  EducationRecord,
  EducationReviewStatus,
  HealthProfile,
  Measurement,
  UserRole,
} from "@/lib/types";

const DEFAULT_DISCLAIMER =
  "Informasi ini bukan pengganti konsultasi dengan bidan atau dokter.";

export default function HalamanHasilAnakPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const childId = params.id;

  const [child, setChild] = useState<Child | null>(null);
  const [userRole, setUserRole] = useState<UserRole | null>(null);
  const [measurements, setMeasurements] = useState<Measurement[]>([]);
  const [healthProfile, setHealthProfile] = useState<HealthProfile | null>(null);
  const [healthProfiles, setHealthProfiles] = useState<HealthProfile[]>([]);
  const [education, setEducation] = useState<EducationRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // State aksi rekomendasi & moderasi Bidan
  const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);
  const [isGeneratingEdu, setIsGeneratingEdu] = useState(false);
  const [eduFeedback, setEduFeedback] = useState<{
    tone: "success" | "error" | "info";
    message: string;
  } | null>(null);

  const [showReviewForm, setShowReviewForm] = useState(false);
  const [reviewStatus, setReviewStatus] = useState<EducationReviewStatus>("aktif");
  const [reviewReason, setReviewReason] = useState("");
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  const loadResultData = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const supabase = createClient();
      const {
        data: { user },
        error: authErr,
      } = await supabase.auth.getUser();

      if (!user) {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session?.user) {
          router.replace("/login");
          return;
        }
        throw new Error(
          authErr?.message ??
            "Gagal memverifikasi sesi karena kendala jaringan. Silakan coba lagi."
        );
      }

      const { data: userRow, error: roleErr } = await supabase
        .from("users")
        .select("peran, status_aktif")
        .eq("id", user.id)
        .maybeSingle();

      if (!roleErr && userRow && userRow.status_aktif === false) {
        await supabase.auth.signOut();
        router.replace("/login?error=account_inactive");
        return;
      }

      const resolvedRole = (userRow?.peran as UserRole | undefined) ?? null;
      if (resolvedRole) {
        setUserRole(resolvedRole);
      }

      const { data: childData, error: childErr } = await supabase
        .from("children")
        .select("*")
        .eq("id", childId)
        .maybeSingle();

      if (childErr) throw new Error(childErr.message);
      if (!childData) {
        setErrorMsg("Data balita tidak ditemukan atau berada di luar hak akses akun Anda.");
        return;
      }

      setChild(childData as Child);

      const eduQuery = supabase
        .from("education")
        .select("*")
        .eq("child_id", childId)
        .order("created_at", { ascending: false })
        .limit(1);

      if (resolvedRole !== "bidan") {
        eduQuery.eq("status_review", "aktif");
      }

      const [{ data: mRows }, { data: hpRows }, { data: eduRow }] = await Promise.all([
        supabase
          .from("measurements")
          .select("*")
          .eq("child_id", childId)
          .order("tgl_ukur", { ascending: true }),
        supabase
          .from("health_profiles")
          .select("*")
          .eq("child_id", childId),
        eduQuery.maybeSingle(),
      ]);

      const loadedMeasurements = (mRows ?? []) as Measurement[];
      const loadedProfiles = (hpRows ?? []) as HealthProfile[];
      const { profile: latestHp } = selectLatestHealthProfile(
        loadedProfiles,
        loadedMeasurements
      );

      setMeasurements(loadedMeasurements);
      setHealthProfiles(loadedProfiles);
      setHealthProfile(latestHp);
      const loadedEdu = (eduRow ?? null) as EducationRecord | null;
      setEducation(loadedEdu);
      if (loadedEdu) {
        setReviewStatus(loadedEdu.status_review);
      }
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal memuat halaman hasil anak."
      );
    } finally {
      setIsLoading(false);
    }
  }, [childId, router]);

  useEffect(() => {
    void loadResultData();
  }, [loadResultData]);

  async function handleUpdateHealthProfile() {
    setIsUpdatingProfile(true);
    setEduFeedback(null);
    try {
      const res = await fetch("/api/health-profiles/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          child_id: childId,
          include_education: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error ?? "Gagal memperbarui profil kesehatan keseluruhan."
        );
      }

      if (data.healthProfile) {
        setHealthProfile(data.healthProfile as HealthProfile);
      }
      if (data.education) {
        const nextEdu = data.education as EducationRecord;
        setEducation(nextEdu);
        setReviewStatus(nextEdu.status_review);
      }

      const usedAi = Boolean(data.profileInsight?.is_ai_generated);
      setEduFeedback({
        tone: "success",
        message: usedAi
          ? "Profil kesehatan keseluruhan, Insight AI, dan rekomendasi gizi berhasil diperbarui."
          : "Profil kesehatan keseluruhan dan panduan standar KIA berhasil diperbarui.",
      });
      await loadResultData();
    } catch (err: unknown) {
      setEduFeedback({
        tone: "error",
        message:
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan saat memperbarui profil kesehatan.",
      });
    } finally {
      setIsUpdatingProfile(false);
    }
  }

  async function handleGenerateRecommendation() {
    setIsGeneratingEdu(true);
    setEduFeedback(null);
    try {
      const res = await fetch("/api/education/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          child_id: childId,
          force: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Gagal membangkitkan rekomendasi edukasi.");
      }

      if (data.healthProfile) {
        setHealthProfile(data.healthProfile as HealthProfile);
      }
      if (data.education) {
        const nextEdu = data.education as EducationRecord;
        setEducation(nextEdu);
        setReviewStatus(nextEdu.status_review);
        setEduFeedback({
          tone: "success",
          message: nextEdu.is_fallback_statis
            ? "Profil kesehatan disinkronkan dan Panduan Standar Buku KIA berhasil dibuat."
            : "Profil kesehatan disinkronkan dan Rekomendasi AI personal berhasil diperbarui.",
        });
      }
      await loadResultData();
    } catch (err: unknown) {
      setEduFeedback({
        tone: "error",
        message:
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan saat membangkitkan rekomendasi.",
      });
    } finally {
      setIsGeneratingEdu(false);
    }
  }

  async function handleSubmitEducationReview(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!education) return;
    if (reviewReason.trim().length < 3) {
      setEduFeedback({
        tone: "error",
        message: "Alasan tinjauan minimal 3 karakter wajib diisi untuk catatan audit.",
      });
      return;
    }

    setIsSubmittingReview(true);
    setEduFeedback(null);
    try {
      const res = await fetch(`/api/education/${education.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status_review: reviewStatus,
          alasan: reviewReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? "Gagal menyimpan status tinjauan Bidan.");
      }

      setEducation(data.education as EducationRecord);
      setReviewReason("");
      setShowReviewForm(false);
      setEduFeedback({
        tone: "success",
        message: `Status rekomendasi diperbarui menjadi '${reviewStatus}' dan tercatat di audit log.`,
      });
    } catch (err: unknown) {
      setEduFeedback({
        tone: "error",
        message:
          err instanceof Error
            ? err.message
            : "Gagal memperbarui status tinjauan rekomendasi.",
      });
    } finally {
      setIsSubmittingReview(false);
    }
  }

  const todayIso = getTodayIsoLocal();
  const ageMonths =
    child !== null ? Math.max(0, calculateAgeInMonths(child.tgl_lahir, todayIso)) : 0;

  const isParent = userRole === "orang_tua";
  const isBidan = userRole === "bidan";
  const isStaff = userRole === "kader" || userRole === "bidan";
  const educationTips = Array.isArray(education?.tips) ? education.tips : [];

  return (
    <div className="min-h-screen px-4 sm:px-6 py-4 sm:py-5 space-y-5 pb-12">
      <div className="flex items-center justify-between gap-2 sm:gap-3 rounded-full bg-white border border-[#D5ECEF] px-3 sm:px-4 py-1.5 shadow-[0_1px_2px_rgba(15,41,46,0.04)] min-w-0">
        <BrandLogo href="/" size="md" className="shrink-0" />
        <Link
          href={`/balita/${childId}`}
          className="inline-flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-full border border-[#C5E4E8] bg-white px-3.5 sm:px-4 text-xs font-semibold text-[#0F292E] hover:bg-[#EDF8FA] whitespace-nowrap"
        >
          <span aria-hidden="true">&larr;</span>
          <span className="sm:hidden">Profil Balita</span>
          <span className="hidden sm:inline">Kembali ke Profil Balita</span>
        </Link>
      </div>

      {isLoading ? (
        <SkeletonCard count={2} lines={4} />
      ) : errorMsg || !child ? (
        <ErrorBox
          title="Halaman Hasil Tidak Tersedia"
          message={errorMsg ?? "Data balita tidak ditemukan."}
          onRetry={loadResultData}
        />
      ) : (
        <>
          <header className="bg-synora-mesh rounded-[24px] p-5 border border-[#C5E4E8] text-[#0F292E] shadow-sm space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <StatusBadge status={child.jenis_kelamin} />
              <span className="text-xs font-semibold tabular-nums text-[#00857C]">
                Usia: {ageMonths} bulan
              </span>
            </div>
            <h1 className="text-xl font-bold text-[#0F292E]">
              Hasil Pertumbuhan &amp; Rekomendasi AI: {child.nama}
            </h1>
            <p className="text-xs text-[#4A666C]">
              {isParent
                ? "Ringkasan status gizi, grafik KMS, serta saran perawatan harian khusus untuk Ananda (akses baca)."
                : "Tampilan ini dapat diperlihatkan langsung kepada Orang Tua atau dibagikan melalui tautan aman di bawah."}
            </p>
          </header>

          {eduFeedback && (
            <Toast tone={eduFeedback.tone} message={eduFeedback.message} />
          )}

          <HealthProfileCard
            profile={healthProfile}
            sex={child.jenis_kelamin}
            measurements={measurements}
            profileHistory={healthProfiles}
            onUpdateProfile={
              isStaff && measurements.length > 0
                ? handleUpdateHealthProfile
                : undefined
            }
            isUpdatingProfile={isUpdatingProfile}
          />

          <KmsChart
            sex={child.jenis_kelamin}
            currentAgeMonths={ageMonths}
            measurements={measurements}
          />

          {/* Kartu Rekomendasi Edukasi Gizi & Perawatan (FR9) */}
          <Card variant="white" padding="md" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h2 className="text-sm font-bold text-[#0F292E]">
                  Rekomendasi Gizi &amp; Perawatan AI
                </h2>
                <p className="text-[11px] text-[#4A666C]">
                  3 langkah praktis sesuai usia dan profil pertumbuhan balita (acuan Buku KIA Kemenkes RI).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {education && (
                  <span className="rounded-full bg-[#EDF8FA] border border-[#C5E4E8] px-2.5 py-0.5 text-[11px] font-semibold text-[#00857C]">
                    {education.is_fallback_statis ? "Panduan Standar KIA" : "Hasil AI"}
                  </span>
                )}
                {isBidan && education && (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      education.status_review === "aktif"
                        ? "bg-emerald-100 text-emerald-800"
                        : education.status_review === "ditinjau"
                          ? "bg-amber-100 text-amber-900"
                          : "bg-red-100 text-red-800"
                    }`}
                  >
                    Status: {education.status_review}
                  </span>
                )}
              </div>
            </div>

            {education?.anjuran_kritis_tetap && (
              <div
                role="alert"
                className="rounded-xl border border-red-300 bg-[#FEE2E2] p-3 text-xs font-semibold text-[#B91C1C]"
              >
                {education.anjuran_kritis_tetap}
              </div>
            )}

            {educationTips.length > 0 ? (
              <ol className="space-y-2.5">
                {educationTips.map((tip, index) => (
                  <li
                    key={index}
                    className="flex items-start gap-3 rounded-xl border border-[#DCEEEF] bg-[#F7FBFC] p-3 text-xs sm:text-sm text-[#0F292E]"
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#00B9AD] text-xs font-bold text-white tabular-nums">
                      {index + 1}
                    </span>
                    <span className="leading-relaxed">{tip}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="rounded-xl border border-dashed border-[#C5E4E8] bg-[#F7FBFC] p-4 text-xs text-[#4A666C]">
                {measurements.length === 0
                  ? "Catat minimal satu pengukuran terlebih dahulu untuk membangkitkan rekomendasi gizi harian."
                  : "Rekomendasi edukasi belum tersedia untuk kunjungan terbaru. Petugas dapat menekan tombol di bawah untuk membangkitkannya sekarang."}
              </div>
            )}

            {/* Kontrol Kader & Bidan untuk Bangkitkan / Perbarui Rekomendasi */}
            {isStaff && measurements.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  type="button"
                  variant={education ? "secondary" : "primary"}
                  size="sm"
                  onClick={handleGenerateRecommendation}
                  disabled={isGeneratingEdu}
                >
                  {isGeneratingEdu
                    ? "Memproses Rekomendasi..."
                    : education
                      ? "Perbarui Rekomendasi & Sinkronkan Profil"
                      : "Bangkitkan Rekomendasi Sekarang"}
                </Button>

                {isBidan && education && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowReviewForm((prev) => !prev)}
                  >
                    {showReviewForm ? "Tutup Tinjauan Bidan" : "Tinjau / Moderasi (Bidan)"}
                  </Button>
                )}
              </div>
            )}

            {/* Panel Moderasi Bidan (Audit Wajib) */}
            {isBidan && education && showReviewForm && (
              <form
                onSubmit={handleSubmitEducationReview}
                className="rounded-xl border border-[#C5E4E8] bg-[#F7FBFC] p-3.5 space-y-3"
              >
                <p className="text-xs font-bold text-[#0F292E]">
                  Moderasi Rekomendasi oleh Bidan (Tercatat di Audit Log)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label
                      htmlFor="edu-review-status"
                      className="block text-[11px] font-semibold text-[#4A666C]"
                    >
                      Status Tampil untuk Orang Tua
                    </label>
                    <select
                      id="edu-review-status"
                      value={reviewStatus}
                      onChange={(e) =>
                        setReviewStatus(e.target.value as EducationReviewStatus)
                      }
                      className="min-h-[48px] w-full rounded-xl border border-[#C5E4E8] bg-white px-3 text-base sm:text-xs font-medium text-[#0F292E]"
                    >
                      <option value="aktif">Aktif (Tampil ke Orang Tua &amp; Publik)</option>
                      <option value="ditinjau">Ditinjau (Disembunyikan Sementara)</option>
                      <option value="dinonaktifkan">Dinonaktifkan</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="edu-review-reason"
                      className="block text-[11px] font-semibold text-[#4A666C]"
                    >
                      Alasan Audit (Wajib)
                    </label>
                    <input
                      id="edu-review-reason"
                      type="text"
                      value={reviewReason}
                      onChange={(e) => setReviewReason(e.target.value)}
                      placeholder="Mis. Sesuai hasil konseling laktasi Bidan"
                      required
                      className="min-h-[48px] w-full rounded-xl border border-[#C5E4E8] bg-white px-3 text-base sm:text-xs text-[#0F292E]"
                    />
                  </div>
                </div>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={isSubmittingReview}
                >
                  {isSubmittingReview ? "Menyimpan..." : "Simpan Tinjauan Bidan"}
                </Button>
              </form>
            )}

            <p className="rounded-xl bg-[#EDF8FA] px-3 py-2 text-[11px] font-medium text-[#4A666C]">
              {education?.disclaimer ?? DEFAULT_DISCLAIMER}
            </p>
          </Card>

          {!isParent && <ShareLinkManager childId={child.id} />}
        </>
      )}
    </div>
  );
}
