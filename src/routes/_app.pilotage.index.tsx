import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useMarquerTraitee } from "@/lib/alertes";
import { aujourdhui } from "@/lib/dates";
import { dateFr, eur } from "@/lib/fiche";

export const Route = createFileRoute("/_app/pilotage/")({
  component: Page,
});

type Rapport = {
  semaine_debut: string;
  semaine_fin: string;
  par_commercial: {
    commercial: string | null;
    visites: number;
    recus: number;
    rdv_annules: number;
  }[];
  objectifs_mois: { commercial: string | null; mois: string; objectif_visites: number }[];
  relances_en_retard: {
    prospect: string | null;
    type: string | null;
    date_prevue: string | null;
    reportee_au: string | null;
    responsable: string | null;
  }[];
  rdv_semaine_suivante: {
    prospect: string | null;
    date_heure: string;
    canal: string | null;
    commercial: string | null;
  }[];
  offres_par_statut: Record<string, number>;
  a_prioriser: {
    prospect_id?: number | null;
    prospect: string | null;
    metier: string | null;
    score: number | null;
    classe: string | null;
    action: string | null;
    enjeu_bas_eur_an: number | null;
    enjeu_haut_eur_an: number | null;
    source_enjeu: string | null;
  }[];
  alertes: {
    procedures_a_verifier: number;
    mails_en_erreur: number;
    demandes_entrantes_a_attribuer: number;
  };
};

/** Lundi de la semaine d'un jour AAAA-MM-JJ, décalé de n semaines. */
function lundi(jour: string, decalage: number): string {
  const d = new Date(`${jour}T12:00:00Z`);
  const j = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - j + decalage * 7);
  return d.toISOString().slice(0, 10);
}

