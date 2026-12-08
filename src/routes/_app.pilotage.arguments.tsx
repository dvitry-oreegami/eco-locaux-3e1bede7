import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_app/pilotage/arguments")({
  component: Page,
});

type Arg = {
  code: string;
  libelle: string | null;
  source: string | null;
  ordre: number | null;
  actif: boolean;
  tous_metiers: boolean;
  statut: string;
};
type Lien = { argument_code: string; metier_id: number; avertissement: string | null };
type Metier = { id: number; metier: string };
type Form = {
  nouveau: boolean;
  code: string;
  libelle: string;
  source: string;
  statut: string;
  ordre: string;
  actif: boolean;
  tous: boolean;
  metiers: Record<number, string | null>; // id -> avertissement (null = non concerné)
};
const selectCls = "h-10 rounded-md border border-input bg-white px-3 text-sm";

function Page() {
  const qc = useQueryClient();
  const [form, setForm] = useState<Form | null>(null);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [suppr, setSuppr] = useState(false);

  const d = useQuery({
    queryKey: ["direction-arguments"],
    queryFn: async () => {
      const [a, l, m] = await Promise.all([
        supabase
          .from("arguments_commerciaux")
          .select("code,libelle,source,ordre,actif,tous_metiers,statut")
          .order("ordre"),
        supabase.from("arguments_metiers").select("argument_code,metier_id,avertissement"),
        supabase.from("metiers").select("id,metier").eq("couvert", true).order("id"),
      ]);
      for (const x of [a, l, m]) if (x.error) throw new Error(x.error.message);
      return {
        args: (a.data ?? []) as unknown as Arg[],
        liens: (l.data ?? []) as unknown as Lien[],
        metiers: (m.data ?? []) as unknown as Metier[],
      };
    },
  });

  function ouvrir(a: Arg | null) {
    setErr("");
    setMsg("");
    setSuppr(false);
    const liens = (d.data?.liens ?? []).filter((x) => x.argument_code === a?.code);
    setForm({
      nouveau: !a,
      code: a?.code ?? "",
      libelle: a?.libelle ?? "",
      source: a?.source ?? "",
      statut: a?.statut ?? "À valider",
      ordre: String(a?.ordre ?? (d.data?.args.length ?? 0) + 1),
      actif: a?.actif ?? true,
      tous: a?.tous_metiers ?? false,
      metiers: Object.fromEntries(liens.map((x) => [x.metier_id, x.avertissement ?? ""])),
    });
  }

  async function enregistrer() {
    if (!form) return;
    setErr("");
    setMsg("");
    const code = form.code.trim().toUpperCase();
    if (!/^[A-Z0-9_]{2,40}$/.test(code))
      return setErr("Code : 2 à 40 caractères, majuscules, chiffres ou _.");
    if (!form.libelle.trim()) return setErr("Le texte de l'argument est obligatoire.");
    const ordre = Number(form.ordre);
    if (!Number.isInteger(ordre) || ordre < 0) return setErr("Ordre : entier positif.");
    if (!form.tous && Object.keys(form.metiers).length === 0)
      return setErr("Choisissez au moins un métier, ou « Tous les métiers ».");
    const ligne = {
      code,
      libelle: form.libelle.trim(),
      source: form.source.trim() || null,
      statut: form.statut,
      ordre,
      actif: form.actif,
      tous_metiers: form.tous,
    };
    const r = form.nouveau
      ? await supabase.from("arguments_commerciaux").insert(ligne)
      : await supabase.from("arguments_commerciaux").update(ligne).eq("code", code);
    if (r.error) return setErr(r.error.message);
    const del = await supabase.from("arguments_metiers").delete().eq("argument_code", code);
    if (del.error) return setErr(del.error.message);
    if (!form.tous) {
      const lignes = Object.entries(form.metiers).map(([id, av]) => ({
        argument_code: code,
        metier_id: Number(id),
        avertissement: av?.trim() ? av.trim() : null,
      }));
      const ins = await supabase.from("arguments_metiers").insert(lignes);
      if (ins.error) return setErr(ins.error.message);
    }
    setForm(null);
    setMsg("Argument enregistré.");
    await qc.invalidateQueries({ queryKey: ["direction-arguments"] });
  }

  async function supprimer() {
    if (!form) return;
    setErr("");
    const r = await supabase.from("arguments_commerciaux").delete().eq("code", form.code);
    if (r.error) return setErr(r.error.message);
    setForm(null);
    setMsg("Argument supprimé.");
    await qc.invalidateQueries({ queryKey: ["direction-arguments"] });
  }

  if (d.isLoading) return <p className="text-sm text-muted-foreground">Chargement…</p>;
  if (d.error || !d.data)
    return <p className="text-sm text-destructive">Impossible de charger les arguments.</p>;
  const metiersDe = (a: Arg) =>
    a.tous_metiers
      ? "Tous les métiers"
      : d.data.liens
          .filter((x) => x.argument_code === a.code)
          .map((x) => d.data.metiers.find((m) => m.id === x.metier_id)?.metier ?? `#${x.metier_id}`)
          .join(", ") || "—";
  const aValider = d.data.args.filter((a) => a.statut === "À valider").length;

  if (form)
    return (
      <section className="max-w-2xl space-y-4 rounded-lg border bg-white p-5 text-sm">
        <h3 className="text-lg font-semibold">
          {form.nouveau ? "Ajouter un argument" : "Modifier un argument"}
        </h3>
        {err && <p className="rounded-md bg-destructive/10 p-3 text-destructive">{err}</p>}
        <label className="block">
          <span className="mb-1 block font-medium">Code</span>
          <Input
            disabled={!form.nouveau}
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value })}
            placeholder="EX : NEUTRALITE"
          />
        </label>
        <label className="block">
          <span className="mb-1 block font-medium">Texte, conforme au dossier Eco-Locaux</span>
          <textarea
            className="min-h-24 w-full rounded-md border border-input bg-white p-3"
            value={form.libelle}
            onChange={(e) => setForm({ ...form, libelle: e.target.value })}
          />
        </label>
        <div className="flex flex-wrap gap-4">
          <label>
            <span className="mb-1 block font-medium">Source</span>
            <Input
              value={form.source}
              onChange={(e) => setForm({ ...form, source: e.target.value })}
              placeholder="Dossier Eco-Locaux"
            />
          </label>
          <label>
            <span className="mb-1 block font-medium">Statut</span>
            <select
              className={selectCls}
              value={form.statut}
              onChange={(e) => setForm({ ...form, statut: e.target.value })}
            >
              <option>À valider</option>
              <option>Validé</option>
            </select>
          </label>
          <label>
            <span className="mb-1 block font-medium">Ordre</span>
            <Input
              className="w-24"
              inputMode="numeric"
              value={form.ordre}
              onChange={(e) => setForm({ ...form, ordre: e.target.value })}
            />
          </label>
        </div>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={form.actif}
            onChange={(e) => setForm({ ...form, actif: e.target.checked })}
          />
          Actif
        </label>
        <fieldset className="space-y-2">
          <legend className="font-medium">Métiers concernés</legend>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.tous}
              onChange={(e) => setForm({ ...form, tous: e.target.checked })}
            />
            Tous les métiers
          </label>
          {!form.tous &&
            d.data.metiers.map((m) => {
              const coche = m.id in form.metiers;
              return (
                <div key={m.id} className="space-y-1">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={coche}
                      onChange={(e) => {
                        const next = { ...form.metiers };
                        if (e.target.checked) next[m.id] = "";
                        else delete next[m.id];
                        setForm({ ...form, metiers: next });
                      }}
                    />
                    {m.metier}
                  </label>
                  {coche && (
                    <Input
                      placeholder="Avertissement pour ce métier (facultatif)"
                      value={form.metiers[m.id] ?? ""}
                      onChange={(e) =>
                        setForm({ ...form, metiers: { ...form.metiers, [m.id]: e.target.value } })
                      }
                    />
                  )}
                </div>
              );
            })}
        </fieldset>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void enregistrer()}>Enregistrer</Button>
          <Button variant="outline" onClick={() => setForm(null)}>
            Annuler
          </Button>
          {!form.nouveau &&
            (suppr ? (
              <Button variant="destructive" onClick={() => void supprimer()}>
                Confirmer la suppression
              </Button>
            ) : (
              <Button variant="outline" onClick={() => setSuppr(true)}>
                Supprimer (si jamais utilisé)
              </Button>
            ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Un argument déjà utilisé ne se supprime pas : on le désactive. Un argument propre à un
          métier est refusé sur un autre métier lors du compte rendu de visite.
        </p>
      </section>
    );

  return (
    <div className="space-y-4">
      {msg && <p className="rounded-md bg-vert/10 p-3 text-sm text-vert">{msg}</p>}
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Un argumentaire par métier, identique pour tous les commerciaux.
        </p>
        <Button onClick={() => ouvrir(null)}>Ajouter un argument</Button>
      </div>
      <section className="overflow-x-auto rounded-lg border bg-white">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left">
            <tr>
              <th className="p-3">Métier</th>
              <th className="p-3">Argument</th>
              <th className="p-3">Source</th>
              <th className="p-3">Statut</th>
              <th className="p-3">Actif</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody>
            {d.data.args.map((a) => (
              <tr key={a.code} className="border-t align-top">
                <td className="p-3">{metiersDe(a)}</td>
                <td className="p-3">{a.libelle}</td>
                <td className="p-3">{a.source ?? "—"}</td>
                <td className="p-3">{a.statut}</td>
                <td className="p-3">{a.actif ? "Oui" : "Non"}</td>
                <td className="p-3">
                  <Button size="sm" variant="outline" onClick={() => ouvrir(a)}>
                    Modifier
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <p className="text-xs text-muted-foreground">
        {aValider} argument(s) « À valider » : à relire par la direction commerciale. Les métiers
        sans argument propre (boucherie, poissonnerie, supérette, coiffeur, pharmacie, fleuriste)
        n'ont que des arguments génériques : donnée absente.
      </p>
    </div>
  );
}
