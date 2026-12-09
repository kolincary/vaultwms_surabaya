-- ==============================================================================
-- SQL Migration: Tahap Tujuan Pemetaan Aktif (active_mapping_stage)
-- Membuat baris pengaturan tahap aktif, kolom audit, dan policy RLS.
-- Script ini idempotent, aman dijalankan berulang kali di Supabase SQL Editor.
-- ==============================================================================

-- 1. Pastikan tabel app_settings dan kolom pendukungnya tersedia
CREATE TABLE IF NOT EXISTS public.app_settings (
    id TEXT PRIMARY KEY
);

ALTER TABLE IF EXISTS public.app_settings ALTER COLUMN id TYPE TEXT;
ALTER TABLE IF EXISTS public.app_settings ADD COLUMN IF NOT EXISTS settings JSONB DEFAULT '{}'::jsonb;
ALTER TABLE IF EXISTS public.app_settings ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE IF EXISTS public.app_settings ADD COLUMN IF NOT EXISTS updated_by TEXT;

-- 2. Seed tahap aktif default: Tahap 1 (tabel inventory)
--    DO NOTHING agar perubahan admin yang sudah berjalan tidak tertimpa.
INSERT INTO public.app_settings (id, settings, updated_at, updated_by)
VALUES (
    'active_mapping_stage',
    '{"stage": "inventory", "updated_at": null, "updated_by": "system"}'::jsonb,
    NOW(),
    'system'
)
ON CONFLICT (id) DO NOTHING;

-- 3. Lengkapi struktur settings bila baris sudah ada namun belum valid
UPDATE public.app_settings
SET settings = jsonb_set(
        COALESCE(settings, '{}'::jsonb),
        '{stage}',
        to_jsonb(
            CASE
                WHEN COALESCE(settings ->> 'stage', '') IN ('inventory', 'inventory2', 'inventory3', 'inventory4', 'inventory5')
                    THEN settings ->> 'stage'
                ELSE 'inventory'
            END
        ),
        true
    )
WHERE id = 'active_mapping_stage';

UPDATE public.app_settings
SET updated_at = COALESCE(updated_at, NOW()),
    updated_by = COALESCE(updated_by, 'system')
WHERE id = 'active_mapping_stage';

-- 4. Policy RLS untuk app_settings (dibaca semua user, ditulis admin)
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

-- 5. Pastikan activity_logs siap menampung riwayat perubahan tahap
CREATE TABLE IF NOT EXISTS public.activity_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    user_email TEXT,
    action_type TEXT,
    table_name TEXT,
    record_id TEXT,
    old_data JSONB,
    new_data JSONB
);

ALTER TABLE IF EXISTS public.activity_logs ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE IF EXISTS public.activity_logs ADD COLUMN IF NOT EXISTS user_email TEXT;
ALTER TABLE IF EXISTS public.activity_logs ADD COLUMN IF NOT EXISTS action_type TEXT;
ALTER TABLE IF EXISTS public.activity_logs ADD COLUMN IF NOT EXISTS table_name TEXT;
ALTER TABLE IF EXISTS public.activity_logs ADD COLUMN IF NOT EXISTS record_id TEXT;
ALTER TABLE IF EXISTS public.activity_logs ADD COLUMN IF NOT EXISTS old_data JSONB;
ALTER TABLE IF EXISTS public.activity_logs ADD COLUMN IF NOT EXISTS new_data JSONB;

CREATE INDEX IF NOT EXISTS activity_logs_action_type_created_at_idx
    ON public.activity_logs (action_type, created_at DESC);

-- 6. Verifikasi hasil
SELECT id, settings, updated_at, updated_by
FROM public.app_settings
WHERE id = 'active_mapping_stage';