function Page() {
  const [dec, setDec] = useState(0);
  const lun = lundi(aujourdhui(), dec);
  const marquer = useMarquerTraitee();

  const q = useQuery({
    queryKey: ["direction-rapport", lun],
    queryFn: async () => {
      const [r, f, p, pr, me] = await Promise.all([
        supabase.rpc("rapport_hebdo", { p_semaine: lun }),
        supabase
          .from("prospects")
          .select("id", { count: "exact", head: true })
          .ilike("enseigne", "%[FICTIF]%"),
        supabase.from("parametres").select("poids_valides").limit(1).maybeSingle(),
        supabase
          .from("prospects")
          .select("id,enseigne")
          .eq("controle_bodacc", "Procédure à vérifier")
          .is("procedure_traitee_le", null)
          .limit(50),
        supabase
          .from("mails_envoyes")
          .select("id,objet,message_erreur,prospect_id,prospects(enseigne)")
          .eq("statut", "Erreur")
          .is("erreur_traitee_le", null)
          .limit(50),
      ]);
      if (r.error) throw new Error(r.error.message);
      return {
        rapport: r.data as unknown as Rapport,
        fictifs: f.count ?? 0,
        procedures: (pr.data ?? []) as unknown as { id: number; enseigne: string | null }[],
        mailsErreur: (me.data ?? []) as unknown as {
          id: number;
          objet: string | null;
          message_erreur: string | null;
          prospect_id: number | null;
          prospects: { enseigne: string | null } | null;
        }[],
        valides: Boolean((p.data as { poids_valides?: boolean } | null)?.poids_valides),
      };
    },
  });

  if (q.isLoading) return <p className="text-sm text-muted-foreground">Chargement…</p>;
  if (q.error || !q.data)
    return <p className="text-sm text-destructive">Impossible de charger le rapport.</p>;
  const r = q.data.rapport;
  const totalVisites = r.par_commercial.reduce((s, x) => s + x.visites, 0);
  const objectif = (nom: string | null) =>
    r.objectifs_mois.find((o) => o.commercial === nom)?.objectif_visites;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <Button size="sm" variant="outline" onClick={() => setDec(dec - 1)}>
          Semaine précédente
        </Button>
        <span className="font-medium">
          Du {dateFr(r.semaine_debut)} au {dateFr(r.semaine_fin)}
        </span>
        <Button size="sm" variant="outline" disabled={dec >= 0} onClick={() => setDec(dec + 1)}>
          Semaine suivante
        </Button>
      </div>
      {q.data.fictifs > 0 && (
        <p className="rounded-md bg-orange/15 p-3 text-sm">
          Attention : {q.data.fictifs} dossier(s) [FICTIF] sont en base et peuvent fausser ces
          chiffres.
        </p>
      )}
      {!q.data.valides && (
        <p className="rounded-md bg-muted p-3 text-sm">
          Le barème du score n'est pas encore validé : les classes sont provisoires.
        </p>
      )}
      {(q.data.procedures.length > 0 ||
        q.data.mailsErreur.length > 0 ||
        r.alertes.demandes_entrantes_a_attribuer > 0) && (
        <section className="rounded-lg border-2 border-orange bg-orange/10 p-4 text-sm">
          <h3 className="mb-3 text-lg font-semibold">
            À traiter (
            {q.data.procedures.length +
              q.data.mailsErreur.length +
              (r.alertes.demandes_entrantes_a_attribuer > 0 ? 1 : 0)}
            )
          </h3>
          <ul className="space-y-2">
            {r.alertes.demandes_entrantes_a_attribuer > 0 && (
              <li>
                <span className="font-medium">
                  {r.alertes.demandes_entrantes_a_attribuer} demande(s) de visite à attribuer
                </span>{" "}
                ·{" "}
                <Link to="/pilotage/demandes" className="font-semibold text-vert-fonce underline">
                  Ouvrir les demandes
                </Link>
              </li>
            )}
            {q.data.procedures.map((x) => (
              <li key={`p${x.id}`}>
                <span className="font-medium">Procédure collective à vérifier</span> ·{" "}
                <Link
                  to="/clients/$id"
                  params={{ id: String(x.id) }}
                  className="font-semibold text-vert-fonce underline"
                >
                  {x.enseigne ?? "Sans nom"} : ouvrir la fiche
                </Link>
                <Button
                  size="sm"
                  variant="outline"
                  className="ml-2 h-7"
                  disabled={marquer.isPending}
                  onClick={() => marquer.mutate({ type: "procedure", id: x.id })}
                >
                  Marquer comme traité
                </Button>
              </li>
            ))}
            {q.data.mailsErreur.map((x) => (
              <li key={`m${x.id}`}>
                <span className="font-medium">Mail en erreur</span> ·{" "}
                {x.prospect_id != null ? (
                  <Link
                    to="/clients/$id"
                    params={{ id: String(x.prospect_id) }}
                    className="font-semibold text-vert-fonce underline"
                  >
                    {x.prospects?.enseigne ?? "Sans nom"} : ouvrir la fiche
                  </Link>
                ) : (
                  "commerce inconnu"
                )}
                {x.objet ? ` · « ${x.objet} »` : ""}
                {x.message_erreur ? ` · ${x.message_erreur}` : ""}
                <Button
                  size="sm"
                  variant="outline"
                  className="ml-2 h-7"
                  disabled={marquer.isPending}
                  onClick={() => marquer.mutate({ type: "mail", id: x.id })}
                >
                  Marquer comme traité
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="grid gap-4 sm:grid-cols-3">
        <section className="rounded-lg border bg-white p-4">
          <div className="text-sm text-muted-foreground">Visites</div>
          <div className="font-display text-3xl font-semibold">{totalVisites}</div>
        </section>
        <section className="rounded-lg border bg-white p-4">
          <div className="text-sm text-muted-foreground">Offres par statut</div>
          {Object.keys(r.offres_par_statut).length === 0 ? (
            <div className="text-sm">Aucune offre</div>
          ) : (
            <ul className="text-sm">
              {Object.entries(r.offres_par_statut).map(([k, v]) => (
                <li key={k}>
                  {k} : {v}
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="rounded-lg border bg-white p-4">
          <div className="text-sm text-muted-foreground">Relances en retard</div>
          <div className="font-display text-3xl font-semibold">{r.relances_en_retard.length}</div>
        </section>
      </div>
      <section className="overflow-x-auto rounded-lg border bg-white">
        <h3 className="p-4 pb-2 text-lg font-semibold">Activité par commercial</h3>
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left">
            <tr>
              <th className="p-3">Commercial</th>
              <th className="p-3">Visites</th>
              <th className="p-3">Reçues</th>
              <th className="p-3">RDV annulés</th>
              <th className="p-3">Objectif du mois</th>
            </tr>
          </thead>
          <tbody>
            {r.par_commercial.length === 0 ? (
              <tr>
                <td className="p-3 text-muted-foreground" colSpan={5}>
                  Aucune activité cette semaine.
                </td>
              </tr>
            ) : (
              r.par_commercial.map((x) => (
                <tr key={x.commercial ?? "?"} className="border-t">
                  <td className="p-3 font-medium">{x.commercial ?? "—"}</td>
                  <td className="p-3">{x.visites}</td>
                  <td className="p-3">{x.recus}</td>
                  <td className="p-3">{x.rdv_annules}</td>
                  <td className="p-3">{objectif(x.commercial) ?? "—"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
      <section className="overflow-x-auto rounded-lg border bg-white">
        <h3 className="p-4 pb-2 text-lg font-semibold">Commerces à prioriser</h3>
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left">
            <tr>
              <th className="p-3">Commerce</th>
              <th className="p-3">Classe</th>
              <th className="p-3">Score</th>
              <th className="p-3">Enjeu estimé (source)</th>
              <th className="p-3">Fiche</th>
            </tr>
          </thead>
          <tbody>
            {r.a_prioriser.length === 0 ? (
              <tr>
                <td className="p-3 text-muted-foreground" colSpan={5}>
                  Aucun commerce de classe A ou B.
                </td>
              </tr>
            ) : (
              r.a_prioriser.map((x, i) => (
                <tr key={`${x.prospect}${i}`} className="border-t">
                  <td className="p-3 font-medium">
                    {x.prospect_id != null ? (
                      <Link
                        to="/clients/$id"
                        params={{ id: String(x.prospect_id) }}
                        className="underline-offset-2 hover:underline"
                      >
                        {x.prospect}
                      </Link>
                    ) : (
                      x.prospect
                    )}
                    <div className="text-xs text-muted-foreground">{x.metier}</div>
                  </td>
                  <td className="p-3">{x.classe}</td>
                  <td className="p-3">{x.score ?? "—"}</td>
                  <td className="p-3">
                    {x.enjeu_bas_eur_an == null
                      ? "donnée absente"
                      : x.enjeu_bas_eur_an === x.enjeu_haut_eur_an
                        ? `${eur(x.enjeu_bas_eur_an)} par an`
                        : `${eur(x.enjeu_bas_eur_an)} à ${eur(x.enjeu_haut_eur_an)} par an`}
                    <div className="text-xs text-muted-foreground">{x.source_enjeu}</div>
                  </td>
                  <td className="p-3">
                    {x.prospect_id != null ? (
                      <Link
                        to="/clients/$id"
                        params={{ id: String(x.prospect_id) }}
                        className="font-medium text-vert-fonce underline"
                      >
                        Ouvrir la fiche
                      </Link>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
      {r.relances_en_retard.length > 0 && (
        <section className="rounded-lg border bg-white p-4 text-sm">
          <h3 className="mb-2 text-lg font-semibold">Relances en retard</h3>
          <ul className="space-y-1">
            {r.relances_en_retard.map((x, i) => (
              <li key={i}>
                {x.prospect} · {x.type} · prévue le {dateFr(x.reportee_au ?? x.date_prevue)} ·{" "}
                {x.responsable ?? "sans responsable"}
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="text-xs text-muted-foreground">
        Les enjeux sont des estimations ; la source est indiquée à chaque ligne.
      </p>
    </div>
  );
}
