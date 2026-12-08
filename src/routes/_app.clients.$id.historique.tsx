import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { dateFr, heureFr } from "@/lib/fiche";

export const Route = createFileRoute("/_app/clients/$id/historique")({
  component: Page,
});

type Evenement = { quand: string; texte: string; par: string };

function Page() {
  const { id } = Route.useParams();
  const pid = Number(id);

  const histo = useQuery({
    queryKey: ["fiche-historique", pid],
    queryFn: async (): Promise<Evenement[]> => {
      const [vis, mails, fact, rel, rdv, off, des, equipe] = await Promise.all([
        supabase
          .from("visites")
          .select("fin_reelle,created_at,issue,commercial_id")
          .eq("prospect_id", pid),
        supabase.from("mails_envoyes").select("envoye_le,objet,statut").eq("prospect_id", pid),
        supabase
          .from("factures")
          .select("recue_le,created_at,saisie_par_id")
          .eq("prospect_id", pid),
        supabase
          .from("relances")
          .select("created_at,type,statut,responsable_id")
          .eq("prospect_id", pid),
        supabase
          .from("rendez_vous")
          .select("created_at,canal,statut,commercial_id")
          .eq("prospect_id", pid),
        supabase.from("offres").select("created_at,statut").eq("prospect_id", pid),
        supabase
          .from("journal_desinscriptions")
          .select("le,evenement,par_nom")
          .eq("prospect_id", pid),
        supabase.from("commerciaux").select("id,nom"),
      ]);
      const noms = new Map<number, string>();
      for (const c of (equipe.data ?? []) as { id: number; nom: string | null }[])
        noms.set(c.id, c.nom ?? "");
      const nom = (x: number | null | undefined) => (x != null ? (noms.get(x) ?? "—") : "—");
      const ev: Evenement[] = [];
      for (const r of (vis.data ?? []) as {
        fin_reelle: string | null;
        created_at: string;
        issue: string | null;
        commercial_id: number | null;
      }[])
        if (r.issue)
          ev.push({
            quand: r.fin_reelle ?? r.created_at,
            texte: `Visite validée : ${r.issue}`,
            par: nom(r.commercial_id),
          });
      for (const r of (mails.data ?? []) as {
        envoye_le: string | null;
        objet: string | null;
        statut: string | null;
      }[])
        if (r.envoye_le)
          ev.push({ quand: r.envoye_le, texte: `Mail envoyé : ${r.objet ?? ""}`, par: "—" });
      for (const r of (fact.data ?? []) as {
        recue_le: string | null;
        created_at: string;
        saisie_par_id: number | null;
      }[])
        ev.push({
          quand: r.recue_le ?? r.created_at,
          texte: "Facture déposée",
          par: nom(r.saisie_par_id),
        });
      for (const r of (rel.data ?? []) as {
        created_at: string;
        type: string | null;
        responsable_id: number | null;
      }[])
        ev.push({
          quand: r.created_at,
          texte: `Relance programmée : ${r.type ?? ""}`,
          par: nom(r.responsable_id),
        });
      for (const r of (rdv.data ?? []) as {
        created_at: string;
        canal: string | null;
        statut: string | null;
        commercial_id: number | null;
      }[])
        ev.push({
          quand: r.created_at,
          texte: `Rendez-vous ${(r.statut ?? "").toLowerCase()} : ${r.canal ?? ""}`,
          par: nom(r.commercial_id),
        });
      for (const r of (off.data ?? []) as { created_at: string; statut: string | null }[])
        ev.push({ quand: r.created_at, texte: `Offre : ${r.statut ?? ""}`, par: "—" });
      for (const r of (des.data ?? []) as {
        le: string;
        evenement: string | null;
        par_nom: string | null;
      }[])
        ev.push({
          quand: r.le,
          texte: `Désinscription : ${r.evenement ?? ""}`,
          par: r.par_nom ?? "Le commerçant (lien du mail)",
        });
      ev.sort((a, b) => b.quand.localeCompare(a.quand));
      return ev;
    },
  });

  return (
    <section className="rounded-lg border bg-white p-5">
      <h3 className="mb-3 text-lg font-semibold">Historique de la fiche</h3>
      {histo.isLoading ? (
        <p className="text-sm text-muted-foreground">Chargement…</p>
      ) : histo.error ? (
        <p className="text-sm text-destructive">{(histo.error as Error).message}</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="text-left text-muted-foreground">
            <tr>
              <th className="py-1">Date</th>
              <th>Événement</th>
              <th>Par</th>
            </tr>
          </thead>
          <tbody>
            {(histo.data ?? []).map((e, i) => (
              <tr key={i} className="border-t">
                <td className="py-2">
                  {dateFr(e.quand)} {heureFr(e.quand)}
                </td>
                <td>{e.texte}</td>
                <td>{e.par}</td>
              </tr>
            ))}
            {(histo.data ?? []).length === 0 && (
              <tr>
                <td colSpan={3} className="py-4 text-center text-muted-foreground">
                  Aucun événement enregistré.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        Événements reconstitués depuis les visites, mails, factures, relances, rendez-vous, offres
        et désinscriptions. Le journal des changements de champs (qui, quand, quel champ) est
        réservé à la direction ; il n'est pas affiché ici.
      </p>
    </section>
  );
}
