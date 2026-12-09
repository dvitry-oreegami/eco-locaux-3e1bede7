import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Shell } from "@/components/eco/Shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { jourCourt } from "@/lib/dates";
import { ajouterALaTournee } from "@/lib/tournee";

export const Route = createFileRoute("/_app/journee/demandes")({
  head: () => ({ meta: [{ title: "Demandes reçues · Eco-Locaux" }] }),
  component: Page,
});

type Demande = {
  id: number;
  enseigne: string | null;
  nom: string | null;
  prospect_id: number | null;
  gerant: string | null;
  adresse: string | null;
  code_postal: string | null;
  metier: string | null;
  commune_saisie: string | null;
  disponibilite_visite: string | null;
  message: string | null;
  attribuee_le: string | null;
  a_traiter_le: string | null;
};

type Retour = {
  ok: boolean;
  prospect_id: number;
  cree: boolean;
  visible: boolean;
  doublon?: boolean;
};

function Page() {
  const { profil } = useAuth();
  const moi = profil?.id;
  const qc = useQueryClient();
  const [info, setInfo] = useState("");
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState<number | null>(null);
  const [refus, setRefus] = useState<number | null>(null);
  const [motif, setMotif] = useState("");

  const demandes = useQuery({
    queryKey: ["demandes-recues", moi],
    enabled: moi != null,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("demandes_entrantes")
        .select(
          "id,enseigne,nom,prospect_id,gerant,adresse,code_postal,metier,commune_saisie,disponibilite_visite,message,attribuee_le,a_traiter_le",
        )
        .eq("commercial_alerte_id", moi as number)
        .in("traitement", ["Attribuée", "Qualifiée"])
        .order("recue_le", { ascending: false });
      if (error) throw new Error(error.message);
      return (data ?? []) as Demande[];
    },
  });

  async function rafraichir() {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["demandes-recues"] }),
      qc.invalidateQueries({ queryKey: ["journee"] }),
    ]);
  }

  async function creer(d: Demande, tournee: boolean) {
    setErreur("");
    setInfo("");
    setOccupe(d.id);
    const { data, error } = await supabase.rpc("creer_fiche_depuis_demande", { p_demande: d.id });
    if (error) {
      setOccupe(null);
      return setErreur(error.message);
    }
    const r = data as unknown as Retour;
    let message = r.cree
      ? "Fiche créée."
      : r.doublon
        ? "Cette fiche existait déjà : la demande y est rattachée."
        : "La demande est rattachée à la fiche existante.";
    if (!r.visible) {
      message += " Un autre commercial suit cette fiche : demandez-la au manager.";
    } else if (tournee) {
      const e = await ajouterALaTournee(moi as number, r.prospect_id);
      message += e ? ` Ajout à la tournée impossible : ${e}` : " Ajoutée à votre tournée du jour.";
    }
    setOccupe(null);
    setInfo(message);
    await rafraichir();
  }

  async function sansSuite(d: Demande) {
    setErreur("");
    setInfo("");
    if (!motif.trim()) return setErreur("Indiquez un motif.");
    setOccupe(d.id);
    const { error } = await supabase.rpc("classer_demande_sans_suite", {
      p_demande: d.id,
      p_motif: motif.trim(),
    });
    setOccupe(null);
    if (error) return setErreur(error.message);
    setRefus(null);
    setMotif("");
    setInfo("Demande classée sans suite. Le commerçant n'est pas prévenu.");
    await rafraichir();
  }

  const liste = demandes.data ?? [];

  return (
    <Shell
      titre="Demandes reçues"
      sousTitre="Demandes de visite venues du site, attribuées à vous."
    >
      {erreur && (
        <p className="mb-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive">{erreur}</p>
      )}
      {info && <p className="mb-4 rounded-md bg-vert/10 p-3 text-sm text-vert">{info}</p>}
      {demandes.isLoading ? (
        <p className="text-sm text-muted-foreground">Chargement…</p>
      ) : demandes.error ? (
        <p className="text-sm text-destructive">Impossible de charger les demandes.</p>
      ) : liste.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucune demande à traiter.</p>
      ) : (
        <ul className="space-y-3">
          {liste.map((d) => (
            <li key={d.id} className="rounded-lg border bg-white p-4 text-sm">
              <div className="font-semibold">
                {d.prospect_id ? (
                  <Link
                    to="/clients/$id"
                    params={{ id: String(d.prospect_id) }}
                    className="text-vert-fonce underline"
                  >
                    {d.enseigne ?? d.nom ?? "Commerce sans nom"}
                  </Link>
                ) : (
                  (d.enseigne ?? d.nom ?? "Commerce sans nom")
                )}
                {[d.metier, d.commune_saisie].filter(Boolean).length > 0 &&
                  ` · ${[d.metier, d.commune_saisie].filter(Boolean).join(" · ")}`}
              </div>
              <div className="mt-1 text-muted-foreground">
                {d.adresse
                  ? `Adresse : ${d.adresse}${d.code_postal ? `, ${d.code_postal}` : ""}. `
                  : ""}
                {d.gerant ? `Gérant : ${d.gerant}. ` : ""}
                {d.nom && d.enseigne && d.nom !== d.gerant ? `Contact : ${d.nom}. ` : ""}
                {d.disponibilite_visite ? `Disponibilité : ${d.disponibilite_visite}. ` : ""}
                {d.message ? `Message : ${d.message}. ` : ""}
                {d.attribuee_le
                  ? `Attribuée par la direction${d.a_traiter_le ? ` pour le ${jourCourt(d.a_traiter_le)}` : ""}.`
                  : ""}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" disabled={occupe === d.id} onClick={() => void creer(d, true)}>
                  Créer la fiche et l'ajouter à ma tournée
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={occupe === d.id}
                  onClick={() => void creer(d, false)}
                >
                  Créer la fiche seule
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setRefus(refus === d.id ? null : d.id)}
                >
                  Pas de suite
                </Button>
              </div>
              {refus === d.id && (
                <div className="mt-3 max-w-md space-y-2">
                  <Label htmlFor={`m${d.id}`}>Motif</Label>
                  <Input id={`m${d.id}`} value={motif} onChange={(e) => setMotif(e.target.value)} />
                  <Button size="sm" disabled={occupe === d.id} onClick={() => void sansSuite(d)}>
                    Classer sans suite
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-5 text-xs text-muted-foreground">
        Le commerçant n'est pas prévenu : le commercial ou le manager le rappelle. Si la fiche
        existe déjà, la demande y est rattachée ; si un autre commercial la suit, demandez-la au
        manager.
      </p>
    </Shell>
  );
}
