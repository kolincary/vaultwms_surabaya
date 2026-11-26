-- Skrip Migrasi Supabase: Tabel Antrean Cetak SKU & Riwayat Cetak
-- File: supabase_print_sku_queue.sql

-- 1. Tabel Antrean Cetak SKU Aktif
CREATE TABLE IF NOT EXISTS public.print_queue (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shelf_id TEXT NOT NULL,
    sku TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now(),
    created_by TEXT
);

-- 2. Tabel Riwayat Cetak (History Sesi)
CREATE TABLE IF NOT EXISTS public.print_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT,
    total_items INTEGER DEFAULT 0,
    items JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ DEFAULT now(),
    created_by TEXT
);

-- 3. Indeks untuk Performa Query
CREATE INDEX IF NOT EXISTS idx_print_queue_created_at ON public.print_queue (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_print_history_created_at ON public.print_history (created_at DESC);

-- 4. Keamanan & Hak Akses (Row Level Security)
ALTER TABLE public.print_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.print_history ENABLE ROW LEVEL SECURITY;

DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'print_queue' AND policyname = 'Allow all on print_queue'
    ) THEN
        CREATE POLICY "Allow all on print_queue" ON public.print_queue FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'print_history' AND policyname = 'Allow all on print_history'
    ) THEN
        CREATE POLICY "Allow all on print_history" ON public.print_history FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
    END IF;
END $$;

GRANT ALL ON public.print_queue TO anon, authenticated;
GRANT ALL ON public.print_history TO anon, authenticated;

-- 5. Kueri Tambahan Opsional (Jika ingin menyalin langsung data tahap 1 ke antrean cetak via SQL Editor):
-- INSERT INTO public.print_queue (shelf_id, sku, created_by, created_at)
-- SELECT shelf_id, sku, COALESCE(user_email, 'staf'), created_at FROM public.inventory;
