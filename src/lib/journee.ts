import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { aujourdhui, dateParis, debutMois, heureParis, veille } from "@/lib/dates";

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
  prospect_id?: number | null;
  id: number;
  action: string | null;
  type: string | null;
  date_action: string | null;
};

export type Relance = {
  id: number;
  prospect_id: number;
  type: string | null;
  echeance: string;
  enseigne: string | null;
};

export type RdvJour = { id: number; prospect_id: number; heure: string; enseigne: string | null };

export type MailErreur = {
  id: number;
  prospect_id: number | null;
  objet: string | null;
  message_erreur: string | null;
  enseigne: string | null;
};

export type Journee = {
  relancesRetard: Relance[];
  rdvJour: RdvJour[];
  mailsErreur: MailErreur[];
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
      const [obj, vis, dem, tour, act, dmd, rel, rdv, mer] = await Promise.all([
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
          .in("traitement", ["Attribuée", "Qualifiée"])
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
          .select("id,action,type,date_action,prospect_id")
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
        supabase
          .from("relances")
          .select("id,prospect_id,type,date_prevue,reportee_au,statut,prospects(enseigne)")
          .eq("responsable_id", id)
          .not("statut", "in", "(Envoyée,Validée,Erreur)")
          .lt("date_prevue", jour)
          .order("date_prevue")
          .limit(30),
        supabase
          .from("rendez_vous")
          .select("id,prospect_id,date_heure,statut,prospects(enseigne)")
          .eq("commercial_id", id)
          .in("statut", ["Confirmé", "Déplacé"])
          .gte("date_heure", `${veille(jour)}T00:00:00Z`)
          .lte("date_heure", `${jour}T23:59:59Z`)
          .order("date_heure"),
        supabase
          .from("mails_envoyes")
          .select("id,prospect_id,objet,message_erreur,prospects(enseigne)")
          .eq("statut", "Erreur")
          .is("erreur_traitee_le", null)
          .limit(20),
      ]);
      const visites = (verifier(vis) ?? []) as { issue: string; fin_reelle: string }[];
      const comptees = visites.filter(
        (v) => ISSUES_COMPTEES.includes(v.issue) && dateParis(v.fin_reelle) >= mois,
      );
      const relances = (
        (verifier(rel) ?? []) as unknown as {
          id: number;
          prospect_id: number;
          type: string | null;
          date_prevue: string | null;
          reportee_au: string | null;
          prospects: { enseigne: string | null } | null;
        }[]
      )
        .map((r) => ({
          id: r.id,
          prospect_id: r.prospect_id,
          type: r.type,
          echeance: (r.reportee_au ?? r.date_prevue ?? "").slice(0, 10),
          enseigne: r.prospects?.enseigne ?? null,
        }))
        .filter((r) => r.echeance !== "" && r.echeance < jour);
      const rdvJour = (
        (verifier(rdv) ?? []) as unknown as {
          id: number;
          prospect_id: number;
          date_heure: string;
          prospects: { enseigne: string | null } | null;
        }[]
      )
        .filter((r) => dateParis(r.date_heure) === jour)
        .map((r) => ({
          id: r.id,
          prospect_id: r.prospect_id,
          heure: heureParis(r.date_heure),
          enseigne: r.prospects?.enseigne ?? null,
        }));
      const mailsErreur = (
        (verifier(mer) ?? []) as unknown as {
          id: number;
          prospect_id: number | null;
          objet: string | null;
          message_erreur: string | null;
          prospects: { enseigne: string | null } | null;
        }[]
      ).map((m) => ({
        id: m.id,
        prospect_id: m.prospect_id,
        objet: m.objet,
        message_erreur: m.message_erreur,
        enseigne: m.prospects?.enseigne ?? null,
      }));
      return {
        relancesRetard: relances,
        rdvJour,
        mailsErreur,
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
