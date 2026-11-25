-- File ini bisa Anda eksekusi di SQL Editor Supabase Anda

CREATE TABLE IF NOT EXISTS public.scan_verifications (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    sku TEXT NOT NULL,
    shelf_id TEXT,  -- Nullable: kosong jika barang baru atau belum ada rak
    user_email TEXT NOT NULL,
    rack_status TEXT DEFAULT 'ASSIGNED',  -- ASSIGNED, BARANG_BARU, BELUM_ADA_RAK
    scanned_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- Enable RLS
ALTER TABLE public.scan_verifications ENABLE ROW LEVEL SECURITY;

-- Drop existing policies
DROP POLICY IF EXISTS "Allow public users to read verifications" ON public.scan_verifications;
DROP POLICY IF EXISTS "Allow public users to insert verifications" ON public.scan_verifications;
DROP POLICY IF EXISTS "Allow anon read verifications" ON public.scan_verifications;
DROP POLICY IF EXISTS "Allow authenticated read verifications" ON public.scan_verifications;

-- Allow ANON users to read
CREATE POLICY "Allow anon read verifications" 
ON public.scan_verifications FOR SELECT 
TO anon 
USING (true);

-- Allow AUTHENTICATED users to read
CREATE POLICY "Allow authenticated read verifications" 
ON public.scan_verifications FOR SELECT 
TO authenticated 
USING (true);

-- Allow ANON users to insert
CREATE POLICY "Allow anon insert verifications" 
ON public.scan_verifications FOR INSERT 
TO anon 
WITH CHECK (true);

-- Allow AUTHENTICATED users to insert
CREATE POLICY "Allow authenticated insert verifications" 
ON public.scan_verifications FOR INSERT 
TO authenticated 
WITH CHECK (true);

-- Index untuk filter rack_status
CREATE INDEX IF NOT EXISTS idx_scan_verifications_rack_status 
ON public.scan_verifications(rack_status);
