-- ==============================================================================
-- SQL Migration: Menambahkan kolom edit_history untuk Audit Trail Revisi
-- dan Inisialisasi Kolom & Konfigurasi app_settings
-- Eksekusi script ini di Supabase SQL Editor Anda
-- ==============================================================================

-- 1. Tambahkan kolom edit_history (JSONB) ke seluruh tabel tahap inventaris jika belum ada
ALTER TABLE IF EXISTS public.inventory ADD COLUMN IF NOT EXISTS edit_history JSONB DEFAULT '[]'::jsonb;
ALTER TABLE IF EXISTS public.inventory2 ADD COLUMN IF NOT EXISTS edit_history JSONB DEFAULT '[]'::jsonb;
ALTER TABLE IF EXISTS public.inventory3 ADD COLUMN IF NOT EXISTS edit_history JSONB DEFAULT '[]'::jsonb;
ALTER TABLE IF EXISTS public.inventory4 ADD COLUMN IF NOT EXISTS edit_history JSONB DEFAULT '[]'::jsonb;
ALTER TABLE IF EXISTS public.inventory5 ADD COLUMN IF NOT EXISTS edit_history JSONB DEFAULT '[]'::jsonb;

-- 2. Pastikan tabel app_settings ada dan tipe kolom id adalah TEXT (bukan BIGINT)
CREATE TABLE IF NOT EXISTS public.app_settings (
    id TEXT PRIMARY KEY
);

-- Ubah tipe id ke TEXT jika tabel sebelumnya dibuat dengan tipe BIGINT / integer
ALTER TABLE IF EXISTS public.app_settings ALTER COLUMN id TYPE TEXT;

-- Tambahkan kolom settings, updated_at, dan updated_by ke app_settings jika belum ada
ALTER TABLE IF EXISTS public.app_settings ADD COLUMN IF NOT EXISTS settings JSONB DEFAULT '{}'::jsonb;
ALTER TABLE IF EXISTS public.app_settings ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE IF EXISTS public.app_settings ADD COLUMN IF NOT EXISTS updated_by TEXT;

-- 3. Inisialisasi pengaturan default monitoring duplikat SKU jika belum ada
INSERT INTO public.app_settings (id, settings, updated_by)
VALUES (
    'duplicate_sku_config',
    '{"stages": ["inventory"]}'::jsonb,
    'system'
)
ON CONFLICT (id) DO NOTHING;

-- 4. Enable RLS Policy untuk app_settings jika diperlukan
ALTER TABLE IF EXISTS public.app_settings ENABLE ROW LEVEL SECURITY;

DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'app_settings' AND policyname = 'Allow public read access on app_settings'
    ) THEN
        CREATE POLICY "Allow public read access on app_settings" 
        ON public.app_settings FOR SELECT 
        USING (true);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'app_settings' AND policyname = 'Allow all write access on app_settings'
    ) THEN
        CREATE POLICY "Allow all write access on app_settings" 
        ON public.app_settings FOR ALL 
        USING (true);
    END IF;
END $$;
