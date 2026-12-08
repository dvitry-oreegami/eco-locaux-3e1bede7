import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const STATUTS = [
  "Nouveau",
  "À rapprocher",
  "Qualifié",
  "Visite planifiée",
  "Visité",
  "À revoir",
  "Offre demandée",
  "Proposition envoyée",
  "Signé",
  "Refus",
  "Écarté",
] as const;

/** Statuts affichés par défaut dans « Mes clients » (les autres sont derrière la case à cocher). */
export const STATUTS_SUIVIS = [
  "Qualifié",
  "Visite planifiée",
  "Visité",
  "À revoir",
  "Offre demandée",
  "Proposition envoyée",
  "Signé",
];

export const DECIDEURS = [
  "Siège unique, 1 établissement",
  "2 à 3 établissements",
  "Établissement d'un réseau",
];
export const STABILITES = [
  "Actif depuis 2 ans ou plus, sans cession",
  "Créé ou repris depuis moins de 2 ans",
  "Cession en cours",
];
export const TERRITOIRES = [
  "Hors Métropole, < 5 000 hab. ou QPV",
  "Hors Métropole, autre commune",
  "Métropole hors QPV",
];

export type Fiche = {
  id: number;
  enseigne: string | null;
  siret: string | null;
  adresse: string | null;
  contact: string | null;
  fonction_contact: string | null;
  telephone: string | null;
  email: string | null;
  contact2: string | null;
  fonction_contact2: string | null;
  telephone2: string | null;
  email2: string | null;
  origine: string | null;
  statut: string | null;
  qualite_donnee: string | null;
  surface_m2: number | null;
  horaires: string | null;
  notes: string | null;
  decideur: string | null;
  territoire: string | null;
  stabilite: string | null;
  exclu: boolean | null;
  motif_exclusion: string | null;
  opposition: boolean | null;
  desinscrit: boolean | null;
  desinscrit_le: string | null;
  rapprochement_sirene: string | null;
  controle_bodacc: string | null;
  code_naf: string | null;
  date_collecte: string | null;
  donnees_publiques: {
    propositions?: Record<string, { actuel: unknown; propose: unknown }>;
    alertes?: string[];
  } | null;
  donnees_publiques_le: string | null;
  jeton_desinscription: string | null;
  commercial_id: number | null;
  metier_id: number | null;
  metiers: { metier: string | null } | null;
  communes: { commune: string | null; code_postal: string | null } | null;
  commerciaux: { nom: string | null } | null;
};

export type Scoring = {
  palier: string | null;
  score: number | null;
  classe: string | null;
  enjeu_bas_eur_an: number | null;
  enjeu_haut_eur_an: number | null;
  source_enjeu: string | null;
  qualite_donnee: string | null;
  a_dire_au_commercant: string | null;
  alertes: string | null;
};

const COLONNES =
  "id,enseigne,siret,adresse,contact,fonction_contact,telephone,email,contact2,fonction_contact2,telephone2,email2,origine,statut,qualite_donnee,surface_m2,horaires,notes,decideur,territoire,stabilite,exclu,motif_exclusion,opposition,desinscrit,desinscrit_le,rapprochement_sirene,controle_bodacc,code_naf,date_collecte,donnees_publiques,donnees_publiques_le,jeton_desinscription,commercial_id,metier_id,metiers(metier),communes(commune,code_postal),commerciaux!prospects_commercial_id_fkey(nom)";

export function useFiche(id: number) {
  return useQuery({
    queryKey: ["fiche", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("prospects")
        .select(COLONNES)
        .eq("id", id)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data as unknown as Fiche | null;
    },
  });
}

export function useScoring(id: number) {
  return useQuery({
    queryKey: ["fiche-scoring", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("v_scoring")
        .select(
          "palier,score,classe,enjeu_bas_eur_an,enjeu_haut_eur_an,source_enjeu,qualite_donnee,a_dire_au_commercant,alertes",
        )
        .eq("prospect_id", id)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data as Scoring | null;
    },
  });
}

export function bloque(f: Fiche | null | undefined): string | null {
  if (!f) return null;
  if (f.desinscrit) return "Désinscription";
  if (f.opposition) return "Opposition";
  if (f.exclu) return "Exclusion";
  return null;
}

export const eur = (n: number | null | undefined) =>
  n == null ? "—" : new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(n) + " €";

export function dateFr(d: string | null | undefined): string {
  if (!d) return "—";
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(d.length === 10 ? `${d}T12:00:00Z` : d));
}

export function heureFr(d: string | null | undefined): string {
  if (!d) return "";
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    hour: "2-digit",
    minute: "2-digit",
  })
    .format(new Date(d))
    .replace(":", " h ");
}

/** Droit d'agir sur la fiche : actions de contact réservées au commercial (et à la maintenance). */
export function peutAgir(role: string | null | undefined): boolean {
  return role === "Commercial" || role === "Maintenance";
}

export type Argument = {
  code: string;
  libelle: string | null;
  statut: string | null;
  avertissement: string | null;
};

/** Arguments commerciaux actifs qui valent pour tous les métiers ou pour celui de la fiche. */
export function useArguments(metierId: number | null) {
  return useQuery({
    queryKey: ["fiche-arguments", metierId],
    enabled: metierId != null,
    queryFn: async (): Promise<Argument[]> => {
      const [liens, tous] = await Promise.all([
        supabase
          .from("arguments_metiers")
          .select("argument_code,avertissement")
          .eq("metier_id", metierId as number),
        supabase
          .from("arguments_commerciaux")
          .select("code,libelle,statut,tous_metiers,actif,ordre")
          .eq("actif", true)
          .order("ordre"),
      ]);
      if (liens.error) throw new Error(liens.error.message);
      if (tous.error) throw new Error(tous.error.message);
      const av = new Map<string, string | null>();
      for (const l of (liens.data ?? []) as {
        argument_code: string;
        avertissement: string | null;
      }[])
        av.set(l.argument_code, l.avertissement);
      return (
        (tous.data ?? []) as {
          code: string;
          libelle: string | null;
          statut: string | null;
          tous_metiers: boolean | null;
        }[]
      )
        .filter((a) => a.tous_metiers || av.has(a.code))
        .map((a) => ({
          code: a.code,
          libelle: a.libelle,
          statut: a.statut,
          avertissement: av.get(a.code) ?? null,
        }));
    },
  });
}

export type Visite = {
  id: number;
  created_at: string;
  fin_reelle: string | null;
  issue: string | null;
  statut_local: string | null;
  accord_linky: string | null;
  facture_annuelle_ht: number | null;
  type_contrat: string | null;
  option_base: boolean | null;
  froid_ancien: boolean | null;
  vitrines_ouvertes: boolean | null;
  four_ancien: boolean | null;
  hausse_evoquee: boolean | null;
  diag_sans_suite: boolean | null;
  remplacement_prevu: boolean | null;
  adherent_association: boolean | null;
  arguments_utilises: string[] | null;
  argument_decisif: string | null;
};

/** Dernière visite validée de la fiche (celle qui a une issue). */
export function useDerniereVisite(id: number) {
  return useQuery({
    queryKey: ["fiche-visite-recente", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("visites")
        .select(
          "id,created_at,fin_reelle,issue,statut_local,accord_linky,facture_annuelle_ht,type_contrat,option_base,froid_ancien,vitrines_ouvertes,four_ancien,hausse_evoquee,diag_sans_suite,remplacement_prevu,adherent_association,arguments_utilises,argument_decisif",
        )
        .eq("prospect_id", id)
        .not("issue", "is", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data as Visite | null;
    },
  });
}
