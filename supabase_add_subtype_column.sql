-- ==============================================================================
-- SQL Migration: Menambahkan kolom sub_type (Kemasan / Sub-Rak / Tipe Bebas)
-- Eksekusi script ini di Supabase SQL Editor Anda
-- ==============================================================================

-- 1. Tambahkan kolom sub_type ke seluruh tabel tahap inventaris jika belum ada
ALTER TABLE IF EXISTS public.inventory ADD COLUMN IF NOT EXISTS sub_type TEXT;
ALTER TABLE IF EXISTS public.inventory2 ADD COLUMN IF NOT EXISTS sub_type TEXT;
ALTER TABLE IF EXISTS public.inventory3 ADD COLUMN IF NOT EXISTS sub_type TEXT;
ALTER TABLE IF EXISTS public.inventory4 ADD COLUMN IF NOT EXISTS sub_type TEXT;
ALTER TABLE IF EXISTS public.inventory5 ADD COLUMN IF NOT EXISTS sub_type TEXT;

-- 2. Tambahkan kolom sub_type ke Master All dan Scan Verifications
ALTER TABLE IF EXISTS public.sku_all_master_new ADD COLUMN IF NOT EXISTS sub_type TEXT;
ALTER TABLE IF EXISTS public.scan_verifications ADD COLUMN IF NOT EXISTS sub_type TEXT;

-- 3. (Opsional) Tambahkan Index untuk mempercepat filter data berdasarkan sub_type
CREATE INDEX IF NOT EXISTS idx_inventory_sub_type ON public.inventory(sub_type);
CREATE INDEX IF NOT EXISTS idx_inventory2_sub_type ON public.inventory2(sub_type);
CREATE INDEX IF NOT EXISTS idx_inventory3_sub_type ON public.inventory3(sub_type);
CREATE INDEX IF NOT EXISTS idx_inventory4_sub_type ON public.inventory4(sub_type);
CREATE INDEX IF NOT EXISTS idx_inventory5_sub_type ON public.inventory5(sub_type);
CREATE INDEX IF NOT EXISTS idx_scan_verifications_sub_type ON public.scan_verifications(sub_type);
