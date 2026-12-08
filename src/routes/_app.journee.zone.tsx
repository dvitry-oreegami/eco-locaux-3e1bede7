import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Shell } from "@/components/eco/Shell";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/_app/journee/zone")({
  head: () => ({ meta: [{ title: "Ma zone · Eco-Locaux" }] }),
  component: Page,
});

// Colonnes affichées : les trois métiers prioritaires de l'étude. Les codes NAF viennent de la table metiers.
const COLONNES = [
  { metier: "Boulangerie-pâtisserie", titre: "Boulang." },
  { metier: "Restaurant", titre: "Resto" },
  { metier: "Pressing", titre: "Pressing *" },
];

type Ligne = {
  id: number;
  commune: string;
  code_postal: string | null;
  comptages_communes: { code_naf: string; nombre: number }[];
};

function Page() {
  const { profil } = useAuth();
  const moi = profil?.id;
  const [filtre, setFiltre] = useState("");

  const donnees = useQuery({
    queryKey: ["ma-zone", moi],
    enabled: moi != null,
    queryFn: async () => {
      const [zc, mt] = await Promise.all([
        supabase
          .from("zones_commerciaux")
          .select("zone_id")
          .eq("commercial_id", moi as number),
        supabase.from("metiers").select("metier,codes_naf"),
      ]);
      if (zc.error) throw new Error(zc.error.message);
      if (mt.error) throw new Error(mt.error.message);
      const zones = ((zc.data ?? []) as { zone_id: number }[]).map((z) => z.zone_id);
      const codes: Record<string, string[]> = {};
      for (const m of (mt.data ?? []) as { metier: string; codes_naf: string[] | null }[])
        codes[m.metier] = m.codes_naf ?? [];
      if (zones.length === 0) return { communes: [] as Ligne[], codes };
      const c = await supabase
        .from("communes")
        .select("id,commune,code_postal,comptages_communes(code_naf,nombre)")
        .in("zone_id", zones)
        .order("commune");
      if (c.error) throw new Error(c.error.message);
      return { communes: (c.data ?? []) as unknown as Ligne[], codes };
    },
  });

  const t = filtre.trim().toLowerCase();
  const lignes = (donnees.data?.communes ?? []).filter(
    (l) => !t || l.commune.toLowerCase().includes(t) || (l.code_postal ?? "").startsWith(t),
  );

  function compte(l: Ligne, metier: string): number {
    const codes = donnees.data?.codes[metier] ?? [];
    return l.comptages_communes
      .filter((x) => codes.includes(x.code_naf))
      .reduce((s, x) => s + x.nombre, 0);
  }

  return (
    <Shell titre="Ma zone" sousTitre="Communes de votre zone et nombre de commerces par métier.">
      {donnees.isLoading ? (
        <p className="text-sm text-muted-foreground">Chargement…</p>
      ) : donnees.error ? (
        <p className="text-sm text-destructive">Impossible de charger votre zone.</p>
      ) : (donnees.data?.communes.length ?? 0) === 0 ? (
        <p className="text-sm text-muted-foreground">
          Aucune zone ne vous est attribuée pour le moment. La direction attribue les zones.
        </p>
      ) : (
        <section className="rounded-lg border bg-white p-5">
          <h2 className="mb-3 text-lg">Mes communes</h2>
          <Input
            aria-label="Filtrer les communes"
            placeholder="Filtrer par commune ou code postal"
            className="mb-4 max-w-sm"
            value={filtre}
            onChange={(e) => setFiltre(e.target.value)}
          />
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2 pr-4 font-medium">Commune</th>
                  {COLONNES.map((c) => (
                    <th key={c.metier} className="py-2 pr-4 text-right font-medium">
                      {c.titre}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lignes.map((l) => (
                  <tr key={l.id} className="border-b last:border-0">
                    <td className="py-2 pr-4">
                      {l.commune}
                      {l.code_postal ? (
                        <span className="text-muted-foreground"> · {l.code_postal}</span>
                      ) : null}
                    </td>
                    {COLONNES.map((c) => (
                      <td key={c.metier} className="py-2 pr-4 text-right tabular-nums">
                        {compte(l, c.metier)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Comptage des établissements actifs par métier (Sirene), chargé par la direction. * Le
            code d'activité des pressings est le même que celui des laveries automatiques : les deux
            sont comptés ensemble.
          </p>
        </section>
      )}
    </Shell>
  );
}
