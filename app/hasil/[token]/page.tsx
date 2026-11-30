import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/server";
import { hashShareToken, maskChildName } from "@/lib/share/token";
import { calculateAgeInMonths, getTodayIsoLocal } from "@/lib/zscore/age";
import { selectLatestHealthProfile } from "@/lib/clinical/profile-insights";
import { BrandLogo, Card, StatusBadge } from "@/components/ui";
import { HealthProfileCard } from "@/components/health/HealthProfileCard";
import { KmsChart } from "@/components/kms/KmsChart";
import type { EducationRecord, HealthProfile, Measurement, Sex } from "@/lib/types";

export const metadata: Metadata = {
  title: "Hasil Pemantauan Pertumbuhan | Posyandu+",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export const dynamic = "force-dynamic";

const DEFAULT_DISCLAIMER =
  "Informasi ini bukan pengganti konsultasi dengan bidan atau dokter.";

function NeutralInvalidView() {
  return (
    <main className="min-h-screen px-4 py-10 flex items-center justify-center bg-[#F7FBFC]">
      <Card variant="white" padding="lg" className="max-w-md w-full text-center space-y-2">
        <h1 className="text-lg font-bold text-[#0F292E]">
          Tautan Tidak Tersedia
        </h1>
        <p className="text-sm text-[#4A666C]">
          Tautan hasil pemantauan ini tidak valid, telah kedaluwarsa, atau sudah dicabut oleh
          petugas Posyandu.
        </p>
      </Card>
    </main>
  );
}

/**
 * Halaman Hasil Anak Publik Read-Only via Token (FR13, Fase 3 - B10 & C9).
 * Tanpa login, diindeks noindex, dan tanpa PII (tanpa nama lengkap, NIK, atau kontak).
 */
export default async function PublicShareResultPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  if (!token || token.length < 16) {
    return <NeutralInvalidView />;
  }

  let adminClient;
  try {
    adminClient = createAdminClient();
  } catch {
    return <NeutralInvalidView />;
  }

  const tokenHash = hashShareToken(token);
  const { data: link } = await adminClient
    .from("share_links")
    .select("id, child_id, expires_at, revoked_at, access_count")
    .eq("token_hash", tokenHash)
    .maybeSingle();

  if (!link) {
    return <NeutralInvalidView />;
  }

  const isRevoked = Boolean(link.revoked_at);
  const isExpired = new Date(link.expires_at).getTime() <= Date.now();
  if (isRevoked || isExpired) {
    return <NeutralInvalidView />;
  }

  // Catat akses tautan
  await adminClient
    .from("share_links")
    .update({
      access_count: (link.access_count ?? 0) + 1,
      last_accessed_at: new Date().toISOString(),
    })
    .eq("id", link.id);

  const [
    { data: child },
    { data: measurements },
    { data: healthProfiles },
    { data: educationRow },
  ] = await Promise.all([
    adminClient
      .from("children")
      .select("nama, tgl_lahir, jenis_kelamin")
      .eq("id", link.child_id)
      .maybeSingle(),
    adminClient
      .from("measurements")
      .select("*")
      .eq("child_id", link.child_id)
      .order("tgl_ukur", { ascending: true }),
    adminClient
      .from("health_profiles")
      .select("*")
      .eq("child_id", link.child_id),
    adminClient
      .from("education")
      .select("*")
      .eq("child_id", link.child_id)
      .eq("status_review", "aktif")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (!child) {
    return <NeutralInvalidView />;
  }

  const loadedMeasurements = (measurements ?? []) as Measurement[];
  const loadedProfiles = (healthProfiles ?? []) as HealthProfile[];
  const { profile: latestHealthProfile } = selectLatestHealthProfile(
    loadedProfiles,
    loadedMeasurements
  );
  const education = (educationRow ?? null) as EducationRecord | null;
  const educationTips = Array.isArray(education?.tips) ? education.tips : [];

  const todayIso = getTodayIsoLocal();
  const ageMonths = Math.max(0, calculateAgeInMonths(child.tgl_lahir, todayIso));
  const maskedName = maskChildName(child.nama);

  return (
    <main className="min-h-screen px-4 sm:px-6 py-5 space-y-5 pb-12 max-w-2xl mx-auto">
      <header className="bg-synora-mesh rounded-[24px] p-5 border border-[#C5E4E8] text-[#0F292E] shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <BrandLogo href={undefined} size="sm" subtitle="Hasil Pemantauan" />
          <div className="flex items-center gap-2">
            <StatusBadge status={child.jenis_kelamin as Sex} />
            <span className="text-xs font-semibold tabular-nums text-[#00857C]">
              Usia: {ageMonths} bulan
            </span>
          </div>
        </div>
        <h1 className="text-xl font-bold text-[#0F292E]">
          Hasil Pertumbuhan: {maskedName}
        </h1>
        <p className="text-xs text-[#4A666C]">
          Ringkasan pemantauan Posyandu+ (tautan hanya-baca, berlaku s.d.{" "}
          {link.expires_at.slice(0, 10)}).
        </p>
      </header>

      <HealthProfileCard
        profile={latestHealthProfile}
        sex={child.jenis_kelamin as Sex}
        measurements={loadedMeasurements}
        profileHistory={loadedProfiles}
      />

      <KmsChart
        sex={child.jenis_kelamin as Sex}
        currentAgeMonths={ageMonths}
        measurements={loadedMeasurements}
      />

      {education && educationTips.length > 0 && (
        <Card variant="white" padding="md" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#0F292E]">
              Rekomendasi Gizi &amp; Perawatan Harian
            </h2>
            <span className="rounded-full bg-[#EDF8FA] border border-[#C5E4E8] px-2.5 py-0.5 text-[11px] font-semibold text-[#00857C]">
              {education.is_fallback_statis ? "Panduan Standar KIA" : "Hasil AI"}
            </span>
          </div>

          {education.anjuran_kritis_tetap && (
            <div
              role="alert"
              className="rounded-xl border border-red-300 bg-[#FEE2E2] p-3 text-xs font-semibold text-[#B91C1C]"
            >
              {education.anjuran_kritis_tetap}
            </div>
          )}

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

          <p className="rounded-xl bg-[#EDF8FA] px-3 py-2 text-[11px] font-medium text-[#4A666C]">
            {education.disclaimer ?? DEFAULT_DISCLAIMER}
          </p>
        </Card>
      )}

      <Card variant="white" padding="md" className="space-y-1.5">
        <h2 className="text-sm font-bold text-[#0F292E]">Catatan Penting</h2>
        <p className="text-xs text-[#4A666C]">
          Informasi ini merupakan hasil skrining awal Posyandu dan bukan pengganti konsultasi
          dengan bidan atau dokter.
        </p>
      </Card>
    </main>
  );
}
