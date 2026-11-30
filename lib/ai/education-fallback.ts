/**
 * Mesin Rekomendasi Edukasi Gizi & Perawatan Deterministik (Buku KIA / Kemenkes RI)
 * Digunakan sebagai jalur utama bebas-LLM maupun fallback otomatis saat API LLM
 * tidak dikonfigurasi, gagal, atau melewati batas anggaran bulanan (FR9).
 */

import { CRITICAL_FIXED_TEMPLATE } from "../rules";
import type {
  IndicatorType,
  OverallHealthStatus,
  Sex,
  TriggeredRule,
  ZScoreResult,
} from "../types";

export const EDUCATION_DISCLAIMER =
  "Informasi ini bukan pengganti konsultasi dengan bidan atau dokter.";

export const EDUCATION_FALLBACK_PROMPT_VERSION = "kia-education-static-v1.0" as const;

export type EducationAgeGroup = "0-5" | "6-8" | "9-11" | "12-23" | "24-59";

export type EducationFocus =
  | "kritis"
  | "wasting_underweight"
  | "stunting"
  | "growth_faltering"
  | "gizi_lebih"
  | "normal";

export interface EducationGenerationContext {
  usiaBulan: number;
  jenisKelamin: Sex;
  statusKeseluruhan: OverallHealthStatus;
  trenBb?: "Naik (N)" | "Tidak Naik (T)" | "Kunjungan Pertama" | null;
  statusLila?: string | null;
  asiEksklusif?: boolean | null;
  imunisasi?: string | null;
  aturanTerpicu: TriggeredRule[];
  statusPerIndikator: Partial<Record<IndicatorType, ZScoreResult | undefined>>;
}

export interface GeneratedEducationPayload {
  tips: [string, string, string];
  anjuran_kritis_tetap: string | null;
  disclaimer: string;
  versi_prompt: string;
  is_fallback_statis: boolean;
  focus: EducationFocus;
  ageGroup: EducationAgeGroup;
  fallbackReason?: string | null;
  modelUsed?: string | null;
  estimatedCostUsd?: number;
}

export function determineEducationAgeGroup(usiaBulan: number): EducationAgeGroup {
  const safeAge = Math.max(0, Math.floor(usiaBulan));
  if (safeAge <= 5) return "0-5";
  if (safeAge <= 8) return "6-8";
  if (safeAge <= 11) return "9-11";
  if (safeAge <= 23) return "12-23";
  return "24-59";
}

function isLowZ(z?: ZScoreResult): boolean {
  return Boolean(z && !z.flag_biologis_tidak_mungkin && z.nilai_z !== null && z.nilai_z < -2);
}

/**
 * Menentukan fokus utama edukasi secara deterministik berdasarkan prioritas klinis:
 * Kritis > Wasting/Underweight > Stunting > Growth Faltering (T/R1/R2) > Gizi Lebih > Normal.
 */
export function determineEducationFocus(
  ctx: EducationGenerationContext
): EducationFocus {
  const ruleCodes = new Set(ctx.aturanTerpicu.map((r) => r.kode));

  if (ctx.statusKeseluruhan === "Kritis" || ruleCodes.has("R5")) {
    return "kritis";
  }

  const weightHeightZ =
    ctx.statusPerIndikator["BB/TB"] ?? ctx.statusPerIndikator["BB/PB"];
  const bbuZ = ctx.statusPerIndikator["BB/U"];
  const lenHeightZ =
    ctx.statusPerIndikator["TB/U"] ?? ctx.statusPerIndikator["PB/U"];

  if (
    ruleCodes.has("R3a") ||
    ruleCodes.has("R6") ||
    isLowZ(weightHeightZ) ||
    isLowZ(bbuZ)
  ) {
    return "wasting_underweight";
  }

  if (isLowZ(lenHeightZ) || ruleCodes.has("R4")) {
    return "stunting";
  }

  if (
    ruleCodes.has("R1") ||
    ruleCodes.has("R2") ||
    ctx.trenBb === "Tidak Naik (T)"
  ) {
    return "growth_faltering";
  }

  if (ruleCodes.has("R7") || ruleCodes.has("R8") || ruleCodes.has("R3b")) {
    return "gizi_lebih";
  }

  return "normal";
}

