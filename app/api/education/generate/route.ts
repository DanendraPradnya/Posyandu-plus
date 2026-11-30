import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { syncChildClinicalPipeline } from "@/lib/clinical/recompute-profile";
import { logger } from "@/lib/logger";

const generateEducationBodySchema = z.object({
  child_id: z.string().min(1, "Parameter child_id wajib diisi."),
  force: z.boolean().optional(),
  mode: z.enum(["auto", "static_only"]).optional(),
});

/**
 * POST /api/education/generate
 * Mensinkronkan ulang profil kesehatan (termasuk kunjungan lama) dan membangkitkan
 * rekomendasi edukasi gizi & perawatan (AI atau panduan standar Buku KIA bila tanpa API key).
 * Hanya dapat dipanggil oleh Kader atau Bidan aktif.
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
            "Akses ditolak: Akun Orang Tua/Wali hanya memiliki akses baca terhadap rekomendasi.",
        },
        { status: 403 }
      );
    }

    const rawBody = await req.json();
    const parsed = generateEducationBodySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ??
            "Payload permintaan rekomendasi edukasi tidak valid.",
        },
        { status: 400 }
      );
    }

    const { child_id: childId, force = true, mode = "auto" } = parsed.data;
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
      forceRegenerateInsight: force,
      generateEducation: true,
      forceRegenerateEducation: force,
      educationMode: mode,
      userId: session.authUserId,
    });

    if (!pipeline.latestMeasurement) {
      return NextResponse.json(
        {
          error:
            "Belum ada data pengukuran untuk balita ini. Catat pengukuran terlebih dahulu.",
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
        recomputedCount: pipeline.recomputedCount,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    const message =
      err instanceof Error
        ? err.message
        : "Gagal membangkitkan rekomendasi edukasi balita.";
    logger.error("Unhandled error on POST /api/education/generate", { message });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
