import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('Supabase URL or Anon Key is missing. Check your .env file.');
}

export const supabase = createClient(supabaseUrl || '', supabaseAnonKey || '');

// Database Types (simplified)
export interface InventoryItem {
  id: string;
  shelf_id: string;
  sku: string;
  qty: number;
  user_email: string;
  sub_type?: string;
  created_at: string;
}

export interface SKUMaster {
  sku_code: string;
  description: string;
}

export interface RackMaster {
  rack_code: string;
  area: string;
  column: string;
  level: string;
}
