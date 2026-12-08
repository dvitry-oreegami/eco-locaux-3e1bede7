import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_app/pilotage/mails")({
  component: Page,
});

type Modele = {
  id: number;
  code: string | null;
  nom: string | null;
  registre: string | null;
  statut_texte: string | null;
  objet: string | null;
  corps: string | null;
};
const selectCls = "h-10 rounded-md border border-input bg-white px-3 text-sm";

function Page() {
  const qc = useQueryClient();
  const [ouvert, setOuvert] = useState<Modele | null>(null);
  const [f, setF] = useState({ statut: "À relire", objet: "", corps: "" });
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  const d = useQuery({
    queryKey: ["direction-mails"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("modeles_mails")
        .select("id,code,nom,registre,statut_texte,objet,corps")
        .order("code")
        .order("registre", { ascending: false });
      if (error) throw new Error(error.message);
      return (data ?? []) as unknown as Modele[];
    },
  });

  function ouvrir(m: Modele) {
    setOuvert(m);
    setF({ statut: m.statut_texte ?? "À relire", objet: m.objet ?? "", corps: m.corps ?? "" });
    setErr("");
    setMsg("");
  }

  async function enregistrer() {
    if (!ouvert) return;
    setErr("");
    if (!f.corps.trim()) return setErr("Le texte ne peut pas être vide.");
    const { error } = await supabase
      .from("modeles_mails")
      .update({ statut_texte: f.statut, objet: f.objet, corps: f.corps })
      .eq("id", ouvert.id);
    if (error) return setErr(error.message);
    setOuvert(null);
    setMsg("Texte enregistré.");
    await qc.invalidateQueries({ queryKey: ["direction-mails"] });
  }

  if (d.isLoading) return <p className="text-sm text-muted-foreground">Chargement…</p>;
  if (d.error)
    return <p className="text-sm text-destructive">Impossible de charger les modèles.</p>;
  const liste = d.data ?? [];

  if (ouvert)
    return (
      <section className="max-w-3xl space-y-3 rounded-lg border bg-white p-5 text-sm">
        <h3 className="text-lg font-semibold">
          {ouvert.code} · {ouvert.nom} · {ouvert.registre}
        </h3>
        {err && <p className="rounded-md bg-destructive/10 p-3 text-destructive">{err}</p>}
        <label className="block">
          <span className="mb-1 block font-medium">Statut du texte</span>
          <select
            className={selectCls}
            value={f.statut}
            onChange={(e) => setF({ ...f, statut: e.target.value })}
          >
            <option>À relire</option>
            <option>Validé</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block font-medium">Objet</span>
          <Input value={f.objet} onChange={(e) => setF({ ...f, objet: e.target.value })} />
        </label>
        <label className="block">
          <span className="mb-1 block font-medium">Texte du modèle</span>
          <textarea
            className="min-h-64 w-full rounded-md border border-input bg-white p-3 font-mono text-xs"
            value={f.corps}
            onChange={(e) => setF({ ...f, corps: e.target.value })}
          />
        </label>
        <p className="text-xs text-muted-foreground">
          Les éléments entre doubles accolades, comme {"{{bonjour}}"}, sont remplis automatiquement
          : ne les modifiez pas. Les blocs entre doubles crochets disparaissent si leurs variables
          sont vides.
        </p>
        <div className="flex gap-2">
          <Button onClick={() => void enregistrer()}>Enregistrer</Button>
          <Button variant="outline" onClick={() => setOuvert(null)}>
            Annuler
          </Button>
        </div>
      </section>
    );

  return (
    <div className="space-y-4">
      {msg && <p className="rounded-md bg-vert/10 p-3 text-sm text-vert">{msg}</p>}
      <section className="overflow-x-auto rounded-lg border bg-white">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left">
            <tr>
              <th className="p-3">Code</th>
              <th className="p-3">Modèle</th>
              <th className="p-3">Ton</th>
              <th className="p-3">Statut du texte</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody>
            {liste.map((m) => (
              <tr key={m.id} className="border-t">
                <td className="p-3 font-medium">{m.code}</td>
                <td className="p-3">{m.nom}</td>
                <td className="p-3">{m.registre}</td>
                <td className="p-3">{m.statut_texte}</td>
                <td className="p-3">
                  <Button size="sm" variant="outline" onClick={() => ouvrir(m)}>
                    Modifier le texte
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <p className="text-xs text-muted-foreground">
        {liste.length} textes. L'écran ne remet pas « À relire » tout seul après une modification :
        changez le statut vous-même. E7 est une alerte manager sans texte ; E8 n'est pas construit.
      </p>
    </div>
  );
}
