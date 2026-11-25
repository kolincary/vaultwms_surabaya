-- Table for SKU New
CREATE TABLE IF NOT EXISTS public.sku_new (
  id TEXT PRIMARY KEY,
  sku TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Enable RLS
ALTER TABLE public.sku_new ENABLE ROW LEVEL SECURITY;

-- Create policy for all access (since this is internal)
CREATE POLICY "Enable read access for all users" ON public.sku_new FOR SELECT USING (true);
CREATE POLICY "Enable insert access for all users" ON public.sku_new FOR INSERT WITH CHECK (true);
CREATE POLICY "Enable update access for all users" ON public.sku_new FOR UPDATE USING (true);
CREATE POLICY "Enable delete access for all users" ON public.sku_new FOR DELETE USING (true);
