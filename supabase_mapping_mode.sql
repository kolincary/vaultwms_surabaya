-- ============================================================
-- MODE PEMETAAN: MANUAL vs OTOMATIS (ID & RAK BERGULIR)
-- Jalankan sekali di Supabase SQL Editor (aman dijalankan berulang).
-- ============================================================

-- 1) Baris pengaturan mode pemetaan (dibaca real-time oleh dashboard operator)
INSERT INTO public.app_settings (id, settings)
VALUES (
  'mapping_mode',
  '{
     "mode": "manual",
     "auto": {
       "prefix": "A1",
       "start": 1,
       "max": 3000,
       "pad": 2,
       "prefixes": ["A1", "A2", "A3", "A4", "A5"]
     }
   }'::jsonb
)
ON CONFLICT (id) DO NOTHING;

-- 2) Lengkapi struktur bila baris sudah ada tetapi konfigurasi otomatis belum lengkap
UPDATE public.app_settings
SET settings = jsonb_set(
      jsonb_set(
        jsonb_set(
          jsonb_set(
            jsonb_set(
              COALESCE(settings, '{}'::jsonb),
              '{mode}',
              COALESCE(settings->'mode', '"manual"'::jsonb)
            ),
            '{auto}',
            COALESCE(settings->'auto', '{}'::jsonb)
          ),
          '{auto,prefix}',
          COALESCE(settings->'auto'->'prefix', '"A1"'::jsonb)
        ),
        '{auto,start}',
        COALESCE(settings->'auto'->'start', '1'::jsonb)
      ),
      '{auto,max}',
      COALESCE(settings->'auto'->'max', '3000'::jsonb)
    )
WHERE id = 'mapping_mode';

-- 2b) Naikkan batas rak lama (mis. 30 / 50 / 71) ke 3000 supaya operator tidak kena "RAK PENUH"
--     karena jumlah rak terpakai sudah melebihi batas lama. Aman dijalankan berulang.
UPDATE public.app_settings
SET settings = jsonb_set(settings, '{auto,max}', '3000'::jsonb)
WHERE id = 'mapping_mode'
  AND COALESCE(settings->'auto'->>'max', '') ~ '^[0-9]+$'
  AND (settings->'auto'->>'max')::int < 3000;

UPDATE public.app_settings
SET settings = jsonb_set(
      jsonb_set(
        settings,
        '{auto,pad}',
        COALESCE(settings->'auto'->'pad', '2'::jsonb)
      ),
      '{auto,prefixes}',
      COALESCE(settings->'auto'->'prefixes', '["A1","A2","A3","A4","A5"]'::jsonb)
    )
WHERE id = 'mapping_mode';

-- 3) Verifikasi
SELECT id, settings
FROM public.app_settings
WHERE id = 'mapping_mode';
