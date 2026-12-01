-- ==============================================================================
-- Migrasi 006: Garis Standar Deviasi Lengkap KMS & Tabel Standar Antropometri
-- Acuan: Permenkes RI Nomor 2 Tahun 2020 (Tabel 1-14 & Tabel 17-23) & PRD Posyandu+ v2.2
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. PERLUAS TABEL ref_kms_line DENGAN TITIK GARIS STANDAR DEVIASI (-3 SD s.d. +3 SD)
--    Menyimpan posisi kurva BB/U 0-2 tahun (0-24 bln) & 2-5 tahun (25-60 bln).
-- ------------------------------------------------------------------------------
ALTER TABLE public.ref_kms_line ADD COLUMN sd_neg3_kg NUMERIC;
ALTER TABLE public.ref_kms_line ADD COLUMN sd_neg2_kg NUMERIC;
ALTER TABLE public.ref_kms_line ADD COLUMN sd_neg1_kg NUMERIC;
ALTER TABLE public.ref_kms_line ADD COLUMN median_kg NUMERIC;
ALTER TABLE public.ref_kms_line ADD COLUMN sd_pos1_kg NUMERIC;
ALTER TABLE public.ref_kms_line ADD COLUMN sd_pos2_kg NUMERIC;
ALTER TABLE public.ref_kms_line ADD COLUMN sd_pos3_kg NUMERIC;

-- ------------------------------------------------------------------------------
-- 2. TABEL REFERENSI STANDAR ANTROPOMETRI ANAK 0-60 BULAN (TABEL 1 s.d. TABEL 14)
--    Menyimpan ambang batas resmi Permenkes No. 2 Tahun 2020 untuk indeks
--    BB/U, PB/U, TB/U, BB/PB (per 0,5 cm), BB/TB (per 0,5 cm), dan IMT/U (0-24 & 24-60 bln).
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ref_standar_antropometri (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tabel_nomor INT NOT NULL CHECK (tabel_nomor BETWEEN 1 AND 14),
    indikator TEXT NOT NULL CHECK (indikator IN ('BB/U', 'PB/U', 'TB/U', 'BB/PB', 'BB/TB', 'IMT/U')),
    jenis_kelamin TEXT NOT NULL CHECK (jenis_kelamin IN ('M', 'F')),
    rentang_usia TEXT NOT NULL CHECK (rentang_usia IN ('0-60', '0-24', '24-60')),
    cara_ukur TEXT NOT NULL CHECK (cara_ukur IN ('standar_usia', 'berbaring', 'berdiri')),
    satuan_x TEXT NOT NULL CHECK (satuan_x IN ('bulan', 'cm')),
    x NUMERIC NOT NULL,
    sd_neg3 NUMERIC NOT NULL,
    sd_neg2 NUMERIC NOT NULL,
    sd_neg1 NUMERIC NOT NULL,
    median NUMERIC NOT NULL,
    sd_pos1 NUMERIC NOT NULL,
    sd_pos2 NUMERIC NOT NULL,
    sd_pos3 NUMERIC NOT NULL,
    l NUMERIC NOT NULL,
    m NUMERIC NOT NULL,
    s NUMERIC NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_ref_standar_antropometri UNIQUE (tabel_nomor, x)
);

CREATE INDEX IF NOT EXISTS idx_ref_standar_antropometri_lookup
    ON public.ref_standar_antropometri (indikator, jenis_kelamin, rentang_usia, x);

-- ------------------------------------------------------------------------------
-- 3. TABEL REFERENSI KENAIKAN PERTUMBUHAN USIA 0-24 BULAN (TABEL 17 s.d. TABEL 23)
--    Weight Increment (interval 3, 4, 6 bln) & Length/Height Increment (interval 2, 3, 4, 6 bln).
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ref_growth_increment (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tabel_nomor INT NOT NULL CHECK (tabel_nomor BETWEEN 17 AND 23),
    indikator TEXT NOT NULL CHECK (indikator IN ('weight_increment', 'length_increment')),
    jenis_kelamin TEXT NOT NULL CHECK (jenis_kelamin IN ('M', 'F')),
    interval_bulan INT NOT NULL CHECK (interval_bulan IN (2, 3, 4, 6)),
    usia_awal_bulan INT NOT NULL CHECK (usia_awal_bulan BETWEEN 0 AND 22),
    usia_akhir_bulan INT NOT NULL CHECK (usia_akhir_bulan BETWEEN 2 AND 24),
    satuan TEXT NOT NULL CHECK (satuan IN ('gram', 'cm')),
    minimal_kenaikan NUMERIC NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_ref_growth_increment UNIQUE (indikator, jenis_kelamin, interval_bulan, usia_awal_bulan, usia_akhir_bulan)
);

-- ------------------------------------------------------------------------------
-- 4. KEBIJAKAN ROW-LEVEL SECURITY (READ-ONLY UNTUK PENGGUNA AKTIF)
-- ------------------------------------------------------------------------------
ALTER TABLE public.ref_standar_antropometri ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ref_growth_increment ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ref_standar_antropometri_read_active_users" ON public.ref_standar_antropometri;
CREATE POLICY "ref_standar_antropometri_read_active_users"
    ON public.ref_standar_antropometri FOR SELECT
    TO authenticated
    USING (public.current_user_is_active() = true);

DROP POLICY IF EXISTS "ref_growth_increment_read_active_users" ON public.ref_growth_increment;
CREATE POLICY "ref_growth_increment_read_active_users"
    ON public.ref_growth_increment FOR SELECT
    TO authenticated
    USING (public.current_user_is_active() = true);
