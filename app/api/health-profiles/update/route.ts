import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { syncChildClinicalPipeline } from "@/lib/clinical/recompute-profile";
import { logger } from "@/lib/logger";

const updateProfileBodySchema = z.object({
  child_id: z.string().min(1, "Parameter child_id wajib diisi."),
  include_education: z.boolean().optional(),
  mode: z.enum(["auto", "static_only"]).optional(),
});

/**
 * POST /api/health-profiles/update
 * Menghitung ulang seluruh Z-Score, aturan R1-R8, health_profiles, alerts,
 * membangkitkan ulang Insight Profil Kesehatan via LLM (atau fallback deterministik),
 * serta menyinkronkan rekomendasi edukasi. Hanya untuk Kader atau Bidan aktif.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getCurrentUser();
    if (!session || !session.profile.status_aktif) {
      return NextResponse.json(
        { error: "Sesi petugas tidak valid atau akun telah dinonaktifkan." },
        { status: 401 }
      );
    }

    if (session.profile.peran === "orang_tua") {
      return NextResponse.json(
        {
          error:
            "Akses ditolak: Akun Orang Tua/Wali hanya memiliki akses baca terhadap profil kesehatan.",
        },
        { status: 403 }
      );
    }

    const rawBody = await req.json();
    const parsed = updateProfileBodySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ??
            "Payload pembaruan profil kesehatan tidak valid.",
        },
        { status: 400 }
      );
    }

    const {
      child_id: childId,
      include_education: includeEducation = true,
      mode = "auto",
    } = parsed.data;

    const supabase = await createClient();

    // Verifikasi hak akses balita melalui RLS pengguna saat ini
    const { data: child, error: childErr } = await supabase
      .from("children")
      .select("id")
      .eq("id", childId)
      .maybeSingle();

    if (childErr) {
      return NextResponse.json({ error: childErr.message }, { status: 500 });
    }

    if (!child) {
      return NextResponse.json(
        { error: "Data balita tidak ditemukan atau di luar wilayah Posyandu Anda." },
        { status: 404 }
      );
    }

    const adminClient = createAdminClient();
    const pipeline = await syncChildClinicalPipeline({
      adminClient,
      childId,
      generateInsight: true,
      forceRegenerateInsight: true,
      generateEducation: includeEducation,
      forceRegenerateEducation: includeEducation,
      educationMode: mode,
      userId: session.authUserId,
    });

    if (!pipeline.latestMeasurement) {
      return NextResponse.json(
        {
          error:
            "Belum ada data pengukuran untuk balita ini. Catat minimal satu pengukuran terlebih dahulu.",
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        healthProfile: pipeline.latestHealthProfile,
        profileInsight: pipeline.profileInsight,
        education: pipeline.education,
        alerts: pipeline.alerts,
        recomputedCount: pipeline.recomputedCount,
      },
      { status: 200 }
    );
  } catch (err: unknown) {
    const message =
      err instanceof Error
        ? err.message
        : "Gagal memperbarui profil kesehatan keseluruhan balita.";
    logger.error("Unhandled error on POST /api/health-profiles/update", { message });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
