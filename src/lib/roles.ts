export type Role = "Commercial" | "Manager" | "Maintenance" | "Consultant" | "Administration";

export type MenuItem = { to: string; label: string };

const JOURNEE = { to: "/journee", label: "Ma journée" };
const CLIENTS = { to: "/clients", label: "Mes clients" };
const COMMERCIAUX = { to: "/zones", label: "Commerciaux" };
const PILOTAGE = { to: "/pilotage", label: "Pilotage" };
const OFFRES = { to: "/offres", label: "Offres" };

// Menu selon le rôle (droits : claude/droits_acces_supabase.md). Les droits réels sont
// appliqués par la base ; ce menu ne fait que masquer ce qui n'est pas utile.
export function menuPourRole(role: string | null | undefined): MenuItem[] {
  switch (role) {
    case "Commercial":
      return [JOURNEE, CLIENTS];
    case "Manager":
      return [PILOTAGE, CLIENTS, COMMERCIAUX];
    case "Maintenance":
      return [PILOTAGE, JOURNEE, CLIENTS, COMMERCIAUX];
    case "Consultant":
      return [OFFRES];
    default:
      return [];
  }
}

export const libelleRole: Record<string, string> = {
  Commercial: "Commercial terrain · Occitanie",
  Manager: "Direction commerciale",
  Maintenance: "Maintenance",
  Consultant: "Service études (lecture)",
};
