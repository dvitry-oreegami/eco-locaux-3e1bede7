import { Link, createFileRoute } from "@tanstack/react-router";
import { Shell } from "@/components/eco/Shell";
import { Button, buttonVariants } from "@/components/ui/button";
import { joursOuvresRestants, jourCourt, moisEnLettres } from "@/lib/dates";
import { dateFr } from "@/lib/fiche";
import { useMarquerTraitee, useRdvFait, useRelanceFaite } from "@/lib/alertes";
import { useJournee } from "@/lib/journee";

export const Route = createFileRoute("/_app/journee/")({
  head: () => ({ meta: [{ title: "Ma journée · Eco-Locaux" }] }),
  component: Page,
});

function Carte({
  titre,
  children,
  fort,
}: {
  titre: string;
  children: React.ReactNode;
  fort?: boolean;
}) {
  return (
    <section
      className={
        fort ? "rounded-lg border-2 border-vert bg-white p-5" : "rounded-lg border bg-white p-5"
      }
    >
      <h2 className="mb-3 text-lg">{titre}</h2>
      {children}
    </section>
  );
}

function Page() {
  const { data, isLoading, error } = useJournee();
  const marquer = useMarquerTraitee();
  const rdvFait = useRdvFait();
  const relanceFaite = useRelanceFaite();

  const action = (
    <div className="flex flex-wrap gap-2">
      <Link to="/journee/ajouter" className={buttonVariants({ variant: "outline" })}>
        Ajouter un commerce
      </Link>
      <Link to="/journee/zone" className={buttonVariants({ variant: "outline" })}>
        Ma zone
      </Link>
      <Link to="/journee/tournee" className={buttonVariants()}>
        Construire ma tournée
      </Link>
    </div>
  );

  if (isLoading) {
    return (
      <Shell titre="Ma journée" action={action}>
        <p className="text-sm text-muted-foreground">Chargement…</p>
      </Shell>
    );
  }
  if (error || !data) {
    return (
      <Shell titre="Ma journée" action={action}>
        <p className="text-sm text-destructive">
          Impossible de charger votre journée. Rechargez la page ; si cela continue, prévenez la
          direction.
        </p>
      </Shell>
    );
  }

  const reste = data.objectifMois == null ? null : Math.max(0, data.objectifMois - data.vusMois);
  const jours = joursOuvresRestants(data.jour);
  const rythme = reste == null ? null : Math.ceil(reste / Math.max(1, jours));

  return (
    <Shell
      titre="Ma journée"
      sousTitre="Votre prospection, vos demandes et votre tournée du jour."
      action={action}
    >
      {data.demandes.length +
        data.relancesRetard.length +
        data.rdvJour.length +
        data.mailsErreur.length >
        0 && (
        <section className="mb-4 rounded-lg border-2 border-orange bg-orange/10 p-4 text-sm">
          <h2 className="mb-3 text-lg">
            À traiter (
            {data.demandes.length +
              data.relancesRetard.length +
              data.rdvJour.length +
              data.mailsErreur.length}
            )
          </h2>
          <ul className="space-y-2">
            {data.demandes.length > 0 && (
              <li>
                <span className="font-medium">
                  {data.demandes.length} demande(s) de visite reçue(s)
                </span>{" "}
                ·{" "}
                <Link to="/journee/demandes" className="font-semibold text-vert-fonce underline">
                  Traiter les demandes
                </Link>
              </li>
            )}
            {data.rdvJour.map((r) => (
              <li key={`rdv${r.id}`}>
                <span className="font-medium">Rendez-vous aujourd'hui à {r.heure}</span> ·{" "}
                <Link
                  to="/clients/$id"
                  params={{ id: String(r.prospect_id) }}
                  className="font-semibold text-vert-fonce underline"
                >
                  {r.enseigne ?? "Sans nom"} : ouvrir la fiche
                </Link>
                <Button
                  size="sm"
                  variant="outline"
                  className="ml-2 h-7"
                  disabled={rdvFait.isPending}
                  onClick={() => rdvFait.mutate(r.id)}
                >
                  Marquer comme fait
                </Button>
              </li>
            ))}
            {data.relancesRetard.map((r) => (
              <li key={`rel${r.id}`}>
                <span className="font-medium">
                  Relance en retard{r.type ? ` (${r.type})` : ""}, prévue le {dateFr(r.echeance)}
                </span>{" "}
                ·{" "}
                <Link
                  to="/clients/$id"
                  params={{ id: String(r.prospect_id) }}
                  className="font-semibold text-vert-fonce underline"
                >
                  {r.enseigne ?? "Sans nom"} : ouvrir la fiche
                </Link>
                <Button
                  size="sm"
                  variant="outline"
                  className="ml-2 h-7"
                  disabled={relanceFaite.isPending}
                  onClick={() => relanceFaite.mutate(r.id)}
                >
                  Marquer comme fait
                </Button>
              </li>
            ))}
            {data.mailsErreur.map((m) => (
              <li key={`mail${m.id}`}>
                <span className="font-medium">Mail en erreur</span> ·{" "}
                {m.prospect_id != null ? (
                  <Link
                    to="/clients/$id"
                    params={{ id: String(m.prospect_id) }}
                    className="font-semibold text-vert-fonce underline"
                  >
                    {m.enseigne ?? "Sans nom"} : ouvrir la fiche
                  </Link>
                ) : (
                  "commerce inconnu"
                )}
                {m.objet ? ` · « ${m.objet} »` : ""}
                {m.message_erreur ? ` · ${m.message_erreur}` : ""}
                <Button
                  size="sm"
                  variant="outline"
                  className="ml-2 h-7"
                  disabled={marquer.isPending}
                  onClick={() => marquer.mutate({ type: "mail", id: m.id })}
                >
                  Marquer comme traité
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <Carte titre="Ma tournée du jour">
          {data.etapes.length === 0 ? (
            <>
              <p className="mb-3 text-sm text-muted-foreground">
                Aucune tournée validée aujourd'hui.
              </p>
              <Link to="/journee/tournee" className={buttonVariants()}>
                Construire ma tournée
              </Link>
            </>
          ) : (
            <>
              <p className="mb-3 text-sm">
                {data.etapes.length} commerce{data.etapes.length > 1 ? "s" : ""} prévu
                {data.etapes.length > 1 ? "s" : ""} aujourd'hui.
              </p>
              <Link to="/journee/du-jour" className={buttonVariants()}>
                Voir ma tournée
              </Link>
            </>
          )}
        </Carte>

        <Carte titre="Actions du jour" fort>
          {data.actions.length === 0 ? (
            <p className="text-sm text-muted-foreground">Rien à faire aujourd'hui ni en retard.</p>
          ) : (
            <ul className="divide-y text-sm">
              {data.actions.map((a) => (
                <li key={a.id} className="flex items-baseline justify-between gap-3 py-2">
                  <span>
                    {a.prospect_id != null ? (
                      <Link
                        to="/clients/$id"
                        params={{ id: String(a.prospect_id) }}
                        className="underline-offset-2 hover:underline"
                      >
                        {a.action ?? a.type}
                      </Link>
                    ) : (
                      (a.action ?? a.type)
                    )}
                  </span>
                  <span className="whitespace-nowrap text-xs text-muted-foreground">
                    {a.type}
                    {a.date_action ? ` · ${jourCourt(a.date_action)}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Carte>
        <Carte titre={`Ma prospection : ${moisEnLettres(data.jour)}`}>
          {data.objectifMois == null ? (
            <p className="text-sm text-muted-foreground">
              Aucun objectif fixé pour ce mois par la direction. Vos visites comptées :{" "}
              {data.vusMois}.
            </p>
          ) : (
            <dl className="grid grid-cols-3 gap-3 text-sm">
              <div>
                <dt className="text-muted-foreground">Vus</dt>
                <dd className="font-display text-2xl font-bold text-vert">
                  {data.vusMois}
                  <span className="text-sm font-normal text-muted-foreground">
                    {" "}
                    sur {data.objectifMois}
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Reste</dt>
                <dd className="font-display text-2xl font-bold text-vert">{reste} commerces</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Rythme indicatif</dt>
                <dd className="font-display text-2xl font-bold text-vert">
                  {rythme} par jour ouvré
                </dd>
              </div>
            </dl>
          )}
          <p className="mt-3 text-sm">
            Visites du jour : <strong>{data.vusJour}</strong>
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            Comptent : Reçu, Repassez, Refus. Ne comptent pas : Absent, Interrompue. L'objectif est
            fixé au mois par la direction. Le rythme ne retire pas les jours fériés.
          </p>
        </Carte>

        <Carte titre="Demandes reçues">
          {data.demandes.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune demande à traiter.</p>
          ) : (
            <>
              <ul className="divide-y text-sm">
                {data.demandes.map((d) => (
                  <li key={d.id} className="py-2">
                    <div className="font-semibold">{d.enseigne ?? "Commerce sans nom"}</div>
                    <div className="text-muted-foreground">
                      {[d.metier, d.commune_saisie].filter(Boolean).join(" · ")}
                      {d.recue_le ? ` · reçue ${jourCourt(d.recue_le)}` : ""}
                    </div>
                  </li>
                ))}
              </ul>
              <Link to="/journee/demandes" className={buttonVariants({ size: "sm" }) + " mt-3"}>
                Traiter
              </Link>
            </>
          )}
        </Carte>
      </div>
    </Shell>
  );
}
