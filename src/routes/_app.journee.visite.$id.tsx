import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Shell } from "@/components/eco/Shell";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { ISSUES_COMPTEES } from "@/lib/journee";

export const Route = createFileRoute("/_app/journee/visite/$id")({
  head: () => ({ meta: [{ title: "Valider la visite · Eco-Locaux" }] }),
  component: Page,
});

const ISSUES = [
  { valeur: "Reçu", libelle: "Reçu" },
  { valeur: "Refus avec motif", libelle: "Refus" },
  { valeur: "Repassez", libelle: "Repassez" },
  { valeur: "Absent", libelle: "Absent" },
  { valeur: "Interrompue", libelle: "Interrompue" },
];
const MOTIFS = [
  "Déjà équipé / déjà accompagné",
  "Pas le temps / pas maintenant",
  "Pas confiance / méfiance démarcheurs",
  "Locataire, décision du propriétaire",
  "Autre (à préciser)",
];
const selectCls = "h-10 w-full rounded-md border border-input bg-white px-3 text-sm";

type Fiche = { id: number; enseigne: string | null; adresse: string | null; statut: string | null };

function Page() {
  const { id } = Route.useParams();
  const pid = Number(id);
  const qc = useQueryClient();
  const [issue, setIssue] = useState("");
  const [motif, setMotif] = useState("");
  const [precision, setPrecision] = useState("");
  const [passage, setPassage] = useState("");
  const [local, setLocal] = useState("");
  const [linky, setLinky] = useState("Manquant");
  const [facture, setFacture] = useState("");
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [fait, setFait] = useState<{
    visite: number;
    avant: string | null;
    apres: string | null;
    issue: string;
  } | null>(null);
  const [annulee, setAnnulee] = useState(false);

  const fiche = useQuery({
    queryKey: ["fiche-visite", pid],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("prospects")
        .select("id,enseigne,adresse,statut")
        .eq("id", pid)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data as Fiche | null;
    },
  });

  async function valider(e: FormEvent) {
    e.preventDefault();
    setErreur("");
    if (!issue) return setErreur("Choisissez l'issue de la visite.");
    if (issue === "Refus avec motif" && !motif) return setErreur("Indiquez le motif du refus.");
    if (issue === "Reçu" && facture && !(Number(facture.replace(",", ".")) > 0))
      return setErreur("La facture annuelle doit être un montant supérieur à 0.");
    setOccupe(true);
    const avant = fiche.data?.statut ?? null;
    const { data, error } = await supabase.rpc("valider_visite", {
      p_prospect: pid,
      p_issue: issue,
      p_motif: issue === "Refus avec motif" ? motif : undefined,
      p_precision: issue === "Refus avec motif" && precision.trim() ? precision.trim() : undefined,
      p_passage: issue === "Repassez" && passage ? new Date(passage).toISOString() : undefined,
    });
    if (error) {
      setOccupe(false);
      return setErreur(error.message);
    }
    const visite = data as number;
    if (issue === "Reçu") {
      const maj: Record<string, string | number> = { accord_linky: linky };
      if (local) maj["statut_local"] = local;
      if (facture) maj["facture_annuelle_ht"] = Number(facture.replace(",", "."));
      const r = await supabase.from("visites").update(maj).eq("id", visite);
      if (r.error)
        setErreur(
          "Visite validée, mais les détails n'ont pas été enregistrés : " + r.error.message,
        );
    }
    const apres = await supabase.from("prospects").select("statut").eq("id", pid).maybeSingle();
    setOccupe(false);
    setFait({
      visite,
      avant,
      apres: (apres.data as { statut: string | null } | null)?.statut ?? null,
      issue,
    });
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["journee"] }),
      qc.invalidateQueries({ queryKey: ["visites-du-jour"] }),
    ]);
  }

  async function annuler() {
    if (!fait) return;
    setErreur("");
    const { error } = await supabase.rpc("annuler_visite", { p_visite: fait.visite });
    if (error) return setErreur(error.message);
    setAnnulee(true);
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["journee"] }),
      qc.invalidateQueries({ queryKey: ["visites-du-jour"] }),
    ]);
  }

  const f = fiche.data;

  return (
    <Shell
      titre="Valider la visite"
      sousTitre={f ? `${f.enseigne ?? "Sans nom"}${f.adresse ? " · " + f.adresse : ""}` : undefined}
    >
      {fiche.isLoading ? (
        <p className="text-sm text-muted-foreground">Chargement…</p>
      ) : !f ? (
        <p className="text-sm text-destructive">Fiche inconnue ou hors de vos droits.</p>
      ) : fait ? (
        <section className="max-w-xl rounded-lg border bg-white p-5 text-sm">
          <h2 className="mb-2 text-lg">{annulee ? "Visite annulée" : "Visite validée"}</h2>
          {annulee ? (
            <p>Le statut précédent est rétabli ({fait.avant ?? "aucun"}).</p>
          ) : (
            <ul className="space-y-1">
              <li>
                Issue : <strong>{fait.issue}</strong>
              </li>
              <li>
                Statut avant : {fait.avant ?? "aucun"} · après : {fait.apres ?? "aucun"}
              </li>
              <li>
                Compteur du mois :{" "}
                {ISSUES_COMPTEES.includes(fait.issue)
                  ? "+1"
                  : "inchangé (cette issue ne compte pas)"}
              </li>
            </ul>
          )}
          {erreur && <p className="mt-3 text-destructive">{erreur}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <Link to="/journee/du-jour" className={buttonVariants()}>
              Retour à ma tournée
            </Link>
            {!annulee && (
              <Link
                to="/clients/$id"
                params={{ id: String(pid) }}
                className={buttonVariants({ variant: "outline" })}
              >
                Ouvrir la fiche du commerce
              </Link>
            )}
            {!annulee && (
              <Button variant="outline" onClick={() => void annuler()}>
                Annuler cette visite
              </Button>
            )}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Annulation possible le jour même : le statut précédent est rétabli.
          </p>
        </section>
      ) : (
        <form
          onSubmit={(e) => void valider(e)}
          className="max-w-xl space-y-5 rounded-lg border bg-white p-5"
        >
          {erreur && (
            <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{erreur}</p>
          )}
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Issue de la visite</legend>
            <div className="flex flex-wrap gap-2">
              {ISSUES.map((i) => (
                <label
                  key={i.valeur}
                  className={`cursor-pointer rounded-md border px-3 py-2 text-sm has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-vert-fonce ${issue === i.valeur ? "border-vert bg-vert text-white" : "bg-white"}`}
                >
                  <input
                    type="radio"
                    name="issue"
                    className="sr-only"
                    checked={issue === i.valeur}
                    onChange={() => setIssue(i.valeur)}
                  />
                  {i.libelle}
                </label>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              « Absent » et « Interrompue » ne comptent pas dans l'objectif du mois.
            </p>
          </fieldset>

          {issue === "Refus avec motif" && (
            <div className="space-y-3">
              <div>
                <Label htmlFor="motif">Motif du refus</Label>
                <select
                  id="motif"
                  className={selectCls}
                  value={motif}
                  onChange={(e) => setMotif(e.target.value)}
                >
                  <option value="">Choisir…</option>
                  {MOTIFS.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </div>
              <div>
                <Label htmlFor="prec">Précision (facultatif)</Label>
                <Input id="prec" value={precision} onChange={(e) => setPrecision(e.target.value)} />
              </div>
            </div>
          )}

          {issue === "Repassez" && (
            <div>
              <Label htmlFor="pas">Nouveau passage (facultatif)</Label>
              <Input
                id="pas"
                type="datetime-local"
                value={passage}
                onChange={(e) => setPassage(e.target.value)}
              />
            </div>
          )}

          {issue === "Reçu" && (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold">Si l'issue est « Reçu »</h3>
              <div>
                <Label htmlFor="loc">Statut du local</Label>
                <select
                  id="loc"
                  className={selectCls}
                  value={local}
                  onChange={(e) => setLocal(e.target.value)}
                >
                  <option value="">Non précisé</option>
                  <option>Propriétaire</option>
                  <option>Locataire</option>
                </select>
              </div>
              <div>
                <Label htmlFor="lin">Accord Linky</Label>
                <select
                  id="lin"
                  className={selectCls}
                  value={linky}
                  onChange={(e) => setLinky(e.target.value)}
                >
                  <option>Manquant</option>
                  <option>Demandé</option>
                  <option>Reçu</option>
                </select>
              </div>
              <div>
                <Label htmlFor="fac">Facture annuelle d'électricité HT (€)</Label>
                <Input
                  id="fac"
                  inputMode="decimal"
                  placeholder="montant"
                  value={facture}
                  onChange={(e) => setFacture(e.target.value)}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Le compte rendu complet se remplit dans la fiche client.
              </p>
            </div>
          )}

          <div className="flex items-center gap-3">
            <Button type="submit" disabled={occupe}>
              Valider la visite
            </Button>
            <Link to="/journee/du-jour" className={buttonVariants({ variant: "outline" })}>
              Retour
            </Link>
          </div>
          <p className="text-xs text-muted-foreground">
            Statut actuel : {f.statut ?? "aucun"}. Un statut d'offre ou de signature n'est pas
            écrasé par une nouvelle visite ; la visite compte quand même. Double validation refusée.
          </p>
        </form>
      )}
    </Shell>
  );
}
