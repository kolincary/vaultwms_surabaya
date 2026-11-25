import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://tglaiqejgqdwrayzhlro.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRnbGFpcWVqZ3Fkd3JheXpobHJvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYzOTU5MzYsImV4cCI6MjA5MTk3MTkzNn0.C1luxYMZ55AkiIGIFbBKQj8EmKyJGLmk2FPNNSxVYZM';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

async function check() {
  console.log('Testing insert on inventory...');
  const { data, error } = await supabase.from('inventory').upsert({
    shelf_id: 'TEST-01-01',
    sku: 'TEST-SKU',
    qty: 1,
    user_email: 'test@example.com'
  }, { onConflict: 'shelf_id' });
  
  console.log('Result:', data, error);
}

check();
