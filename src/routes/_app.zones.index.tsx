import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { dateFr } from "@/lib/fiche";

export const Route = createFileRoute("/_app/zones/")({
  component: Page,
});

type Zone = { id: number; zone: string; nombre_communes: number };
type Com = { id: number; nom: string | null; email: string | null; statut: string | null };
const selectCls = "h-10 rounded-md border border-input bg-white px-3 text-sm";

function Page() {
  const qc = useQueryClient();
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [choix, setChoix] = useState<Record<number, string>>({});
  const [ouvert, setOuvert] = useState<number | null>(null);
  const [avecFiches, setAvecFiches] = useState(true);
  const [retrait, setRetrait] = useState<number | null>(null);
  const [nouveau, setNouveau] = useState({ nom: "", email: "" });

  const d = useQuery({
    queryKey: ["direction-zones"],
    queryFn: async () => {
      const [z, zc, c, n] = await Promise.all([
        supabase.from("v_zones").select("id,zone,nombre_communes").order("zone"),
        supabase.from("zones_commerciaux").select("zone_id,commercial_id"),
        supabase
          .from("commerciaux")
          .select("id,nom,email,statut")
          .eq("role", "Commercial")
          .order("nom"),
        supabase.from("v_zones_commerces").select("zone_id,commerces,compte_le"),
      ]);
      for (const x of [z, zc, c, n]) if (x.error) throw new Error(x.error.message);
      return {
        zones: (z.data ?? []) as unknown as Zone[],
        titulaires: new Map(
          (zc.data ?? []).map((r) => [r.zone_id as number, r.commercial_id as number]),
        ),
        commerciaux: (c.data ?? []) as unknown as Com[],
        commerces: new Map(
          (n.data ?? []).map((r) => [
            r.zone_id as number,
            { n: Number(r.commerces), le: r.compte_le as string | null },
          ]),
        ),
      };
    },
  });

  const actifs = (d.data?.commerciaux ?? []).filter((c) => c.statut === "Actif");
  const nomDe = (id: number | undefined) =>
    d.data?.commerciaux.find((c) => c.id === id)?.nom ?? "—";

  async function attribuer(zone: Zone, commercial: number | null, fiches: boolean) {
    setErr("");
    setMsg("");
    const { data, error } = await supabase.rpc("attribuer_zone", {
      p_zone: zone.id,
      p_commercial: commercial as number,
      p_avec_fiches: fiches,
    });
    if (error) return setErr(error.message);
    setOuvert(null);
    setRetrait(null);
    setMsg(
      commercial == null
        ? `Zone « ${zone.zone} » retirée.`
        : `Zone « ${zone.zone} » confiée à ${nomDe(commercial)}.${fiches ? ` ${data ?? 0} fiche(s) transférée(s).` : ""}`,
    );
    await qc.invalidateQueries({ queryKey: ["direction-zones"] });
  }

  async function ajouter() {
    setErr("");
    setMsg("");
    const nom = nouveau.nom.trim();
    const email = nouveau.email.trim().toLowerCase();
    if (!nom) return setErr("Indiquez le nom du commercial.");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return setErr("Adresse e-mail non valide.");
    const { error } = await supabase
      .from("commerciaux")
      .insert({ nom, email, role: "Commercial", statut: "Actif" });
    if (error) return setErr(error.message);
    setNouveau({ nom: "", email: "" });
    setMsg(
      `${nom} ajouté à la liste. Il aura accès après inscription et validation de son compte.`,
    );
    await qc.invalidateQueries({ queryKey: ["direction-zones"] });
  }

  if (d.isLoading) return <p className="text-sm text-muted-foreground">Chargement…</p>;
  if (d.error) return <p className="text-sm text-destructive">Impossible de charger les zones.</p>;

  return (
    <div className="space-y-5">
      {err && <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{err}</p>}
      {msg && <p className="rounded-md bg-vert/10 p-3 text-sm text-vert">{msg}</p>}
      <section className="overflow-x-auto rounded-lg border bg-white">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left">
            <tr>
              <th className="p-3">Zone</th>
              <th className="p-3">Communes</th>
              <th className="p-3">Titulaire</th>
              <th className="p-3">Commerces</th>
              <th className="p-3">Action</th>
            </tr>
          </thead>
          <tbody>
            {(d.data?.zones ?? []).map((z) => {
              const tit = d.data?.titulaires.get(z.id);
              const cm = d.data?.commerces.get(z.id);
              return (
                <tr key={z.id} className="border-t align-top">
                  <td className="p-3 font-medium">{z.zone}</td>
                  <td className="p-3">{z.nombre_communes}</td>
                  <td className="p-3">{tit ? nomDe(tit) : "—"}</td>
                  <td className="p-3">
                    {cm ? cm.n.toLocaleString("fr-FR") : "donnée absente"}
                    {cm?.le && (
                      <div className="text-xs text-muted-foreground">compté le {dateFr(cm.le)}</div>
                    )}
                  </td>
                  <td className="p-3">
                    {ouvert === z.id ? (
                      <div className="space-y-2">
                        <select
                          className={selectCls}
                          value={choix[z.id] ?? ""}
                          onChange={(e) => setChoix({ ...choix, [z.id]: e.target.value })}
                        >
                          <option value="">Choisir un commercial</option>
                          {actifs
                            .filter((c) => c.id !== tit)
                            .map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.nom}
                              </option>
                            ))}
                        </select>
                        {tit && (
                          <label className="flex items-center gap-2 text-xs">
                            <input
                              type="checkbox"
                              checked={avecFiches}
                              onChange={(e) => setAvecFiches(e.target.checked)}
                            />
                            Les fiches suivent le commercial
                          </label>
                        )}
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            disabled={!choix[z.id]}
                            onClick={() =>
                              void attribuer(z, Number(choix[z.id]), tit ? avecFiches : false)
                            }
                          >
                            Confirmer
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => setOuvert(null)}>
                            Annuler
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" onClick={() => setOuvert(z.id)}>
                          {tit ? "Transférer" : "Attribuer"}
                        </Button>
                        {tit &&
                          (retrait === z.id ? (
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() => void attribuer(z, null, false)}
                            >
                              Confirmer le retrait
                            </Button>
                          ) : (
                            <Button size="sm" variant="outline" onClick={() => setRetrait(z.id)}>
                              Retirer
                            </Button>
                          ))}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      <p className="text-xs text-muted-foreground">
        Un titulaire par zone. Les nombres de commerces viennent des comptages enregistrés en base
        (opposition exclue) ; ils ne sont pas recomptés ici. Le chargement des communes et le
        comptage se lancent hors de cet écran. Les départements de chaque zone ne sont pas
        enregistrés en base : donnée absente.
      </p>
      <section className="space-y-3 rounded-lg border bg-white p-5">
        <h3 className="text-lg font-semibold">Ajouter un commercial à la liste</h3>
        <div className="flex flex-wrap gap-3">
          <Input
            className="max-w-xs"
            placeholder="Nom"
            value={nouveau.nom}
            onChange={(e) => setNouveau({ ...nouveau, nom: e.target.value })}
          />
          <Input
            className="max-w-xs"
            placeholder="E-mail"
            value={nouveau.email}
            onChange={(e) => setNouveau({ ...nouveau, email: e.target.value })}
          />
          <Button onClick={() => void ajouter()}>Ajouter</Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Sans compte, le commercial peut déjà recevoir une zone. À son inscription avec la même
          adresse, la validation du compte le relie à cette ligne.
        </p>
      </section>
    </div>
  );
}
