import { useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { dateFr, peutAgir, useArguments, useDerniereVisite, useFiche } from "@/lib/fiche";

export const Route = createFileRoute("/_app/clients/$id/compte-rendu")({
  component: Page,
});

const selectCls =
  "h-10 w-full rounded-md border border-input bg-white px-3 text-sm disabled:opacity-60";
const EQUIPEMENTS: { k: string; label: string }[] = [
  { k: "froid_ancien", label: "Froid ancien ou gaz R404A" },
  { k: "vitrines_ouvertes", label: "Vitrines ouvertes" },
  { k: "four_ancien", label: "Four ancien" },
  { k: "hausse_evoquee", label: "Hausse de facture évoquée" },
  { k: "diag_sans_suite", label: "Diagnostic CMA ou CCI sans suite" },
  { k: "remplacement_prevu", label: "Remplacement de matériel prévu" },
];

function Page() {
  const { id } = Route.useParams();
  const pid = Number(id);
  const { profil } = useAuth();
  const qc = useQueryClient();
  const f = useFiche(pid).data;
  const visite = useDerniereVisite(pid);
  const args = useArguments(f?.metier_id ?? null);
  const agir = peutAgir(profil?.role);
  const v = visite.data;

  const [local, setLocal] = useState("");
  const [linky, setLinky] = useState("Manquant");
  const [facture, setFacture] = useState("");
  const [contrat, setContrat] = useState("");
  const [base, setBase] = useState(false);
  const [equip, setEquip] = useState<Record<string, boolean>>({});
  const [utilises, setUtilises] = useState<string[]>([]);
  const [decisif, setDecisif] = useState("");
  const [erreur, setErreur] = useState("");
  const [ok, setOk] = useState(false);

  useEffect(() => {
    if (!v) return;
    setLocal(v.statut_local ?? "");
    setLinky(v.accord_linky ?? "Manquant");
    setFacture(v.facture_annuelle_ht != null ? String(v.facture_annuelle_ht) : "");
    setContrat(v.type_contrat ?? "");
    setBase(v.option_base === true);
    const r = v as unknown as Record<string, unknown>;
    const e: Record<string, boolean> = {};
    for (const q of EQUIPEMENTS) e[q.k] = r[q.k] === true;
    setEquip(e);
    setUtilises(v.arguments_utilises ?? []);
    setDecisif(v.argument_decisif ?? "");
  }, [v]);

  if (visite.isLoading) return <p className="text-sm text-muted-foreground">Chargement…</p>;
  if (!v)
    return (
      <section className="rounded-lg border bg-white p-5 text-sm">
        <p className="mb-3">
          Aucune visite validée pour cette fiche : le compte rendu s'ouvre après la validation.
        </p>
        {agir && (
          <Link to="/journee/visite/$id" params={{ id }} className={buttonVariants()}>
            Valider la visite
          </Link>
        )}
      </section>
    );

  const liste = args.data ?? [];
  const connus = new Set(liste.map((a) => a.code));
  const invalides = utilises.filter((c) => !connus.has(c));
  const basculer = (code: string) => {
    setOk(false);
    setUtilises((u) => {
      const suite = u.includes(code) ? u.filter((x) => x !== code) : [...u, code];
      if (!suite.includes(decisif)) setDecisif("");
      return suite;
    });
  };

  async function enregistrer(e: FormEvent) {
    e.preventDefault();
    setErreur("");
    setOk(false);
    const montant = facture.trim() ? Number(facture.replace(",", ".")) : null;
    if (montant !== null && !(montant > 0))
      return setErreur("La facture annuelle doit être supérieure à 0.");
    if (decisif && !utilises.includes(decisif))
      return setErreur("L'argument décisif doit faire partie des arguments utilisés.");
    const { error } = await supabase
      .from("visites")
      .update({
        statut_local: local || null,
        accord_linky: linky,
        facture_annuelle_ht: montant,
        type_contrat: contrat || null,
        option_base: base,
        ...equip,
        arguments_utilises: utilises,
        argument_decisif: decisif || null,
      })
      .eq("id", (v as { id: number }).id);
    if (error) return setErreur(error.message);
    setOk(true);
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["fiche-visite-recente", pid] }),
      qc.invalidateQueries({ queryKey: ["fiche-scoring", pid] }),
    ]);
  }

  return (
    <form onSubmit={(e) => void enregistrer(e)} className="grid gap-5 lg:grid-cols-2">
      <section className="space-y-3 rounded-lg border bg-white p-5">
        <h3 className="text-lg font-semibold">Visite du {dateFr(v.fin_reelle ?? v.created_at)}</h3>
        <div>
          <Label>Issue</Label>
          <p className="rounded-md border bg-muted/40 px-3 py-2 text-sm">{v.issue}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            L'issue se règle à la validation de la visite ; ici on complète le compte rendu.
          </p>
        </div>
        <div>
          <Label htmlFor="local">Statut du local</Label>
          <select
            id="local"
            className={selectCls}
            disabled={!agir}
            value={local}
            onChange={(e) => setLocal(e.target.value)}
          >
            <option value="">— non renseigné —</option>
            <option>Propriétaire</option>
            <option>Locataire</option>
          </select>
        </div>
        <div>
          <Label htmlFor="linky">Accord Linky</Label>
          <select
            id="linky"
            className={selectCls}
            disabled={!agir}
            value={linky}
            onChange={(e) => setLinky(e.target.value)}
          >
            <option>Manquant</option>
            <option>Demandé</option>
            <option>Reçu</option>
          </select>
        </div>
        <div>
          <Label htmlFor="fact">Facture annuelle HT (€)</Label>
          <Input
            id="fact"
            inputMode="decimal"
            disabled={!agir}
            value={facture}
            onChange={(e) => setFacture(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="contrat">Contrat</Label>
          <select
            id="contrat"
            className={selectCls}
            disabled={!agir}
            value={contrat}
            onChange={(e) => setContrat(e.target.value)}
          >
            <option value="">— non renseigné —</option>
            <option>Je ne sais pas</option>
            <option>Tarif réglementé</option>
            <option>Offre de marché</option>
          </select>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            disabled={!agir}
            checked={base}
            onChange={(e) => setBase(e.target.checked)}
          />
          Option Base
        </label>
      </section>

      <div className="space-y-5">
        <section className="rounded-lg border bg-white p-5">
          <h3 className="mb-2 text-lg font-semibold">Équipements et déclencheurs</h3>
          <div className="space-y-1.5 text-sm">
            {EQUIPEMENTS.map((q) => (
              <label key={q.k} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  disabled={!agir}
                  checked={equip[q.k] === true}
                  onChange={(e) => setEquip((x) => ({ ...x, [q.k]: e.target.checked }))}
                />
                {q.label}
              </label>
            ))}
          </div>
        </section>
        <section className="rounded-lg border bg-white p-5">
          <h3 className="mb-2 text-lg font-semibold">Arguments utilisés</h3>
          {args.isLoading ? (
            <p className="text-sm text-muted-foreground">Chargement…</p>
          ) : (
            <div className="space-y-1.5 text-sm">
              {liste.map((a) => (
                <label key={a.code} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    disabled={!agir}
                    checked={utilises.includes(a.code)}
                    onChange={() => basculer(a.code)}
                  />
                  {a.libelle ?? a.code}
                </label>
              ))}
              {invalides.map((c) => (
                <label key={c} className="flex items-center gap-2 text-destructive">
                  <input type="checkbox" disabled={!agir} checked onChange={() => basculer(c)} />
                  {c} (ne vaut plus pour ce métier)
                </label>
              ))}
            </div>
          )}
          <div className="mt-3">
            <Label htmlFor="decisif">Argument décisif (facultatif)</Label>
            <select
              id="decisif"
              className={selectCls}
              disabled={!agir}
              value={decisif}
              onChange={(e) => setDecisif(e.target.value)}
            >
              <option value="">— aucun —</option>
              {utilises.map((c) => (
                <option key={c} value={c}>
                  {liste.find((a) => a.code === c)?.libelle ?? c}
                </option>
              ))}
            </select>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            À cocher pour toutes les issues, pas seulement « Reçu ». L'argument décisif doit faire
            partie des arguments utilisés.
          </p>
        </section>
      </div>

      <div className="lg:col-span-2">
        {erreur && <p className="mb-2 text-sm text-destructive">{erreur}</p>}
        {ok && <p className="mb-2 text-sm text-vert-fonce">Compte rendu enregistré.</p>}
        {agir ? (
          <Button type="submit">Enregistrer le compte rendu</Button>
        ) : (
          <p className="text-sm text-muted-foreground">Lecture seule pour votre rôle.</p>
        )}
      </div>
    </form>
  );
}
