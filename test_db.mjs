import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://tglaiqejgqdwrayzhlro.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRnbGFpcWVqZ3Fkd3JheXpobHJvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYzOTU5MzYsImV4cCI6MjA5MTk3MTkzNn0.C1luxYMZ55AkiIGIFbBKQj8EmKyJGLmk2FPNNSxVYZM';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

async function check() {
  console.log('Checking sample data...');
  let { data, error } = await supabase.from('racks_master').select('*').limit(5);
  console.log('Racks sample:', data, error);
}

check();
