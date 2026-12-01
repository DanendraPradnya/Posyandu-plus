import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";

// Helper untuk membaca file .env.local jika belum dimuat ke environment
function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, "utf-8").split("\n");
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx !== -1) {
        const key = trimmed.slice(0, eqIdx).trim();
        let val = trimmed.slice(eqIdx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        if (!process.env[key]) {
          process.env[key] = val;
        }
      }
    }
  }
}

loadEnvLocal();

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey || serviceRoleKey === "your-supabase-service-role-key") {
  console.error("❌ Galat: SUPABASE_SERVICE_ROLE_KEY belum diisi di .env.local.");
  console.error("Harap isi SUPABASE_SERVICE_ROLE_KEY dari Supabase Dashboard Project Settings -> API.");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

async function seed() {
  console.log("🌱 Memulai pengisian data awal (seeding) Supabase Posyandu+...");

  const baseDir = process.cwd();
  let hasErrors = false;

  // --------------------------------------------------------------------------
  // 1. Seed ref_lms
  // --------------------------------------------------------------------------
  console.log("1. Mengimpor tabel referensi ref_lms.csv...");
  const lmsCsvPath = path.join(baseDir, "ref", "ref_lms.csv");
  if (fs.existsSync(lmsCsvPath)) {
    const lmsRows = fs
      .readFileSync(lmsCsvPath, "utf-8")
      .replace(/\r/g, "")
      .trim()
      .split("\n")
      .slice(1); // Lewati header

    const batchSize = 200;
    const records = lmsRows
      .map((line) => {
        const parts = line.split(",");
        if (parts.length < 6) return null;
        const [indikator = "", jenis_kelamin = "", x = "0", l = "0", m = "0", s = "0"] = parts;
        return {
          indikator: indikator.trim(),
          jenis_kelamin: jenis_kelamin.trim(),
          x: parseFloat(x),
          l: parseFloat(l),
          m: parseFloat(m),
          s: parseFloat(s),
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);

    for (let i = 0; i < records.length; i += batchSize) {
      const chunk = records.slice(i, i + batchSize);
      const { error } = await supabase.from("ref_lms").upsert(chunk, {
        onConflict: "indikator,jenis_kelamin,x",
      });
      if (error) {
        console.error(`   ⚠️ Gagal upsert ref_lms chunk ${i}:`, error.message);
      }
    }
    console.log(`   ✅ Selesai mengimpor ${records.length} baris ref_lms.`);
  }

  // --------------------------------------------------------------------------
  // 2. Seed ref_kbm
  // --------------------------------------------------------------------------
  console.log("2. Mengimpor tabel referensi ref_kbm.csv...");
  const kbmCsvPath = path.join(baseDir, "ref", "ref_kbm.csv");
  if (fs.existsSync(kbmCsvPath)) {
    const kbmRows = fs
      .readFileSync(kbmCsvPath, "utf-8")
      .replace(/\r/g, "")
      .trim()
      .split("\n")
      .slice(1);

    const records = kbmRows
      .map((line) => {
        const parts = line.split(",");
        if (parts.length < 4) return null;
        const [sex = "", age_month_min = "0", age_month_max = "0", kbm_gram = "0"] = parts;
        return {
          jenis_kelamin: sex.trim(),
          usia_bulan_min: parseInt(age_month_min, 10),
          usia_bulan_max: parseInt(age_month_max, 10),
          kbm_gram: parseInt(kbm_gram, 10),
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);

    const { error } = await supabase.from("ref_kbm").upsert(records, {
      onConflict: "jenis_kelamin,usia_bulan_min,usia_bulan_max",
    });
    if (error) {
      console.error("   ⚠️ Gagal upsert ref_kbm:", error.message);
    } else {
      console.log(`   ✅ Selesai mengimpor ${records.length} baris ref_kbm.`);
    }
  }

  // --------------------------------------------------------------------------
  // 3. Seed ref_kms_line (Permenkes No. 2 Tahun 2020 - Garis Merah, Oranye & SD)
  // --------------------------------------------------------------------------
  console.log("3. Mengimpor tabel referensi ref_kms_line.csv...");
  const kmsCsvPath = path.join(baseDir, "ref", "ref_kms_line.csv");
  if (fs.existsSync(kmsCsvPath)) {
    const kmsRows = fs
      .readFileSync(kmsCsvPath, "utf-8")
      .replace(/\r/g, "")
      .trim()
      .split("\n")
      .slice(1);

    const fullRecords = kmsRows
      .map((line) => {
        const parts = line.split(",");
        if (parts.length < 5) return null;
        const [
          sex = "",
          chart = "",
          age_month = "0",
          red_line_kg = "0",
          orange_line_kg = "0",
          sd_neg3_kg,
          sd_neg2_kg,
          sd_neg1_kg,
          median_kg,
          sd_pos1_kg,
          sd_pos2_kg,
          sd_pos3_kg,
        ] = parts;
        return {
          jenis_kelamin: sex.trim(),
          grafik: chart.trim(),
          usia_bulan: parseInt(age_month, 10),
          garis_merah_kg: parseFloat(red_line_kg),
          garis_oranye_kg: parseFloat(orange_line_kg),
          ...(sd_neg3_kg !== undefined && sd_neg3_kg !== ""
            ? {
                sd_neg3_kg: parseFloat(sd_neg3_kg),
                sd_neg2_kg: parseFloat(sd_neg2_kg ?? red_line_kg),
                sd_neg1_kg: parseFloat(sd_neg1_kg ?? "0"),
                median_kg: parseFloat(median_kg ?? "0"),
                sd_pos1_kg: parseFloat(sd_pos1_kg ?? orange_line_kg),
                sd_pos2_kg: parseFloat(sd_pos2_kg ?? "0"),
                sd_pos3_kg: parseFloat(sd_pos3_kg ?? "0"),
              }
            : {}),
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);

    const { error } = await supabase.from("ref_kms_line").upsert(fullRecords, {
      onConflict: "jenis_kelamin,grafik,usia_bulan",
    });

    if (error) {
      if (error.message.includes("sd_neg3_kg") || error.message.includes("schema cache")) {
        const baseRecords = fullRecords.map((r) => ({
          jenis_kelamin: r.jenis_kelamin,
          grafik: r.grafik,
          usia_bulan: r.usia_bulan,
          garis_merah_kg: r.garis_merah_kg,
          garis_oranye_kg: r.garis_oranye_kg,
        }));
        const { error: fallbackErr } = await supabase
          .from("ref_kms_line")
          .upsert(baseRecords, { onConflict: "jenis_kelamin,grafik,usia_bulan" });
        if (fallbackErr) {
          console.error("   ⚠️ Gagal upsert ref_kms_line:", fallbackErr.message);
        } else {
          console.log(
            `   ✅ Selesai memperbarui ${baseRecords.length} baris ref_kms_line (kolom inti).`
          );
          console.log(
            "   💡 Petunjuk: Jalankan migrasi supabase/migrations/007_permenkes_2_2020_reference.sql di Supabase SQL Editor untuk menyimpan kolom lengkap -3 SD s.d. +3 SD."
          );
        }
      } else {
        console.error("   ⚠️ Gagal upsert ref_kms_line:", error.message);
      }
    } else {
      console.log(
        `   ✅ Selesai mengimpor ${fullRecords.length} baris ref_kms_line (-3 SD s.d. +3 SD).`
      );
    }
  }

  // --------------------------------------------------------------------------
  // 3b. Seed ref_standar_antropometri & ref_growth_increment (Permenkes 2/2020)
  // --------------------------------------------------------------------------
  const antroCsvPath = path.join(baseDir, "ref", "ref_standar_antropometri.csv");
  if (fs.existsSync(antroCsvPath)) {
    console.log("3b. Mengimpor tabel referensi ref_standar_antropometri.csv (Tabel 1-14 Permenkes 2/2020)...");
    const antroRows = fs
      .readFileSync(antroCsvPath, "utf-8")
      .replace(/\r/g, "")
      .trim()
      .split("\n")
      .slice(1);

    const antroRecords = antroRows
      .map((line) => {
        const p = line.split(",");
        if (p.length < 17) return null;
        return {
          tabel_nomor: parseInt(p[0]!, 10),
          indikator: p[1]!.trim(),
          jenis_kelamin: p[2]!.trim(),
          rentang_usia: p[3]!.trim(),
          cara_ukur: p[4]!.trim(),
          satuan_x: p[5]!.trim(),
          x: parseFloat(p[6]!),
          sd_neg3: parseFloat(p[7]!),
          sd_neg2: parseFloat(p[8]!),
          sd_neg1: parseFloat(p[9]!),
          median: parseFloat(p[10]!),
          sd_pos1: parseFloat(p[11]!),
          sd_pos2: parseFloat(p[12]!),
          sd_pos3: parseFloat(p[13]!),
          l: parseFloat(p[14]!),
          m: parseFloat(p[15]!),
          s: parseFloat(p[16]!),
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);

    let antroMigrationMissing = false;
    for (let i = 0; i < antroRecords.length; i += 200) {
      const chunk = antroRecords.slice(i, i + 200);
      const { error } = await supabase
        .from("ref_standar_antropometri")
        .upsert(chunk, { onConflict: "tabel_nomor,x" });
      if (error) {
        if (error.message.includes("ref_standar_antropometri")) {
          antroMigrationMissing = true;
          break;
        }
        console.error(`   ⚠️ Gagal upsert ref_standar_antropometri chunk ${i}:`, error.message);
      }
    }
    if (antroMigrationMissing) {
      console.log(
        "   💡 Tabel ref_standar_antropometri belum dibuat. Jalankan migrasi supabase/migrations/007_permenkes_2_2020_reference.sql di Supabase SQL Editor lalu ulangi db:seed."
      );
    } else {
      console.log(
        `   ✅ Selesai mengimpor ${antroRecords.length} baris ref_standar_antropometri.`
      );
    }
  }

  const incCsvPath = path.join(baseDir, "ref", "ref_growth_increment.csv");
  if (fs.existsSync(incCsvPath)) {
    console.log("3c. Mengimpor tabel referensi ref_growth_increment.csv (Tabel 17-23 Permenkes 2/2020)...");
    const incRows = fs
      .readFileSync(incCsvPath, "utf-8")
      .replace(/\r/g, "")
      .trim()
      .split("\n")
      .slice(1);

    const incRecords = incRows
      .map((line) => {
        const p = line.split(",");
        if (p.length < 8) return null;
        return {
          tabel_nomor: parseInt(p[0]!, 10),
          indikator: p[1]!.trim(),
          jenis_kelamin: p[2]!.trim(),
          interval_bulan: parseInt(p[3]!, 10),
          usia_awal_bulan: parseInt(p[4]!, 10),
          usia_akhir_bulan: parseInt(p[5]!, 10),
          satuan: p[6]!.trim(),
          minimal_kenaikan: parseFloat(p[7]!),
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);

    const { error } = await supabase.from("ref_growth_increment").upsert(incRecords, {
      onConflict: "indikator,jenis_kelamin,interval_bulan,usia_awal_bulan,usia_akhir_bulan",
    });
    if (error) {
      if (error.message.includes("ref_growth_increment")) {
        console.log(
          "   💡 Tabel ref_growth_increment belum dibuat. Jalankan migrasi supabase/migrations/007_permenkes_2_2020_reference.sql di Supabase SQL Editor lalu ulangi db:seed."
        );
      } else {
        console.error("   ⚠️ Gagal upsert ref_growth_increment:", error.message);
      }
    } else {
      console.log(`   ✅ Selesai mengimpor ${incRecords.length} baris ref_growth_increment.`);
    }
  }

  // --------------------------------------------------------------------------
  // 4. Seed Posyandu (Desa Kerobokan, Buleleng)
  // --------------------------------------------------------------------------
  console.log("4. Membuat data Posyandu uji...");
  const posyanduData = [
    {
      nama: "Posyandu Dalem",
      dusun_banjar: "Banjar Dinas Dalem",
      wilayah_puskesmas: "Puskesmas Sawan I",
    },
    {
      nama: "Posyandu Kloncing",
      dusun_banjar: "Banjar Dinas Kloncing",
      wilayah_puskesmas: "Puskesmas Sawan I",
    },
  ];

  const posyanduList: { id: string; nama: string }[] = [];
  for (const pos of posyanduData) {
    const { data: existing } = await supabase
      .from("posyandu")
      .select("id, nama")
      .eq("nama", pos.nama)
      .maybeSingle();

    if (existing) {
      posyanduList.push(existing);
    } else {
      const { data: created, error } = await supabase
        .from("posyandu")
        .insert(pos)
        .select("id, nama")
        .single();
      if (error) {
        console.error(`   ⚠️ Gagal buat posyandu ${pos.nama}:`, error.message);
      } else if (created) {
        posyanduList.push(created);
      }
    }
  }
  console.log(`   ✅ Posyandu siap: ${posyanduList.map((p) => p.nama).join(", ")}`);

  const posyanduDalem = posyanduList.find((p) => p.nama === "Posyandu Dalem");
  const posyanduKloncing = posyanduList.find((p) => p.nama === "Posyandu Kloncing");

  // --------------------------------------------------------------------------
  // 5. Seed Akun Pengguna Uji (Supabase Auth & public.users)
  // --------------------------------------------------------------------------
  console.log("5. Membuat akun pengguna uji (1 Bidan, 2 Kader, 1 Orang Tua)...");
  const defaultPassword = "PosyanduPlus2026!";

  const usersToSeed = [
    {
      email: "bidan.kerobokan@posyanduplus.local",
      nama: "Bidan Ni Wayan Suratni",
      peran: "bidan" as const,
      posyandu_ditugaskan: null,
    },
    {
      email: "kader.dalem@posyanduplus.local",
      nama: "Kader Ketut Sariani",
      peran: "kader" as const,
      posyandu_ditugaskan: posyanduDalem?.id || null,
    },
    {
      email: "kader.kloncing@posyanduplus.local",
      nama: "Kader Made Sukartini",
      peran: "kader" as const,
      posyandu_ditugaskan: posyanduKloncing?.id || null,
    },
    {
      email: "ortu.rama@posyanduplus.local",
      nama: "I Made Sanjaya (Orang Tua)",
      peran: "orang_tua" as const,
      posyandu_ditugaskan: null,
    },
  ];

  const seededUserIdByEmail = new Map<string, string>();

  for (const u of usersToSeed) {
    // Periksa apakah user sudah ada di Auth
    const { data: listData } = await supabase.auth.admin.listUsers();
    let authUser = listData?.users.find((x) => x.email === u.email);

    if (!authUser) {
      const { data: createdAuth, error: authError } = await supabase.auth.admin.createUser({
        email: u.email,
        password: defaultPassword,
        email_confirm: true,
        user_metadata: { nama: u.nama, peran: u.peran },
      });
      if (authError) {
        hasErrors = true;
        console.error(`   ⚠️ Gagal buat auth user ${u.email}:`, authError.message);
        continue;
      }
      authUser = createdAuth.user;
    }

    if (authUser) {
      const { error: profileError } = await supabase.from("users").upsert({
        id: authUser.id,
        peran: u.peran,
        nama: u.nama,
        email: u.email,
        status_aktif: true,
        posyandu_ditugaskan: u.posyandu_ditugaskan,
      });

      if (profileError) {
        hasErrors = true;
        console.error(`   ⚠️ Gagal upsert profil user ${u.email}:`, profileError.message);
        if (profileError.message.includes("users_peran_check")) {
          console.error(
            "   💡 Petunjuk: Jalankan migrasi supabase/migrations/005_parent_role_and_rls.sql di Supabase SQL Editor terlebih dahulu."
          );
        }
      } else {
        seededUserIdByEmail.set(u.email, authUser.id);
        console.log(`   ✅ User siap: ${u.nama} (${u.email}) [Peran: ${u.peran}]`);
      }
    }
  }

  // --------------------------------------------------------------------------
  // 6. Seed Balita Sintetis (Children)
  // --------------------------------------------------------------------------
  console.log("6. Membuat data balita sintetis...");
  const parentRamaUserId = seededUserIdByEmail.get("ortu.rama@posyanduplus.local") ?? null;

  if (posyanduDalem && posyanduKloncing) {
    const childrenToSeed: Array<{
      nama: string;
      tgl_lahir: string;
      jenis_kelamin: "M" | "F";
      nama_ortu: string;
      parent_user_id: string | null;
      posyandu_id: string;
      banjar: string;
      consent_at: string;
    }> = [
      {
        nama: "I Gede Rama Sanjaya",
        tgl_lahir: "2025-10-15",
        jenis_kelamin: "M",
        nama_ortu: "I Made Sanjaya",
        parent_user_id: parentRamaUserId,
        posyandu_id: posyanduDalem.id,
        banjar: "Banjar Dinas Dalem",
        consent_at: new Date().toISOString(),
      },
      {
        nama: "Ni Kadek Ayu Lestari",
        tgl_lahir: "2025-03-20",
        jenis_kelamin: "F",
        nama_ortu: "Ni Ketut Suartini",
        parent_user_id: null,
        posyandu_id: posyanduDalem.id,
        banjar: "Banjar Dinas Dalem",
        consent_at: new Date().toISOString(),
      },
      {
        nama: "I Komang Aditya Putra",
        tgl_lahir: "2026-02-10",
        jenis_kelamin: "M",
        nama_ortu: "I Wayan Putra",
        parent_user_id: null,
        posyandu_id: posyanduKloncing.id,
        banjar: "Banjar Dinas Kloncing",
        consent_at: new Date().toISOString(),
      },
      {
        nama: "Ni Nyoman Putri Dewi",
        tgl_lahir: "2025-08-05",
        jenis_kelamin: "F",
        nama_ortu: "I Gede Dewi",
        parent_user_id: null,
        posyandu_id: posyanduKloncing.id,
        banjar: "Banjar Dinas Kloncing",
        consent_at: new Date().toISOString(),
      },
    ];

    for (const child of childrenToSeed) {
      const { data: existing } = await supabase
        .from("children")
        .select("id")
        .eq("posyandu_id", child.posyandu_id)
        .eq("nama", child.nama)
        .maybeSingle();

      if (!existing) {
        const { error: insertChildError } = await supabase.from("children").insert(child);
        if (insertChildError) {
          hasErrors = true;
          console.error(`   ⚠️ Gagal tambah balita ${child.nama}:`, insertChildError.message);
          if (insertChildError.message.includes("parent_user_id")) {
            console.error(
              "   💡 Petunjuk: Jalankan migrasi supabase/migrations/005_parent_role_and_rls.sql di Supabase SQL Editor terlebih dahulu."
            );
          }
        }
      } else if (child.parent_user_id) {
        const { error: updateChildError } = await supabase
          .from("children")
          .update({ parent_user_id: child.parent_user_id })
          .eq("id", existing.id);
        if (updateChildError) {
          hasErrors = true;
          console.error(`   ⚠️ Gagal menautkan orang tua untuk ${child.nama}:`, updateChildError.message);
          if (updateChildError.message.includes("parent_user_id")) {
            console.error(
              "   💡 Petunjuk: Jalankan migrasi supabase/migrations/005_parent_role_and_rls.sql di Supabase SQL Editor terlebih dahulu."
            );
          }
        }
      }
    }
    if (!hasErrors) {
      console.log(`   ✅ Selesai membuat ${childrenToSeed.length} balita sintetis.`);
    }
  }

  if (hasErrors) {
    console.error("\n❌ Seeding selesai dengan galat. Perbaiki galat di atas lalu jalankan ulang npm run db:seed.");
    process.exit(1);
  }

  console.log("\n🎉 Seeding selesai dengan sukses!");
  console.log(`Kredensial login akun uji (Password: ${defaultPassword}):`);
  console.log("- Bidan    : bidan.kerobokan@posyanduplus.local (Seluruh Posyandu)");
  console.log("- Kader A  : kader.dalem@posyanduplus.local (Posyandu Dalem)");
  console.log("- Kader B  : kader.kloncing@posyanduplus.local (Posyandu Kloncing)");
  console.log("- Orang Tua: ortu.rama@posyanduplus.local (Read-Only: I Gede Rama Sanjaya)");
}

seed().catch((err) => {
  console.error("❌ Terjadi kesalahan fatal saat seeding:", err);
  process.exit(1);
});
