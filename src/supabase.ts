import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Null når appen er bygget uten Supabase-oppsett. Da kjører den bare lokalt. */
export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null;
