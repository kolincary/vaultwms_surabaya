-- =============================================
-- MIGRATION: Tambah kolom rack_status ke scan_verifications
-- Jalankan SQL ini di Supabase SQL Editor
-- =============================================

-- 1. Tambah kolom rack_status dengan default 'ASSIGNED'
-- Data lama yang sudah ada otomatis akan ter-set 'ASSIGNED'
ALTER TABLE public.scan_verifications 
ADD COLUMN IF NOT EXISTS rack_status TEXT DEFAULT 'ASSIGNED';

-- 2. Buat index untuk filter cepat berdasarkan rack_status
-- Berguna nanti saat gudang baru jadi dan Anda perlu filter:
-- SELECT * FROM scan_verifications WHERE rack_status = 'BELUM_ADA_RAK'
CREATE INDEX IF NOT EXISTS idx_scan_verifications_rack_status 
ON public.scan_verifications(rack_status);

-- 3. Update constraint (opsional, untuk validasi di database level)
-- Memastikan hanya nilai valid yang bisa masuk
-- Jika ingin constraint lebih ketat, uncomment baris berikut:
-- ALTER TABLE public.scan_verifications 
-- ADD CONSTRAINT chk_rack_status 
-- CHECK (rack_status IN ('ASSIGNED', 'BARANG_BARU', 'BELUM_ADA_RAK'));

-- 4. Ubah shelf_id menjadi nullable (karena barang baru/belum ada rak tidak punya shelf_id)
ALTER TABLE public.scan_verifications 
ALTER COLUMN shelf_id DROP NOT NULL;

-- =============================================
-- CATATAN:
-- Nilai yang mungkin untuk rack_status:
--   'ASSIGNED'      = Barang sudah punya rak (shelf_id terisi)
--   'BARANG_BARU'   = Barang baru, belum ada rak
--   'BELUM_ADA_RAK' = Menunggu gudang baru jadi
--
-- Query berguna nanti:
--   Filter barang yang butuh rak:
--     SELECT * FROM scan_verifications WHERE rack_status = 'BELUM_ADA_RAK';
--   Filter barang baru:
--     SELECT * FROM scan_verifications WHERE rack_status = 'BARANG_BARU';
-- =============================================
