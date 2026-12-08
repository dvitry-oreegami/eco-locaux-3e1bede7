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
  commercial_id: number | null;
  metier_id: number | null;
  metiers: { metier: string | null } | null;
  communes: { commune: string | null; code_postal: string | null } | null;
  commerciaux: { nom: string | null } | null;
};

export type Scoring = {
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
  "id,enseigne,siret,adresse,contact,fonction_contact,telephone,email,contact2,fonction_contact2,telephone2,email2,origine,statut,qualite_donnee,surface_m2,horaires,notes,decideur,territoire,stabilite,exclu,motif_exclusion,opposition,desinscrit,desinscrit_le,rapprochement_sirene,commercial_id,metier_id,metiers(metier),communes(commune,code_postal),commerciaux(nom)";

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
          "score,classe,enjeu_bas_eur_an,enjeu_haut_eur_an,source_enjeu,qualite_donnee,a_dire_au_commercant,alertes",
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