const STATIC_TIPS_MATRIX: Record<
  EducationAgeGroup,
  Record<EducationFocus, [string, string, string]>
> = {
  "0-5": {
    kritis: [
      "Susui bayi sesering mungkin minimal setiap 2 jam sekali (8-12 kali sehari) dengan perlekatan mulut yang benar agar asupan ASI maksimal.",
      "Pastikan bayi tetap hangat, tidak diberi air putih atau makanan tambahan sebelum 6 bulan tanpa anjuran tenaga kesehatan, dan pantau tanda bahaya seperti lemas atau demam.",
      "Bawa Buku KIA saat menuju Puskesmas atau rumah sakit agar bidan dan dokter dapat mengevaluasi kurva pertumbuhan secara menyeluruh.",
    ],
    wasting_underweight: [
      "Tingkatkan frekuensi menyusui menjadi setiap 2 jam sekali termasuk malam hari, dan biarkan bayi menyusu hingga payudara terasa kosong agar mendapat ASI akhir (hindmilk) yang kaya lemak.",
      "Ibu menyusui dianjurkan makan 3 kali makanan utama plus 2 kali selingan bergizi (telur, ikan, tahu/tempe, sayur) serta minum cukup air agar produksi ASI tetap optimal.",
      "Jadwalkan evaluasi posisi dan perlekatan menyusui bersama Bidan Desa serta lakukan penimbangan ulang dalam 2 minggu.",
    ],
    stunting: [
      "Pertahankan pemberian ASI Eksklusif tanpa tambahan air putih, madu, atau makanan lain sampai bayi genap berusia 6 bulan.",
      "Pastikan ibu menyusui mencukupi asupan protein hewani harian (telur, ikan laut/tawar, ayam, hati ayam) dan istirahat cukup untuk mendukung kualitas ASI.",
      "Lengkapi imunisasi dasar sesuai jadwal di Buku KIA dan jaga kebersihan tangan sebelum menyusui untuk mencegah infeksi berulang.",
    ],
    growth_faltering: [
      "Periksa kembali frekuensi dan durasi menyusui: usahakan minimal 8-12 kali sehari dengan posisi perlekatan dagu menempel payudara agar isapan bayi efektif.",
      "Pantau jumlah popok basah (minimal 6 kali sehari) sebagai tanda kecukupan ASI, dan konsultasikan ke bidan bila bayi tampak rewel atau jarang menyusu.",
      "Lakukan penimbangan ulang di Posyandu atau Pustu 2 minggu lagi untuk memastikan berat badan kembali naik sesuai target KBM.",
    ],
    gizi_lebih: [
      "Tetap berikan ASI sesuai permintaan bayi (on demand) dengan mengenali tanda lapar dan kenyang, tanpa memaksa bayi menyusu saat sudah menolak.",
      "Hindari pemberian susu formula tambahan, air gula, atau makanan padat dini sebelum usia 6 bulan bila tidak ada indikasi medis.",
      "Ajak bayi melakukan stimulasi gerak aktif sesuai usia seperti tummy time secara bertahap dan pantau kurva BB/PB di Posyandu bulan depan.",
    ],
    normal: [
      "Pertahankan pemberian ASI Eksklusif penuh sampai usia 6 bulan dengan menyusui minimal 8-12 kali sehari sesuai kebutuhan bayi.",
      "Penuhi gizi ibu menyusui dengan makanan beragam kaya protein hewani dan sayur, serta lengkapi jadwal imunisasi dasar sesuai Buku KIA.",
      "Rutin bawa bayi ke Posyandu setiap bulan untuk memantau kenaikan berat badan, panjang badan, dan lingkar kepala.",
    ],
  },
  "6-8": {
    kritis: [
      "Berikan MPASI bertekstur lumat/kental padat gizi 2-3 kali sehari ditambah 1-2 selingan dengan tambahan protein hewani (telur, ikan, hati ayam) dan 1 sendok teh minyak kelapa/margarin di setiap porsi.",
      "Teruskan pemberian ASI sesering mungkin sebelum atau sesudah makan, dan jaga kebersihan alat makan agar anak terhindar dari diare.",
      "Catat asupan harian anak dan segera bawa bersama Buku KIA ke Puskesmas untuk pemeriksaan gizi lanjut oleh tenaga kesehatan.",
    ],
    wasting_underweight: [
      "Sajikan MPASI lumat kental (tidak terlalu encer) 2-3 kali sehari sebanyak 2-3 sendok makan bertahap hingga setengah mangkuk, selalu sertakan 1 sumber protein hewani (telur, ikan, atau hati ayam).",
      "Tambahkan sumber lemak tambahan sehat seperti 1 sendok teh minyak kelapa, santan matang, atau margarin ke dalam bubur untuk membantu mengejar kenaikan berat badan.",
      "Teruskan pemberian ASI rutin dan jadwalkan penimbangan ulang dalam 2 minggu bersama kader atau bidan desa.",
    ],
    stunting: [
      "Prioritaskan protein hewani setiap hari pada MPASI (seperti 1 butir telur ayam, ikan kembung/lele, atau hati ayam halus) karena sangat penting untuk pertumbuhan panjang badan.",
      "Pastikan MPASI mengandung karbohidrat, protein hewani, sedikit sayur, dan lemak tambahan dengan tekstur lumat kental sesuai usia 6-8 bulan.",
      "Terapkan cuci tangan pakai sabun sebelum menyiapkan MPASI, gunakan air matang, dan lengkapi imunisasi serta vitamin A sesuai jadwal.",
    ],
    growth_faltering: [
      "Evaluasi kekentalan dan porsi MPASI: pastikan bubur cukup kental (tidak jatuh saat sendok dimiringkan) dan selalu memuat protein hewani serta lemak tambahan.",
      "Berikan makan secara responsif tanpa paksaan dengan jadwal teratur 2-3 kali makan utama ditambah 1 selingan padat gizi (misal pisang lumat atau puding telur), tetap lanjutkan ASI.",
      "Bawa anak untuk pemantauan berat badan ulang 2 minggu lagi agar tren kenaikan berat badan kembali membaik.",
    ],
    gizi_lebih: [
      "Berikan MPASI bergizi seimbang 2-3 kali sehari sesuai sinyal lapar-kenyang bayi; hindari pemberian camilan manis, biskuit bergula tinggi, atau jus kemasan.",
      "Utamakan bahan pangan segar rumahan seperti nasi tim lumat, ikan, telur, tahu/tempe, dan sayur dengan porsi wajar tanpa tambahan gula berlebih.",
      "Ajak bayi bergerak aktif bermain di lantai yang aman (berguling, merangkak) dan pantau proporsi BB/PB setiap bulan di Posyandu.",
    ],
    normal: [
      "Berikan MPASI lumat kental bergizi seimbang 2-3 kali sehari plus 1-2 selingan dengan menu empat bintang (karbohidrat, protein hewani, nabati/sayur, dan lemak tambahan).",
      "Teruskan pemberian ASI sesuai keinginan bayi dan kenalkan variasi bahan pangan lokal terjangkau seperti telur, ikan, tempe, dan bayam secara bertahap.",
      "Jaga kebersihan pengolahan MPASI dan rutin datang ke Posyandu tiap bulan untuk memantau grafik KMS.",
    ],
  },
  "9-11": {
    kritis: [
      "Tingkatkan kepadatan energi MPASI cincang halus 3-4 kali sehari (setengah hingga tiga perempat mangkuk) dengan wajib menyertakan protein hewani (telur, ikan, hati/daging ayam) dan lemak tambahan.",
      "Berikan 1-2 kali selingan tinggi protein seperti perkedel tahu-telur atau bubur kacang hijau bersantan, serta tetap lanjutkan ASI.",
      "Bawa Buku KIA saat kontrol segera ke Puskesmas atau rumah sakit agar status gizi dan kemungkinan infeksi penyerta ditangani cepat.",
    ],
    wasting_underweight: [
      "Berikan MPASI bertekstur cincang halus/kasar 3-4 kali sehari ditambah 1-2 selingan padat kalori; pastikan setiap porsi mengandung telur, ikan, ayam, atau hati ayam.",
      "Tambahkan lemak sehat (santan, minyak goreng bersih, atau mentega) ke dalam masakan untuk membantu menaikkan berat badan secara bertahap.",
      "Pantau nafsu makan dan kesehatan anak (batuk, pilek, diare), lalu lakukan penimbangan ulang dalam 2 minggu di Posyandu/Pustu.",
    ],
    stunting: [
      "Berikan minimal 2 jenis protein hewani dalam sehari (misalnya telur saat pagi dan ikan/hati ayam saat siang/sore) untuk mendukung kejar tumbuh panjang badan.",
      "Naikkan tekstur MPASI ke nasi tim atau makanan cincang halus dengan porsi 1/2 hingga 3/4 mangkuk ukuran 250 ml, 3-4 kali sehari.",
      "Pastikan air minum selalu matang, lingkungan bersih, dan jadwal imunisasi campak-rubella (MR) usia 9 bulan sudah dilengkapi.",
    ],
    growth_faltering: [
      "Cek kembali jadwal makan anak: terapkan 3 kali makan utama dan 2 kali selingan bergizi dengan jarak minimal 2 jam dari sesi menyusui agar anak mau makan lahap.",
      "Perkaya rasa alami MPASI dengan bumbu dapur (bawang, daun salam, kaldu ceker/ikan) tanpa gula-garam berlebih, dan selalu tambahkan protein hewani serta minyak/santan.",
      "Lakukan pemantauan berat badan ulang dalam 2 minggu untuk mengecek apakah berat badan sudah mencapai target KBM.",
    ],
    gizi_lebih: [
      "Atur pola makan teratur 3 kali makan utama dan 1-2 selingan sehat berupa buah potong lunak; hindari makanan kemasan, camilan manis, dan minuman berpemanis.",
      "Biarkan anak belajar makan sesuai rasa kenyang alaminya tanpa dipaksa menghabiskan porsi bila sudah kenyang, dan lanjutkan ASI.",
      "Stimulasi aktivitas fisik seperti merangkak, berdiri berpegangan, dan bermain aktif tanpa layar gawai.",
    ],
    normal: [
      "Berikan makanan cincang halus/nasi tim 3-4 kali sehari (1/2-3/4 mangkuk) ditambah 1-2 selingan bergizi serta lanjutkan pemberian ASI.",
      "Variasikan protein hewani lokal (telur, ikan laut/tawar, ayam, hati) bersama sayur dan buah agar kebutuhan zat besi dan mikronutrien terpenuhi.",
      "Pastikan imunisasi usia 9 bulan lengkap dan terus pantau kurva pertumbuhan setiap bulan di Posyandu.",
    ],
  },
  "12-23": {
    kritis: [
      "Berikan makanan keluarga yang dipotong kecil 3-4 kali sehari (3/4 hingga 1 mangkuk penuh) dengan porsi ganda protein hewani (telur, ikan, hati ayam) serta tambahan minyak/santan pada setiap hidangan.",
      "Tambahkan 2 kali selingan padat gizi tinggi protein seperti tahu isi telur, bola-bola ikan, atau pisang santan, dan lanjutkan ASI hingga 2 tahun.",
      "Segera periksakan anak ke Puskesmas/rumah sakit bersama Buku KIA untuk evaluasi menyeluruh dan pendampingan gizi intensif.",
    ],
    wasting_underweight: [
      "Sajikan makanan keluarga bergizi 3-4 kali sehari (3/4-1 mangkuk) dengan lauk protein hewani di setiap makan (telur, ikan, ayam, atau daging) plus lemak tambahan seperti santan atau tumisan minyak bersih.",
      "Berikan 2 kali selingan padat gizi di antara jam makan utama (misal nagasari, telur rebus, kroket kentang-ayam, atau bubur kacang hijau) daripada camilan warung.",
      "Teruskan ASI sampai usia 2 tahun dan jadwalkan kontrol berat badan ulang 2 minggu lagi bersama bidan atau kader.",
    ],
    stunting: [
      "Targetkan konsumsi protein hewani setiap hari (minimal 1 butir telur plus ikan/ayam/hati ayam) sebagai kunci utama kejar tumbuh tinggi badan pada periode emas 1000 HPK.",
      "Lengkapi porsi makan keluarga 3 kali utama dan 2 kali selingan bergizi dengan buah/sayur kaya vitamin A dan zat besi (bayam, wortel, pepaya).",
      "Jaga sanitasi lingkungan, biasakan cuci tangan pakai sabun, dan pastikan anak mendapat kapsul vitamin A serta obat cacing sesuai anjuran Posyandu.",
    ],
    growth_faltering: [
      "Terapkan aturan makan teratur (feeding rules): 3 kali makan utama + 2 selingan bergizi, durasi makan maksimal 30 menit tanpa distraksi gawai/TV.",
      "Pastikan setiap porsi mengandung lauk hewani (telur/ikan/hati ayam) dan sumber lemak sehat agar kebutuhan kalori harian terpenuhi untuk mencapai target KBM.",
      "Lakukan penimbangan ulang bulan depan atau 2 minggu lagi bila berat badan turun, dan konsultasikan ke bidan jika anak sulit makan berkepanjangan.",
    ],
    gizi_lebih: [
      "Batasi camilan manis, gorengan berlebih, susu kental manis, dan minuman kemasan; ganti selingan dengan buah segar atau potongan sayur rebus.",
      "Berikan makanan keluarga 3 kali sehari dengan porsi karbohidrat seimbang, lauk protein rendah minyak (ikan kukus/panggang, telur rebus, tahu/tempe), dan air putih sebagai minuman utama.",
      "Ajak anak bermain aktif di luar ruangan minimal 60 menit sehari (berjalan, berlari, bermain bola) dan batasi waktu layar.",
    ],
    normal: [
      "Berikan makanan keluarga 3-4 kali sehari (3/4-1 mangkuk) lengkap dengan protein hewani, karbohidrat, sayur, dan 1-2 selingan bergizi, sambil meneruskan ASI hingga 2 tahun.",
      "Biasakan pola makan terjadwal tanpa gawai dan perkenalkan aneka pangan lokal (ikan, telur, tempe, tahu, sayur hijau, buah).",
      "Rutin kunjungi Posyandu setiap bulan untuk memantau KMS, kapsul vitamin A Februari/Agustus, dan imunisasi lanjutan.",
    ],
  },
  "24-59": {
    kritis: [
      "Sajikan makanan keluarga padat gizi 3 kali makan utama plus 2 kali selingan tinggi protein hewani (telur, ikan, ayam, hati) dengan tambahan minyak sehat atau santan.",
      "Jauhkan anak dari jajanan rendah gizi/manis menjelang jam makan agar nafsu makan terhadap menu utama tetap baik.",
      "Bawa anak segera ke Puskesmas atau rumah sakit bersama Buku KIA untuk pemeriksaan klinis dan program pemulihan gizi.",
    ],
    wasting_underweight: [
      "Berikan makanan keluarga porsi penuh 3 kali sehari dengan lauk protein hewani wajib di setiap makan (telur, ikan, ayam, atau hati) serta tambahan kalori sehat dari santan atau tumisan.",
      "Siapkan 2 kali selingan bergizi rumahan (roti telur, puding susu-buah, bakwan ikan/tempe, atau bubur kacang hijau) dan kurangi jajanan warung.",
      "Lengkapi jadwal pemeriksaan kesehatan ke bidan desa serta pantau kenaikan berat badan ulang dalam 2-4 minggu.",
    ],
    stunting: [
      "Terapkan pola makan Isi Piringku dengan penekanan lauk protein hewani setiap hari (telur, ikan laut/tawar, ayam, atau tahu-tempe kombinasi) untuk mengoptimalkan pertumbuhan tinggi badan.",
      "Pastikan anak tidur cukup (10-12 jam per hari termasuk tidur siang) dan rutin bermain aktif agar hormon pertumbuhan bekerja optimal.",
      "Jaga kebersihan diri dan lingkungan (cuci tangan pakai sabun, air minum matang) serta pastikan rutin mendapat kapsul vitamin A di Posyandu.",
    ],
    growth_faltering: [
      "Buat jadwal makan konsisten (3 kali makan utama + 2 selingan bergizi) dan hindari pemberian susu atau jajanan terlalu dekat dengan waktu makan utama.",
      "Kreasikan lauk protein hewani yang disukai anak (telur dadar sayur, ikan suwir, bola tahu-ayam) dengan sedikit lemak sehat agar berat badan naik sesuai KBM.",
      "Pantau apakah ada keluhan batuk/pilek/diare atau kurang nafsu makan, dan lakukan timbang ulang di Posyandu bulan depan.",
    ],
    gizi_lebih: [
      "Terapkan piring gizi seimbang dengan memperbanyak sayur dan buah, porsi nasi secukupnya, lauk protein tidak digoreng berlebihan, serta air putih sebagai minuman utama.",
      "Hindari minuman berpemanis (teh kemasan, sirup, susu kental manis), makanan cepat saji, dan camilan tinggi gula/garam.",
      "Dorong aktivitas fisik aktif minimal 60 menit setiap hari (bermain lari, bersepeda, senam ceria) dan batasi waktu menonton layar maksimal 1 jam sehari.",
    ],
    normal: [
      "Pertahankan pola makan keluarga bergizi seimbang (Isi Piringku) 3 kali sehari dengan lauk protein hewani, nabati, sayur, buah, dan 2 kali selingan sehat.",
      "Biasakan minum air putih cukup, cuci tangan pakai sabun sebelum makan, serta kurangi jajanan tinggi gula dan garam.",
      "Tetap bawa anak rutin ke Posyandu setiap bulan hingga usia 59 bulan untuk memantau berat badan, tinggi badan, dan vitamin A berkala.",
    ],
  },
};

