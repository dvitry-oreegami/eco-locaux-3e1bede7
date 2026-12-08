import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { aujourdhui, debutMois } from "@/lib/dates";

export const Route = createFileRoute("/_app/zones/objectifs")({
  component: Page,
});

const selectCls = "h-10 rounded-md border border-input bg-white px-3 text-sm";
const MOIS = [
  "janv.",
  "févr.",
  "mars",
  "avr.",
  "mai",
  "juin",
  "juil.",
  "août",
  "sept.",
  "oct.",
  "nov.",
  "déc.",
];
// Visites comptées : Reçu, Repassez, Refus avec motif. « Absent » et « Interrompue » ne comptent pas.
const COMPTENT = ["Reçu", "Repassez", "Refus avec motif"];

function moisProposes(): { valeur: string; label: string }[] {
  const [a, m] = debutMois(aujourdhui()).split("-").map(Number) as [number, number];
  return Array.from({ length: 12 }, (_, i) => {
    const t = m - 1 + i;
    const an = a + Math.floor(t / 12);
    const mo = (t % 12) + 1;
    return { valeur: `${an}-${String(mo).padStart(2, "0")}-01`, label: `${MOIS[mo - 1]} ${an}` };
  });
}

function Page() {
  const qc = useQueryClient();
  const [commercial, setCommercial] = useState("");
  const [mois, setMois] = useState(debutMois(aujourdhui()));
  const [nombre, setNombre] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const courant = debutMois(aujourdhui());

  const d = useQuery({
    queryKey: ["direction-objectifs", courant],
    queryFn: async () => {
      const [c, o, zc, z] = await Promise.all([
        supabase
          .from("commerciaux")
          .select("id,nom")
          .eq("role", "Commercial")
          .eq("statut", "Actif")
          .order("nom"),
        supabase
          .from("objectifs_prospection")
          .select("commercial_id,mois,visites")
          .gte("mois", courant)
          .order("mois"),
        supabase.from("zones_commerciaux").select("zone_id,commercial_id"),
        supabase.from("zones").select("id,zone"),
      ]);
      for (const x of [c, o, zc, z]) if (x.error) throw new Error(x.error.message);
      const debut = new Date(`${courant}T00:00:00Z`);
      debut.setUTCDate(debut.getUTCDate() - 1);
      const fin = new Date(`${courant}T00:00:00Z`);
      fin.setUTCMonth(fin.getUTCMonth() + 1);
      fin.setUTCDate(fin.getUTCDate() + 1);
      const v = await supabase
        .from("visites")
        .select("commercial_id,prospect_id,issue,debut_reel")
        .in("issue", COMPTENT)
        .gte("debut_reel", debut.toISOString())
        .lt("debut_reel", fin.toISOString());
      if (v.error) throw new Error(v.error.message);
      return {
        commerciaux: (c.data ?? []) as { id: number; nom: string | null }[],
        objectifs: (o.data ?? []) as { commercial_id: number; mois: string; visites: number }[],
        zoneDe: new Map(
          (zc.data ?? []).map((r) => [r.commercial_id as number, r.zone_id as number]),
        ),
        nomZone: new Map((z.data ?? []).map((r) => [r.id as number, r.zone as string])),
        visites: (v.data ?? []) as {
          commercial_id: number;
          prospect_id: number;
          debut_reel: string;
        }[],
      };
    },
  });

  async function fixer() {
    setErr("");
    setMsg("");
    const n = Number(nombre);
    if (!commercial) return setErr("Choisissez un commercial.");
    if (!Number.isInteger(n) || n < 1 || n > 2000)
      return setErr("Objectif : entier entre 1 et 2 000.");
    const { error } = await supabase.from("objectifs_prospection").upsert({
      commercial_id: Number(commercial),
      mois,
      visites: n,
      fixe_le: new Date().toISOString(),
    });
    if (error) return setErr(error.message);
    setMsg("Objectif enregistré.");
    setNombre("");
    await qc.invalidateQueries({ queryKey: ["direction-objectifs"] });
  }

  async function retirer(c: number, m: string) {
    setErr("");
    setMsg("");
    const { error } = await supabase
      .from("objectifs_prospection")
      .delete()
      .eq("commercial_id", c)
      .eq("mois", m);
    if (error) return setErr(error.message);
    setMsg("Objectif retiré.");
    await qc.invalidateQueries({ queryKey: ["direction-objectifs"] });
  }

  if (d.isLoading) return <p className="text-sm text-muted-foreground">Chargement…</p>;
  if (d.error || !d.data)
    return <p className="text-sm text-destructive">Impossible de charger les objectifs.</p>;
  const nom = (id: number) => d.data.commerciaux.find((c) => c.id === id)?.nom ?? `#${id}`;

  // Un commerce compte une fois par mois (visites du mois civil, vu de Paris).
  const vus = (id: number) => {
    const mesVisites = d.data.visites.filter(
      (x) => x.commercial_id === id && x.debut_reel.slice(0, 7) === courant.slice(0, 7),
    );
    return new Set(mesVisites.map((x) => x.prospect_id)).size;
  };

  return (
    <div className="space-y-5">
      {err && <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{err}</p>}
      {msg && <p className="rounded-md bg-vert/10 p-3 text-sm text-vert">{msg}</p>}
      <section className="space-y-3 rounded-lg border bg-white p-5">
        <h3 className="text-lg font-semibold">Fixer un objectif</h3>
        <div className="flex flex-wrap items-end gap-3 text-sm">
          <label>
            <span className="mb-1 block font-medium">Commercial</span>
            <select
              className={selectCls}
              value={commercial}
              onChange={(e) => setCommercial(e.target.value)}
            >
              <option value="">Choisir</option>
              {d.data.commerciaux.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nom}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="mb-1 block font-medium">Mois</span>
            <select className={selectCls} value={mois} onChange={(e) => setMois(e.target.value)}>
              {moisProposes().map((m) => (
                <option key={m.valeur} value={m.valeur}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="mb-1 block font-medium">Commerces à voir</span>
            <Input
              className="w-32"
              inputMode="numeric"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
            />
          </label>
          <Button onClick={() => void fixer()}>Fixer</Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Aucune valeur par défaut : l'objectif est fixé par la direction commerciale. Un objectif
          par commercial et par mois ; fixer à nouveau remplace la valeur.
        </p>
        {d.data.objectifs.length > 0 && (
          <ul className="divide-y text-sm">
            {d.data.objectifs.map((o) => (
              <li
                key={`${o.commercial_id}${o.mois}`}
                className="flex items-center justify-between py-2"
              >
                <span>
                  {nom(o.commercial_id)} · {o.mois.slice(0, 7)} · {o.visites} commerces
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void retirer(o.commercial_id, o.mois)}
                >
                  Retirer
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="overflow-x-auto rounded-lg border bg-white">
        <h3 className="p-4 pb-2 text-lg font-semibold">Avancement du mois en cours</h3>
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left">
            <tr>
              <th className="p-3">Commercial</th>
              <th className="p-3">Zone</th>
              <th className="p-3">Objectif du mois</th>
              <th className="p-3">Vus</th>
              <th className="p-3">Reste</th>
            </tr>
          </thead>
          <tbody>
            {d.data.commerciaux.map((c) => {
              const o = d.data.objectifs.find(
                (x) => x.commercial_id === c.id && x.mois === courant,
              );
              const v = vus(c.id);
              const z = d.data.zoneDe.get(c.id);
              return (
                <tr key={c.id} className="border-t">
                  <td className="p-3 font-medium">{c.nom}</td>
                  <td className="p-3">{z ? (d.data.nomZone.get(z) ?? "—") : "—"}</td>
                  <td className="p-3">{o ? o.visites : "—"}</td>
                  <td className="p-3">{v}</td>
                  <td className="p-3">{o ? Math.max(0, o.visites - v) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="p-4 text-xs text-muted-foreground">
          Comptent : Reçu, Repassez, Refus avec motif. « Absent » et « Interrompue » ne comptent
          pas. Un commerce compte une fois par mois. Les mois passés ne sont pas encore
          consultables.
        </p>
      </section>
    </div>
  );
}
