import { supabase } from "@/integrations/supabase/client";
import { aujourdhui } from "@/lib/dates";

/** Ajoute un commerce en fin de tournée du jour. Ne touche pas aux arrêts déjà présents. */
export async function ajouterALaTournee(
  commercialId: number,
  prospectId: number,
): Promise<string | null> {
  const jour = aujourdhui();
  const { data, error } = await supabase
    .from("tournee_etapes")
    .select("ordre,prospect_id")
    .eq("commercial_id", commercialId)
    .eq("jour", jour);
  if (error) return error.message;
  const lignes = (data ?? []) as { ordre: number; prospect_id: number }[];
  if (lignes.some((l) => l.prospect_id === prospectId)) return null;
  const ordre = lignes.reduce((m, l) => Math.max(m, l.ordre), 0) + 1;
  const r = await supabase
    .from("tournee_etapes")
    .insert({ commercial_id: commercialId, jour, prospect_id: prospectId, ordre, reporte: false });
  return r.error ? r.error.message : null;
}
