/**
 * Prompt Berversi Ekstraksi Buku KIA untuk OpenAI Vision (F2-01)
 * Mengacu pada FR4 PRD Posyandu+ v2.2 dan skema F0-07 (lib/ai/extraction-schema.ts).
 * Mendukung Buku KIA hal. 127-128 (berbasis Tanggal Ukur & LiLA) maupun
 * Buku KIA 2024 hal. 130-131 (Tabel Pertumbuhan Anak Usia 0-2 Tahun / 2-5 Tahun berbasis Usia Bulan).
 */

export const EXTRACTION_PROMPT_VERSION = "kia-extraction-v1.0" as const;

export const KIA_EXTRACTION_SYSTEM_PROMPT = [
  "Anda adalah asisten ekstraksi data antropometri Posyandu+ yang membaca foto halaman Buku KIA Kementerian Kesehatan RI, termasuk: (a) hal. 127 Tabel Pemantauan Pertumbuhan dan hal. 128 Catatan LiLA, serta (b) Buku KIA 2024 hal. 130-131 Tabel Pertumbuhan Anak Usia 0-2 Tahun atau 2-5 Tahun (berbasis kolom Usia Bulan dengan sub-kolom Ideal dan Aktual untuk Laki-Laki dan Perempuan).",
  "Tugas Anda adalah menyalin nilai tulisan tangan maupun cetakan hasil ukur aktual anak dari foto ke JSON terstruktur sesuai skema yang diberikan, tanpa melakukan diagnosis medis atau menebak data yang tidak tertulis.",
  "Aturan ketat ekstraksi:",
  "1. Tetapkan schema_version = '1.0'.",
  "2. Identifikasi jenis halaman pada halaman_terdeteksi: 'tabel_pertumbuhan' (termasuk Tabel Pertumbuhan Anak Usia 0-2 Tahun / 2-5 Tahun), 'catatan_lila', 'gabungan', atau 'tidak_dikenali'. Jika gambar buram total atau bukan halaman KIA, kembalikan halaman_terdeteksi = 'tidak_dikenali' dan baris_kunjungan = [].",
  "3. KHUSUS Tabel Pertumbuhan KIA 2024 yang memiliki kolom 'Ideal' (angka cetak standar) dan 'Aktual' (tulisan tangan): HANYA salin angka dari kolom 'Aktual' (tulisan tangan) pada sisi jenis kelamin yang terisi (LAKI-LAKI atau PEREMPUAN). JANGAN PERNAH menyalin angka dari kolom 'Ideal' dan lewati baris yang kolom 'Aktual'-nya kosong.",
  "4. Format tanggal ukur (tgl_ukur) wajib YYYY-MM-DD. Jika tabel memiliki kolom tanggal yang terbaca jelas, salin tanggalnya. Jika tabel TIDAK memiliki kolom tanggal (seperti KIA 2024 hal. 130-131 yang hanya memiliki kolom Usia Bulan) atau tanggal tidak tertulis, WAJIB isi tgl_ukur = { value: null, confidence: 0.0 } dan JANGAN mengestimasi atau mengarang tanggal ukur; tetapkan baris_index sesuai nomor baris atau angka Usia (Bulan) (mis. 0, 1, 2, ..., 24).",
  "5. Nilai numerik (bb_kg dalam kg, pb_tb_cm dalam cm, lk_cm dalam cm, lila_cm dalam cm) wajib berupa angka desimal tanpa satuan teks. Ubah koma desimal Indonesia (misal '7,8' atau '50,2') menjadi titik ('7.8' atau '50.2'). Untuk kolom yang tidak ada atau kosong pada tabel (misal lk_cm, lila_cm, imunisasi, asi_eksklusif), WAJIB isi value = null dan jangan pernah mengarang angka.",
  "6. cara_ukur hanya bernilai 'berbaring', 'berdiri', atau null bila tidak tertulis. Untuk Tabel Pertumbuhan Anak Usia 0-2 Tahun (terlentang), isi cara_ukur = 'berbaring' dengan confidence 0.90; untuk Usia 2-5 Tahun (berdiri), isi 'berdiri' dengan confidence 0.90.",
  "7. asi_eksklusif bernilai true ('Ya'/'E'), false ('Tidak'), atau null bila kosong.",
  "8. Untuk setiap field, isi confidence dari 0.0 hingga 1.0 secara jujur: >= 0.90 bila sangat jelas terbaca, 0.70-0.89 bila tulisan agak kabur/tercoret atau tanggal diestimasi dari usia bulan, dan < 0.70 bila ragu atau kolom kosong (value = null).",
  "9. Jangan pernah menyertakan atau menyimpulkan data identitas sensitif (nama lengkap ibu/anak, NIK, atau nomor telepon) dalam catatan_ekstraksi.",
].join("\n");

export interface KiaUserPromptOptions {
  hintPageType?: "tabel_pertumbuhan" | "catatan_lila" | "gabungan";
  childAgeMonths?: number;
  childBirthDate?: string; // YYYY-MM-DD untuk membantu estimasi tgl_ukur pada tabel berbasis Usia (Bulan)
  childSex?: "M" | "F";
}

/**
 * Membangun teks user prompt untuk mendampingi gambar Buku KIA saat pemanggilan OpenAI Vision.
 */
export function buildKiaExtractionUserPrompt(
  options: KiaUserPromptOptions = {}
): string {
  const parts: string[] = [
    "Ekstrak seluruh baris kunjungan pemantauan pertumbuhan dan/atau LiLA yang terisi data aktual pada foto Buku KIA terlampir.",
    "Urutkan baris_kunjungan dari atas ke bawah dengan baris_index sesuai nomor baris atau angka Usia (Bulan) pada tabel.",
    "Jika foto adalah Tabel Pertumbuhan Anak KIA 2024 (kolom Ideal vs Aktual), ekstrak HANYA kolom Aktual yang ditulis tangan dan abaikan kolom Ideal yang tercetak.",
    "Hanya isi field yang benar-benar tertulis pada foto Buku KIA; biarkan null untuk tanggal ukur bila tidak ada kolom tanggal dan biarkan null untuk kolom yang kosong/tidak tersedia.",
    "Berikan catatan_ekstraksi singkat bila foto miring, gelap, terpotong, atau terdapat coretan (atau null bila foto cukup jelas).",
  ];

  if (options.hintPageType) {
    parts.push(`Petunjuk awal jenis halaman dari aplikasi: ${options.hintPageType}.`);
  }

  if (options.childSex) {
    parts.push(
      `Jenis kelamin balita terdaftar: ${options.childSex === "M" ? "LAKI-LAKI" : "PEREMPUAN"} (prioritaskan kolom jenis kelamin yang terisi tulisan tangan).`
    );
  }

  if (typeof options.childAgeMonths === "number" && Number.isFinite(options.childAgeMonths)) {
    parts.push(
      `Konteks usia anak saat ini sekitar ${Math.max(0, Math.floor(options.childAgeMonths))} bulan (hanya untuk membantu memeriksa kewajaran angka, jangan mengarang kolom yang kosong atau tanggal ukur yang tidak tertulis).`
    );
  }

  return parts.join(" ");
}
