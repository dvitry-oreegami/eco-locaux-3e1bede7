import { createClient } from "@supabase/supabase-js";

// Projet Supabase « ecolocaux ». La clé « publishable » est publique par conception :
// la sécurité repose sur les règles d'accès (RLS) de la base. Ne jamais mettre ici la clé
// « service role » ni aucun secret : ce dépôt est lisible par tout le monde.
export const SUPABASE_URL =
  import.meta.env["VITE_SUPABASE_URL"] ?? "https://aaigbivobxmeqmzkcfgf.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY =
  import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ??
  "sb_publishable_RWMsR-P5bVD441NjAaxz3g_oforgHIZ";

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});
