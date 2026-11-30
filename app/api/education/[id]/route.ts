import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { logger } from "@/lib/logger";

const reviewEducationBodySchema = z.object({
  status_review: z.enum(["aktif", "ditinjau", "dinonaktifkan"]),
  alasan: z
    .string()
    .trim()
    .min(3, "Alasan audit minimal 3 karakter wajib disertakan oleh Bidan."),
  tips: z
    .tuple([
      z.string().trim().min(10),
      z.string().trim().min(10),
      z.string().trim().min(10),
    ])
    .optional(),
});

/**
 * PATCH /api/education/[id]
 * Moderasi & tinjauan rekomendasi edukasi khusus Bidan aktif (status_review & opsional edit tips)
 * dengan pencatatan wajib ke tabel `audit_logs`.
 */
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getCurrentUser();
    if (!session || !session.profile.status_aktif) {
      return NextResponse.json(
        { error: "Sesi petugas tidak valid atau akun telah dinonaktifkan." },
        { status: 401 }
      );
    }

    if (session.profile.peran === "orang_tua" || session.profile.peran !== "bidan") {
      return NextResponse.json(
        {
          error:
            "Akses ditolak: Hanya Bidan aktif yang dapat meninjau atau mengubah status rekomendasi edukasi.",
        },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const rawBody = await req.json();
    const parsed = reviewEducationBodySchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ??
            "Data tinjauan rekomendasi edukasi tidak valid.",
        },
        { status: 400 }
      );
    }

    const adminClient = createAdminClient();
    const { data: existing, error: fetchErr } = await adminClient
      .from("education")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (fetchErr) {
      return NextResponse.json({ error: fetchErr.message }, { status: 500 });
    }

    if (!existing) {
      return NextResponse.json(
        { error: "Rekaman rekomendasi edukasi tidak ditemukan." },
        { status: 404 }
      );
    }

    const updateFields: Record<string, unknown> = {
      status_review: parsed.data.status_review,
    };
    if (parsed.data.tips) {
      updateFields.tips = parsed.data.tips;
    }

    const { data: updated, error: updateErr } = await adminClient
      .from("education")
      .update(updateFields)
      .eq("id", id)
      .select("*")
      .single();

    if (updateErr || !updated) {
      return NextResponse.json(
        { error: updateErr?.message ?? "Gagal memperbarui status rekomendasi edukasi." },
        { status: 500 }
      );
    }

    // Catat jejak audit permanen atas moderasi Bidan
    const { error: auditErr } = await adminClient.from("audit_logs").insert({
      aktor: session.profile.id,
      aksi: "REVIEW_EDUCATION",
      entitas: "education",
      entitas_id: id,
      nilai_lama: {
        status_review: existing.status_review,
        tips: existing.tips,
      },
      nilai_baru: {
        status_review: updated.status_review,
        tips: updated.tips,
      },
      alasan: parsed.data.alasan,
    });

    if (auditErr) {
      logger.warn("Gagal mencatat audit_logs moderasi edukasi", {
        educationId: id,
        error: auditErr.message,
      });
    }

    return NextResponse.json({
      success: true,
      education: updated,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error
        ? err.message
        : "Terjadi kesalahan saat meninjau rekomendasi edukasi.";
    logger.error("Unhandled error on PATCH /api/education/[id]", { message });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
