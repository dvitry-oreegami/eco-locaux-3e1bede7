import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Shell } from "@/components/eco/Shell";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_app/offres")({
  head: () => ({ meta: [{ title: "Offres · Eco-Locaux" }] }),
  component: Page,
});

type LigneOffre = {
  id: number;
  prospect_id: number | null;
  offre: string | null;
  statut: string | null;
  pret_a_transmettre: string | null;
  transmise_le: string | null;
};

function Page() {
  const offres = useQuery({
    queryKey: ["offres-etudes"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("v_offres")
        .select("id,prospect_id,offre,statut,pret_a_transmettre,transmise_le")
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      const liste = (data ?? []) as LigneOffre[];
      const ids = [
        ...new Set(liste.map((o) => o.prospect_id).filter((x): x is number => x != null)),
      ];
      const noms = new Map<number, string | null>();
      if (ids.length > 0) {
        const { data: ps, error: e2 } = await supabase
          .from("prospects")
          .select("id,enseigne")
          .in("id", ids);
        if (e2) throw e2;
        for (const p of ps ?? []) noms.set(p.id as number, p.enseigne as string | null);
      }
      return liste.map((o) => ({
        ...o,
        commerce: o.prospect_id != null ? (noms.get(o.prospect_id) ?? null) : null,
      }));
    },
  });

  return (
    <Shell titre="Offres" sousTitre="Offres transmises au service études, en lecture seule.">
      <p className="mb-3 text-sm text-muted-foreground">
        Consultation uniquement : aucune modification n'est possible depuis ce rôle. La fiche
        secteur est renseignée par le service études avant transmission.
      </p>
      {offres.isLoading ? (
        <p className="text-sm text-muted-foreground">Chargement…</p>
      ) : offres.error ? (
        <p className="text-sm text-destructive">
          Impossible de charger les offres : {(offres.error as Error).message}
        </p>
      ) : (offres.data ?? []).length === 0 ? (
        <div className="rounded-lg border bg-white p-6 text-sm text-muted-foreground">
          Aucune offre pour le moment.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-white">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/40 text-left">
              <tr>
                <th className="p-3">Commerce</th>
                <th className="p-3">Offre</th>
                <th className="p-3">Statut</th>
                <th className="p-3">Prêt à transmettre</th>
              </tr>
            </thead>
            <tbody>
              {offres.data!.map((o) => (
                <tr key={o.id} className="border-b last:border-0">
                  <td className="p-3 font-semibold">{o.commerce ?? "Sans nom"}</td>
                  <td className="p-3">{o.offre ?? "–"}</td>
                  <td className="p-3">{o.statut ?? "–"}</td>
                  <td className="p-3">{o.pret_a_transmettre ?? "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Shell>
  );
}
