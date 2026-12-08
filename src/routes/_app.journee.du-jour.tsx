import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Shell } from "@/components/eco/Shell";
import { Button, buttonVariants } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { aujourdhui, dateParis } from "@/lib/dates";
import { useAuth } from "@/lib/auth";
import { useJournee } from "@/lib/journee";

export const Route = createFileRoute("/_app/journee/du-jour")({
  head: () => ({ meta: [{ title: "Ma tournée du jour · Eco-Locaux" }] }),
  component: Page,
});

type VisiteJour = { id: number; prospect_id: number; issue: string; fin_reelle: string };

/** Lien Google Maps pour au plus 4 arrêts (3 étapes intermédiaires maximum sur mobile). */
function lienMaps(adresses: string[]): string {
  const dest = adresses[adresses.length - 1] ?? "";
  const via = adresses.slice(0, -1).join("|");
  const q = new URLSearchParams({ api: "1", destination: dest, travelmode: "driving" });
  if (via) q.set("waypoints", via);
  return `https://www.google.com/maps/dir/?${q.toString()}`;
}

function Page() {
  const journee = useJournee();
  const { profil } = useAuth();
  const moiId = profil?.id;
  const qc = useQueryClient();
  const jour = aujourdhui();
  const [erreur, setErreur] = useState("");

  const visites = useQuery({
    queryKey: ["visites-du-jour", jour, journee.data?.etapes.length],
    enabled: journee.isSuccess,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("visites")
        .select("id,prospect_id,issue,fin_reelle")
        .not("issue", "is", null)
        .gte("fin_reelle", `${jour}T00:00:00Z`);
      if (error) throw new Error(error.message);
      return ((data ?? []) as VisiteJour[]).filter((v) => dateParis(v.fin_reelle) === jour);
    },
  });

  async function annuler(id: number) {
    setErreur("");
    const { error } = await supabase.rpc("annuler_visite", { p_visite: id });
    if (error) return setErreur(error.message);
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["visites-du-jour"] }),
      qc.invalidateQueries({ queryKey: ["journee"] }),
    ]);
  }

  async function retirer(prospectId: number) {
    setErreur("");
    const { error } = await supabase
      .from("tournee_etapes")
      .delete()
      .eq("commercial_id", journee.data ? (moiId as number) : -1)
      .eq("jour", jour)
      .eq("prospect_id", prospectId);
    if (error) return setErreur("Retrait impossible : " + error.message);
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["journee"] }),
      qc.invalidateQueries({ queryKey: ["tournee-existante"] }),
    ]);
  }

  const etapes = journee.data?.etapes ?? [];
  const parQuatre: string[][] = [];
  for (let i = 0; i < etapes.length; i += 4) {
    parQuatre.push(
      etapes
        .slice(i, i + 4)
        .map((e) => e.prospects?.adresse ?? "")
        .filter(Boolean),
    );
  }

  return (
    <Shell
      titre="Ma tournée du jour"
      sousTitre={`${etapes.length} commerce${etapes.length > 1 ? "s" : ""}, dans l'ordre de passage proposé.`}
      action={
        <Link to="/journee/tournee" className={buttonVariants({ variant: "outline" })}>
          Modifier ma tournée
        </Link>
      }
    >
      {erreur && (
        <p className="mb-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive">{erreur}</p>
      )}
      {journee.isLoading ? (
        <p className="text-sm text-muted-foreground">Chargement…</p>
      ) : etapes.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucune tournée validée aujourd'hui.</p>
      ) : (
        <>
          <ol className="divide-y rounded-lg border bg-white">
            {etapes.map((e) => {
              const v = (visites.data ?? []).find((x) => x.prospect_id === e.prospect_id);
              return (
                <li key={e.prospect_id} className="flex flex-wrap items-center gap-3 p-4">
                  <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-vert font-display font-bold text-white">
                    {e.ordre}
                  </span>
                  <div className="min-w-0 flex-1 text-sm">
                    <div className="font-semibold">{e.prospects?.enseigne ?? "Sans nom"}</div>
                    <div className="text-muted-foreground">
                      {[e.prospects?.metiers?.metier, e.prospects?.adresse ?? "Adresse inconnue"]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  </div>
                  <Link
                    to="/clients/$id"
                    params={{ id: String(e.prospect_id) }}
                    className={buttonVariants({ size: "sm", variant: "outline" })}
                  >
                    Ouvrir la fiche
                  </Link>
                  {v ? (
                    <div className="flex items-center gap-3 text-sm">
                      <span className="font-semibold text-vert">Visite validée : {v.issue}</span>
                      <Button size="sm" variant="outline" onClick={() => void annuler(v.id)}>
                        Annuler cette visite
                      </Button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <Link
                        to="/journee/visite/$id"
                        params={{ id: String(e.prospect_id) }}
                        className={buttonVariants({ size: "sm" })}
                      >
                        Valider la visite
                      </Link>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void retirer(e.prospect_id)}
                      >
                        Retirer de ma tournée
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          <section className="mt-5 rounded-lg border bg-white p-4 text-sm">
            <h2 className="mb-2 text-lg">Itinéraire</h2>
            <div className="flex flex-wrap gap-2">
              {parQuatre.map((adr, i) => (
                <a
                  key={i}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                  href={lienMaps(adr)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    // Google refuse de s'afficher dans un cadre (aperçu Lovable) : on ouvre un vrai onglet.
                    e.preventDefault();
                    const url = lienMaps(adr);
                    const w = window.open(url, "_blank", "noopener,noreferrer");
                    if (!w) {
                      try {
                        (window.top ?? window).location.href = url;
                      } catch {
                        window.location.href = url;
                      }
                    }
                  }}
                >
                  Ouvrir dans Google Maps : arrêts {i * 4 + 1} à {i * 4 + adr.length}
                </a>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Google Maps par parties de 4 arrêts (limite de 3 étapes intermédiaires sur mobile). La
              carte intégrée et la fiche client arrivent dans les lots suivants.
            </p>
          </section>
        </>
      )}
    </Shell>
  );
}
