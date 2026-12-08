import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { aujourdhui, dateParis, debutMois, veille } from "@/lib/dates";

/** Issues qui comptent dans l'objectif du mois. « Absent » et « Interrompue » n'y comptent pas. */
export const ISSUES_COMPTEES = ["Reçu", "Repassez", "Refus avec motif"];

export type Etape = {
  prospect_id: number;
  ordre: number;
  reporte: boolean | null;
  prospects: {
    enseigne: string | null;
    adresse: string | null;
    metiers: { metier: string | null } | null;
  } | null;
};

export type Demande = {
  id: number;
  enseigne: string | null;
  metier: string | null;
  commune_saisie: string | null;
  recue_le: string | null;
};

export type Action = {
  id: number;
  action: string | null;
  type: string | null;
  date_action: string | null;
};

export type Journee = {
  jour: string;
  objectifMois: number | null;
  vusMois: number;
  vusJour: number;
  visitesDemandees: number | null;
  demandes: Demande[];
  etapes: Etape[];
  actions: Action[];
};

function verifier<T>(r: { data: T | null; error: { message: string } | null }): T | null {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

export function useJournee() {
  const { profil } = useAuth();
  const moi = profil?.id;
  return useQuery({
    queryKey: ["journee", moi],
    enabled: moi != null,
    queryFn: async (): Promise<Journee> => {
      const id = moi as number;
      const jour = aujourdhui();
      const mois = debutMois(jour);
      const [obj, vis, dem, tour, act, dmd] = await Promise.all([
        supabase
          .from("objectifs_prospection")
          .select("visites")
          .eq("commercial_id", id)
          .eq("mois", mois)
          .maybeSingle(),
        supabase
          .from("visites")
          .select("issue,fin_reelle")
          .eq("commercial_id", id)
          .not("issue", "is", null)
          .gte("fin_reelle", `${veille(mois)}T00:00:00Z`),
        supabase
          .from("demandes_entrantes")
          .select("id,enseigne,metier,commune_saisie,recue_le")
          .eq("commercial_alerte_id", id)
          .is("traitement", null)
          .order("recue_le", { ascending: false })
          .limit(20),
        supabase
          .from("tournee_etapes")
          .select("prospect_id,ordre,reporte,prospects(enseigne,adresse,metiers(metier))")
          .eq("commercial_id", id)
          .eq("jour", jour)
          .order("ordre"),
        supabase
          .from("actions_jour")
          .select("id,action,type,date_action")
          .eq("commercial_id", id)
          .eq("statut", "À faire")
          .lte("date_action", jour)
          .order("ordre"),
        supabase
          .from("visites_demandees")
          .select("nombre")
          .eq("commercial_id", id)
          .eq("jour", jour)
          .maybeSingle(),
      ]);
      const visites = (verifier(vis) ?? []) as { issue: string; fin_reelle: string }[];
      const comptees = visites.filter(
        (v) => ISSUES_COMPTEES.includes(v.issue) && dateParis(v.fin_reelle) >= mois,
      );
      return {
        jour,
        objectifMois: (verifier(obj) as { visites: number } | null)?.visites ?? null,
        vusMois: comptees.length,
        vusJour: comptees.filter((v) => dateParis(v.fin_reelle) === jour).length,
        visitesDemandees: (verifier(dmd) as { nombre: number } | null)?.nombre ?? null,
        demandes: (verifier(dem) ?? []) as Demande[],
        etapes: (verifier(tour) ?? []) as unknown as Etape[],
        actions: (verifier(act) ?? []) as Action[],
      };
    },
  });
}
