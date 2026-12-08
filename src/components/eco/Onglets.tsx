import { Link } from "@tanstack/react-router";

export type Onglet = { to: string; label: string; exact?: boolean };

/** Barre d'onglets des écrans de direction (Zones, Pilotage). */
export function Onglets({ liste, chemin }: { liste: Onglet[]; chemin: string }) {
  return (
    <nav className="mb-5 flex flex-wrap gap-1 border-b" aria-label="Sections">
      {liste.map((o) => {
        const actif = o.exact ? chemin === o.to : chemin.startsWith(o.to);
        return (
          <Link
            key={o.to}
            to={o.to}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${actif ? "border-orange text-vert-fonce" : "border-transparent text-muted-foreground hover:text-foreground"}`}
          >
            {o.label}
          </Link>
        );
      })}
    </nav>
  );
}
