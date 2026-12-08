import { useQueryClient } from "@tanstack/react-query";
import { Link, Outlet, createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Shell } from "@/components/eco/Shell";
import { Button, buttonVariants } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { bloque, dateFr, heureFr, peutAgir, STATUTS, useFiche, useScoring } from "@/lib/fiche";

export const Route = createFileRoute("/_app/clients/$id")({
  head: () => ({ meta: [{ title: "Fiche client · Eco-Locaux" }] }),
  component: Page,
});

const ONGLETS: { to: string; label: string; pret: boolean }[] = [
  { to: "", label: "Vue d'ensemble", pret: true },
  { to: "/informations", label: "Informations", pret: true },
  { to: "/compte-rendu", label: "Compte rendu", pret: false },
  { to: "/relances", label: "Relances", pret: true },
  { to: "/rendez-vous", label: "Rendez-vous", pret: true },
  { to: "/offre", label: "Offre", pret: false },
  { to: "/mail", label: "Mail", pret: false },
  { to: "/facture", label: "Facture", pret: false },
  { to: "/historique", label: "Historique", pret: true },
  { to: "/donnees-publiques", label: "Données publiques", pret: false },
];

function Page() {
  const { id } = Route.useParams();
  const pid = Number(id);
  const { profil } = useAuth();
  const qc = useQueryClient();
  const fiche = useFiche(pid);
  const scoring = useScoring(pid);
  const [erreur, setErreur] = useState("");
  const [confirme, setConfirme] = useState(false);
  const f = fiche.data;
  const motifBlocage = bloque(f);
  const agir = peutAgir(profil?.role);
  const peutLever = profil?.role === "Manager" || profil?.role === "Maintenance";

  async function changerStatut(statut: string) {
    setErreur("");
    const { error } = await supabase.from("prospects").update({ statut }).eq("id", pid);
    if (error) return setErreur(error.message);
    await qc.invalidateQueries({ queryKey: ["fiche", pid] });
  }

  async function leverDesinscription() {
    setErreur("");
    const { error } = await supabase.from("prospects").update({ desinscrit: false }).eq("id", pid);
    setConfirme(false);
    if (error) return setErreur(error.message);
    await qc.invalidateQueries({ queryKey: ["fiche", pid] });
  }

  return (
    <Shell titre="Fiche client">
      {fiche.isLoading ? (
        <p className="text-sm text-muted-foreground">Chargement…</p>
      ) : !f ? (
        <div className="text-sm">
          <p className="text-destructive">Fiche inconnue ou hors de vos droits.</p>
          <Link to="/clients" className="underline">
            Retour à Mes clients
          </Link>
        </div>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-orange font-display text-xl font-bold text-vert-fonce">
                {scoring.data?.score ?? "—"}
              </span>
              <div>
                <h2 className="text-2xl font-bold">{f.enseigne ?? "Sans nom"}</h2>
                <p className="text-sm text-muted-foreground">
                  {f.metiers?.metier ?? "Métier non renseigné"} ·{" "}
                  {f.communes?.commune ?? "commune ?"} · Donnée{" "}
                  {(f.qualite_donnee ?? scoring.data?.qualite_donnee ?? "absente").toLowerCase()}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <label className="text-sm">
                <span className="mr-2 font-medium">Statut</span>
                <select
                  className="h-10 rounded-md border border-input bg-white px-3 text-sm disabled:opacity-60"
                  value={f.statut ?? ""}
                  disabled={!agir}
                  onChange={(e) => void changerStatut(e.target.value)}
                >
                  {STATUTS.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                  {f.statut === "Effacé" && <option>Effacé</option>}
                </select>
              </label>
              {agir && (
                <Link to="/journee/visite/$id" params={{ id }} className={buttonVariants()}>
                  Valider la visite
                </Link>
              )}
            </div>
          </div>

          {motifBlocage && (
            <section className="mb-4 rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">
              <h3 className="mb-1 text-base font-semibold">
                {motifBlocage === "Désinscription"
                  ? "Ne souhaite plus recevoir d'e-mails"
                  : motifBlocage === "Opposition"
                    ? "Opposition à la prospection"
                    : "Fiche exclue"}
              </h3>
              {motifBlocage === "Désinscription" && (
                <p>
                  Demande enregistrée le {dateFr(f.desinscrit_le)}
                  {f.desinscrit_le ? ` à ${heureFr(f.desinscrit_le)}` : ""}. Aucun mail ne peut être
                  préparé ni envoyé à ce commerce.
                </p>
              )}
              {motifBlocage === "Opposition" && <p>Jamais noté, aucune action de contact.</p>}
              {motifBlocage === "Exclusion" && (
                <p>
                  Motif : {f.motif_exclusion ?? "non renseigné"}. Seule l'exclusion « Hors cible :
                  écarté après visualisation » peut être remise par le commercial ; les autres
                  levées sont réservées à la direction.
                </p>
              )}
              {motifBlocage === "Désinscription" && peutLever && (
                <div className="mt-3">
                  {confirme ? (
                    <div className="flex items-center gap-2">
                      <span>Lever la désinscription de ce commerce ?</span>
                      <Button size="sm" onClick={() => void leverDesinscription()}>
                        Confirmer la levée
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setConfirme(false)}>
                        Annuler
                      </Button>
                    </div>
                  ) : (
                    <Button size="sm" variant="outline" onClick={() => setConfirme(true)}>
                      Lever la désinscription
                    </Button>
                  )}
                  <p className="mt-2 text-xs text-muted-foreground">
                    Manager et Maintenance seulement, avec confirmation. Après la levée, le Manager
                    reste en lecture seule : les actions de contact sont réservées au commercial.
                  </p>
                </div>
              )}
            </section>
          )}
          {erreur && <p className="mb-3 text-sm text-destructive">{erreur}</p>}

          <nav className="mb-5 flex flex-wrap gap-1 border-b" aria-label="Onglets de la fiche">
            {ONGLETS.map((o) =>
              o.pret ? (
                <Link
                  key={o.label}
                  to={`/clients/$id${o.to}` as "/clients/$id"}
                  params={{ id }}
                  activeOptions={{ exact: true }}
                  className="-mb-px border-b-2 border-transparent px-3 py-2 text-sm font-medium hover:bg-muted/50"
                  activeProps={{ className: "border-orange text-vert-fonce font-semibold" }}
                >
                  {o.label}
                </Link>
              ) : (
                <span
                  key={o.label}
                  title="Écran livré au lot 3b"
                  className="px-3 py-2 text-sm text-muted-foreground/60"
                >
                  {o.label}
                </span>
              ),
            )}
          </nav>
          <Outlet />
        </>
      )}
    </Shell>
  );
}
