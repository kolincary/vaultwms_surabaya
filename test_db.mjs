import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://zbwathbjhiglsorotuge.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inpid2F0aGJqaGlnbHNvcm90dWdlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU5OTAwMzAsImV4cCI6MjExMTU2NjAzMH0.XfVgVD0NAT4T0AxBnzDcmMt6HkNgg8Rb-AouB1aVvvU';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

async function check() {
  console.log('Checking sample data...');
  let { data, error } = await supabase.from('racks_master').select('*').limit(5);
  console.log('Racks sample:', data, error);
}

check();
