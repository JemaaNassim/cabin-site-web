import { createClient } from "@supabase/supabase-js";

export const supabaseUrl = "https://xcjtmlvlbkrqhxvrdtcm.supabase.co";
const supabaseKey = "sb_publishable_9X16Gej59xJaB0jTRAIzgQ_vLKZCC78";
const supabase = createClient(supabaseUrl, supabaseKey);

export default supabase;
