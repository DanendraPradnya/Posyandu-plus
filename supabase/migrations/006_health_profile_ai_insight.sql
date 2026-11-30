-- ==============================================================================
-- Migrasi 006: Kolom Insight AI pada Tabel Health Profiles
-- Menyimpan hasil analisis & insight terstruktur dari LLM (atau fallback standar)
-- tanpa mengubah perhitungan klinis deterministik Z-Score dan aturan R1-R8.
-- ==============================================================================

ALTER TABLE public.health_profiles
    ADD COLUMN ai_insight JSONB;
