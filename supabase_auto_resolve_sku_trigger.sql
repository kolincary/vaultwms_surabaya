-- ==============================================================================
-- SQL Migration: Auto-Resolve Numeric SKU to Real SKU Description
-- Eksekusi script ini di Supabase SQL Editor Anda
-- ==============================================================================

-- 1. Buat fungsi trigger untuk otomatis mengganti angka ID menjadi Kode SKU asli
CREATE OR REPLACE FUNCTION public.auto_resolve_numeric_sku()
RETURNS TRIGGER AS $$
DECLARE
    v_real_sku TEXT;
BEGIN
    -- Jika nilai sku hanya berupa angka (misal: "1402", "1415")
    IF NEW.sku IS NOT NULL AND NEW.sku ~ '^[0-9]+$' THEN
        SELECT description INTO v_real_sku 
        FROM public.sku_master 
        WHERE sku_code = TRIM(NEW.sku)
        LIMIT 1;
        
        -- Jika ditemukan deskripsi SKU, gunakan deskripsi tersebut sebagai SKU
        IF v_real_sku IS NOT NULL AND TRIM(v_real_sku) <> '' THEN
            NEW.sku := TRIM(v_real_sku);
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 2. Pasang trigger ke seluruh tabel inventaris (inventory, inventory2 s/d inventory5)
DROP TRIGGER IF EXISTS trg_auto_resolve_sku_inv1 ON public.inventory;
CREATE TRIGGER trg_auto_resolve_sku_inv1
BEFORE INSERT OR UPDATE ON public.inventory
FOR EACH ROW EXECUTE FUNCTION public.auto_resolve_numeric_sku();

DROP TRIGGER IF EXISTS trg_auto_resolve_sku_inv2 ON public.inventory2;
CREATE TRIGGER trg_auto_resolve_sku_inv2
BEFORE INSERT OR UPDATE ON public.inventory2
FOR EACH ROW EXECUTE FUNCTION public.auto_resolve_numeric_sku();

DROP TRIGGER IF EXISTS trg_auto_resolve_sku_inv3 ON public.inventory3;
CREATE TRIGGER trg_auto_resolve_sku_inv3
BEFORE INSERT OR UPDATE ON public.inventory3
FOR EACH ROW EXECUTE FUNCTION public.auto_resolve_numeric_sku();

DROP TRIGGER IF EXISTS trg_auto_resolve_sku_inv4 ON public.inventory4;
CREATE TRIGGER trg_auto_resolve_sku_inv4
BEFORE INSERT OR UPDATE ON public.inventory4
FOR EACH ROW EXECUTE FUNCTION public.auto_resolve_numeric_sku();

DROP TRIGGER IF EXISTS trg_auto_resolve_sku_inv5 ON public.inventory5;
CREATE TRIGGER trg_auto_resolve_sku_inv5
BEFORE INSERT OR UPDATE ON public.inventory5
FOR EACH ROW EXECUTE FUNCTION public.auto_resolve_numeric_sku();

-- 3. Update data yang mungkin masih tersisa berupa angka menjadi Nama SKU asli
UPDATE public.inventory inv
SET sku = sm.description
FROM public.sku_master sm
WHERE inv.sku ~ '^[0-9]+$' AND sm.sku_code = TRIM(inv.sku) AND sm.description IS NOT NULL AND TRIM(sm.description) <> '';

