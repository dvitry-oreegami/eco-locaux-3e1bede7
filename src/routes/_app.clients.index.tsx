import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Shell } from "@/components/eco/Shell";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { dateFr, STATUTS, STATUTS_SUIVIS } from "@/lib/fiche";

export const Route = createFileRoute("/_app/clients/")({
  head: () => ({ meta: [{ title: "Mes clients · Eco-Locaux" }] }),
  component: Page,
});

type Ligne = {
  id: number;
  enseigne: string | null;
  siret: string | null;
  statut: string | null;
  commercial_id: number | null;
  metiers: { metier: string | null } | null;
  communes: { commune: string | null } | null;
};

function Page() {
  const { profil } = useAuth();
  const [recherche, setRecherche] = useState("");
  const [tri, setTri] = useState<"echeance" | "score" | "nom" | "metier" | "commune" | "statut">(
    "echeance",
  );
  const [tous, setTous] = useState(false);

  const donnees = useQuery({
    queryKey: ["clients", profil?.id, profil?.role],
    enabled: profil != null,
    queryFn: async () => {
      let q = supabase
        .from("prospects")
        .select("id,enseigne,siret,statut,commercial_id,metiers(metier),communes(commune)")
        .is("doublon_de_id", null)
        .limit(2000);
      if (profil?.role === "Commercial") q = q.eq("commercial_id", profil.id);
      const [p, sc, rel, rdv] = await Promise.all([
        q,
        supabase.from("v_scoring").select("prospect_id,score").limit(5000),
        supabase
          .from("relances")
          .select("prospect_id,date_prevue,reportee_au,statut")
          .in("statut", ["À faire", "Reportée", "Validée"]),
        supabase
          .from("rendez_vous")
          .select("prospect_id,date_heure,statut")
          .in("statut", ["Confirmé", "Déplacé"])
          .gte("date_heure", new Date().toISOString()),
      ]);
      for (const r of [p, sc, rel, rdv]) if (r.error) throw new Error(r.error.message);
      const score = new Map<number, number | null>();
      for (const s of (sc.data ?? []) as { prospect_id: number; score: number | null }[])
        score.set(s.prospect_id, s.score);
      const echeance = new Map<number, string>();
      const noter = (id: number, jour: string | null) => {
        if (!jour) return;
        const j = jour.slice(0, 10);
        const cur = echeance.get(id);
        if (!cur || j < cur) echeance.set(id, j);
      };
      for (const r of (rel.data ?? []) as {
        prospect_id: number;
        date_prevue: string | null;
        reportee_au: string | null;
      }[])
        noter(r.prospect_id, r.reportee_au ?? r.date_prevue);
      for (const r of (rdv.data ?? []) as { prospect_id: number; date_heure: string | null }[])
        noter(r.prospect_id, r.date_heure);
      return { lignes: (p.data ?? []) as unknown as Ligne[], score, echeance };
    },
  });

  const lignes = useMemo(() => {
    const d = donnees.data;
    if (!d) return [];
    const t = recherche.trim().toLowerCase();
    const liste = d.lignes.filter((l) => {
      if (!tous && !STATUTS_SUIVIS.includes(l.statut ?? "")) return false;
      if (!t) return true;
      return [l.enseigne, l.communes?.commune, l.siret].some((x) =>
        (x ?? "").toLowerCase().includes(t),
      );
    });
    liste.sort((a, b) => {
      const cmp = (x: string | null | undefined, y: string | null | undefined) =>
        (x ?? "￿").localeCompare(y ?? "￿", "fr");
      if (tri === "metier")
        return cmp(a.metiers?.metier, b.metiers?.metier) || cmp(a.enseigne, b.enseigne);
      if (tri === "commune")
        return cmp(a.communes?.commune, b.communes?.commune) || cmp(a.enseigne, b.enseigne);
      if (tri === "statut") {
        const ia = STATUTS.indexOf((a.statut ?? "") as (typeof STATUTS)[number]);
        const ib = STATUTS.indexOf((b.statut ?? "") as (typeof STATUTS)[number]);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || cmp(a.enseigne, b.enseigne);
      }
      if (tri === "nom") return (a.enseigne ?? "").localeCompare(b.enseigne ?? "", "fr");
      if (tri === "score") return (d.score.get(b.id) ?? -1) - (d.score.get(a.id) ?? -1);
      const ea = d.echeance.get(a.id) ?? "9999";
      const eb = d.echeance.get(b.id) ?? "9999";
      return ea.localeCompare(eb);
    });
    return liste;
  }, [donnees.data, recherche, tri, tous]);

  return (
    <Shell
      titre="Mes clients"
      sousTitre="Prospects visités et suivis : relances, rendez-vous, offres."
      action={
        profil?.role === "Commercial" || profil?.role === "Maintenance" ? (
          <Link to="/journee/ajouter" className={buttonVariants()}>
            Ajouter un commerce
          </Link>
        ) : undefined
      }
    >
      <div className="mb-4 flex flex-wrap items-end gap-4">
        <label className="block text-sm">
          <span className="mb-1 block font-medium">
            Rechercher un client, une commune ou un SIRET
          </span>
          <Input
            className="w-72"
            placeholder="Nom, commune…"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Trier par</span>
          <select
            className="h-10 rounded-md border border-input bg-white px-3 text-sm"
            value={tri}
            onChange={(e) => setTri(e.target.value as typeof tri)}
          >
            <option value="echeance">Prochaine relance ou rendez-vous</option>
            <option value="score">Score</option>
            <option value="nom">Nom</option>
            <option value="metier">Métier</option>
            <option value="commune">Commune</option>
            <option value="statut">Statut</option>
          </select>
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input type="checkbox" checked={tous} onChange={(e) => setTous(e.target.checked)} />
          Afficher Nouveau, À rapprocher, Refus, Écarté
        </label>
      </div>
      {donnees.isLoading ? (
        <p className="text-sm text-muted-foreground">Chargement…</p>
      ) : donnees.error ? (
        <p className="text-sm text-destructive">{(donnees.error as Error).message}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-white">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left">
              <tr>
                {["Commerce", "Métier", "Commune", "Statut", "Score", "Prochaine échéance"].map(
                  (h) => (
                    <th key={h} className="px-3 py-2 font-semibold">
                      {h}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {lignes.map((l) => (
                <tr key={l.id} className="border-t hover:bg-muted/30">
                  <td className="px-3 py-2 font-medium">
                    <Link
                      to="/clients/$id"
                      params={{ id: String(l.id) }}
                      className="underline-offset-2 hover:underline"
                    >
                      {l.enseigne ?? "Sans nom"}
                    </Link>
                  </td>
                  <td className="px-3 py-2">{l.metiers?.metier ?? "—"}</td>
                  <td className="px-3 py-2">{l.communes?.commune ?? "—"}</td>
                  <td className="px-3 py-2">{l.statut ?? "—"}</td>
                  <td className="px-3 py-2">{donnees.data?.score.get(l.id) ?? "—"}</td>
                  <td className="px-3 py-2">{dateFr(donnees.data?.echeance.get(l.id))}</td>
                </tr>
              ))}
              {lignes.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">
                    Aucun client pour ces filtres.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        Par défaut : prospects au statut Visité, À revoir, Qualifié, etc. {lignes.length} fiche(s)
        affichée(s).
      </p>
    </Shell>
  );
}
