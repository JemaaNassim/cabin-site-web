import { createClient } from "@supabase/supabase-js";

export const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    "VITE_SUPABASE_URL et VITE_SUPABASE_PUBLISHABLE_KEY sont requis (voir .env.example)."
  );
}

const supabase = createClient(supabaseUrl, supabaseKey);

export default supabase;