/**
 * Membangun rekomendasi edukasi deterministik berbasis Buku KIA / Kemenkes RI
 * tanpa memanggil API LLM. Selalu mengembalikan tepat 3 tips terkurasi.
 */
export function buildStaticEducationRecommendation(
  ctx: EducationGenerationContext,
  fallbackReason?: string | null
): GeneratedEducationPayload {
  const ageGroup = determineEducationAgeGroup(ctx.usiaBulan);
  const focus = determineEducationFocus(ctx);
  const baseTips = STATIC_TIPS_MATRIX[ageGroup][focus];
  const tips: [string, string, string] = [baseTips[0], baseTips[1], baseTips[2]];

  // Penyesuaian kontekstual ringan tanpa mengubah struktur 3 tips
  if (ageGroup === "0-5" && ctx.asiEksklusif === false && focus !== "kritis") {
    tips[0] =
      "Konsultasikan dengan bidan desa terkait pemberian ASI eksklusif dan teknik menyusui agar kebutuhan gizi bayi di bawah 6 bulan terpenuhi secara aman.";
  }

  const isCritical =
    ctx.statusKeseluruhan === "Kritis" ||
    ctx.aturanTerpicu.some((rule) => rule.kode === "R5");

  return {
    tips,
    anjuran_kritis_tetap: isCritical ? CRITICAL_FIXED_TEMPLATE : null,
    disclaimer: EDUCATION_DISCLAIMER,
    versi_prompt: EDUCATION_FALLBACK_PROMPT_VERSION,
    is_fallback_statis: true,
    focus,
    ageGroup,
    fallbackReason: fallbackReason ?? null,
    modelUsed: null,
    estimatedCostUsd: 0,
  };
}
