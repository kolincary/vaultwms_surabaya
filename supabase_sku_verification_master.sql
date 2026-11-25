-- File ini bisa Anda eksekusi di SQL Editor Supabase Anda

CREATE TABLE IF NOT EXISTS public.sku_verification_master (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    sku TEXT NOT NULL UNIQUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- Enable RLS
ALTER TABLE public.sku_verification_master ENABLE ROW LEVEL SECURITY;

-- Drop existing policies (aman jika sudah ada)
DROP POLICY IF EXISTS "Allow public users to read sku_verification_master" ON public.sku_verification_master;
DROP POLICY IF EXISTS "Allow public users to insert sku_verification_master" ON public.sku_verification_master;
DROP POLICY IF EXISTS "Allow anon read sku_verification_master" ON public.sku_verification_master;
DROP POLICY IF EXISTS "Allow authenticated read sku_verification_master" ON public.sku_verification_master;

-- Allow ANON users to read (untuk akses tanpa login / Supabase anon key)
CREATE POLICY "Allow anon read sku_verification_master" 
ON public.sku_verification_master FOR SELECT 
TO anon 
USING (true);

-- Allow AUTHENTICATED users to read (untuk akses setelah login)
CREATE POLICY "Allow authenticated read sku_verification_master" 
ON public.sku_verification_master FOR SELECT 
TO authenticated 
USING (true);

-- Allow AUTHENTICATED users to INSERT
CREATE POLICY "Allow authenticated insert sku_verification_master" 
ON public.sku_verification_master FOR INSERT 
TO authenticated 
WITH CHECK (true);

-- Allow ANON users to INSERT (jika diperlukan)
CREATE POLICY "Allow anon insert sku_verification_master" 
ON public.sku_verification_master FOR INSERT 
TO anon 
WITH CHECK (true);
