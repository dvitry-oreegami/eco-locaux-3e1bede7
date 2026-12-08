import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { eur } from "@/lib/fiche";

export const Route = createFileRoute("/_app/pilotage/grille")({
  component: Page,
});

type Ligne = {
  bloc: string;
  table_a_modifier: string;
  ligne_id: number;
  critere: string;
  points: number;
  actif: boolean;
};
type Controle = {
  metier: string;
  pre_score_max_metropole: number;
  pre_score_max_hors_metropole: number;
  score_max: number;
  controle: string;
};
type Param = {
  id: number;
  seuil_chaud: number;
  seuil_moyen: number;
  seuil_tournee: number;
  taux_economie_vise_pct: number;
  poids_valides: boolean;
};

function Page() {
  const qc = useQueryClient();
  const [pts, setPts] = useState<Record<string, string>>({});
  const [actifs, setActifs] = useState<Record<string, boolean>>({});
  const [p, setP] = useState<{
    chaud: string;
    moyen: string;
    tournee: string;
    valide: boolean;
  } | null>(null);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  const d = useQuery({
    queryKey: ["direction-grille"],
    queryFn: async () => {
      const [g, c, pa, gt] = await Promise.all([
        supabase
          .from("v_grille_scoring")
          .select("bloc,table_a_modifier,ligne_id,critere,points,actif")
          .order("bloc")
          .order("ligne_id"),
        supabase
          .from("v_controle_grille")
          .select("metier,pre_score_max_metropole,pre_score_max_hors_metropole,score_max,controle"),
        supabase
          .from("parametres")
          .select("id,seuil_chaud,seuil_moyen,seuil_tournee,taux_economie_vise_pct,poids_valides")
          .limit(1)
          .maybeSingle(),
        supabase
          .from("grille_tarifaire")
          .select("code,prix_ht")
          .in("code", ["PACK-S", "PACK-M", "PACK-L", "SUIVI-AN"]),
      ]);
      for (const x of [g, c, pa, gt]) if (x.error) throw new Error(x.error.message);
      return {
        lignes: (g.data ?? []) as unknown as Ligne[],
        controle: (c.data ?? []) as unknown as Controle[],
        param: pa.data as unknown as Param,
        prix: new Map((gt.data ?? []).map((r) => [r.code as string, Number(r.prix_ht)])),
      };
    },
  });

  const cle = (l: Ligne) => `${l.table_a_modifier}:${l.ligne_id}`;
  const param = d.data?.param;
  const pf =
    p ??
    (param
      ? {
          chaud: String(param.seuil_chaud),
          moyen: String(param.seuil_moyen),
          tournee: String(param.seuil_tournee),
          valide: param.poids_valides,
        }
      : null);

  async function enregistrer() {
    if (!d.data || !pf) return;
    setErr("");
    setMsg("");
    const chaud = Number(pf.chaud);
    const moyen = Number(pf.moyen);
    const tournee = Number(pf.tournee);
    if ([chaud, moyen, tournee].some((n) => !Number.isFinite(n) || n < 0 || n > 100))
      return setErr("Seuils : nombres entre 0 et 100.");
    if (moyen >= chaud) return setErr("Le seuil B doit être inférieur au seuil A.");
    // Points modifiés
    for (const l of d.data.lignes) {
      const k = cle(l);
      const aPts = k in pts;
      const aActif = k in actifs;
      if (!aPts && !aActif) continue;
      const v = aPts ? Number(pts[k]) : l.points;
      if (!Number.isFinite(v) || v < 0 || v > 100)
        return setErr(`Points de « ${l.critere} » : nombre entre 0 et 100.`);
      if (l.table_a_modifier === "metiers") {
        const r = await supabase.from("metiers").update({ points_score: v }).eq("id", l.ligne_id);
        if (r.error) return setErr(r.error.message);
      } else {
        const maj: { ponderation_pct: number; actif?: boolean } = { ponderation_pct: v };
        if (aActif) maj.actif = actifs[k] as boolean;
        const r = await supabase.from("criteres_score").update(maj).eq("id", l.ligne_id);
        if (r.error) return setErr(r.error.message);
      }
    }
    const r = await supabase
      .from("parametres")
      .update({
        seuil_chaud: chaud,
        seuil_moyen: moyen,
        seuil_tournee: tournee,
        poids_valides: pf.valide,
      })
      .eq("id", d.data.param.id);
    if (r.error) return setErr(r.error.message);
    setPts({});
    setActifs({});
    setP(null);
    setMsg("Grille enregistrée. Chaque réglage est journalisé.");
    await qc.invalidateQueries({ queryKey: ["direction-grille"] });
  }

  if (d.isLoading) return <p className="text-sm text-muted-foreground">Chargement…</p>;
  if (d.error || !d.data || !pf)
    return <p className="text-sm text-destructive">Impossible de charger la grille.</p>;

  const val = (l: Ligne) => (cle(l) in pts ? Number(pts[cle(l)]) : l.points);
  const act = (l: Ligne) => (cle(l) in actifs ? (actifs[cle(l)] as boolean) : l.actif);
  const totalC = d.data.lignes
    .filter((l) => l.bloc.startsWith("C") && act(l))
    .reduce((s, l) => s + (Number.isFinite(val(l)) ? val(l) : 0), 0);
  const taux = d.data.param.taux_economie_vise_pct / 100;
  const prix = d.data.prix;
  const suivi = prix.get("SUIVI-AN");
  const paliers = [
    { id: "S", surface: "moins de 80 m²" },
    { id: "M", surface: "80 à 200 m²" },
    { id: "L", surface: "plus de 200 m² ou restaurant" },
  ].map((x) => {
    const pk = prix.get(`PACK-${x.id}`);
    return {
      ...x,
      an1: pk != null ? pk / taux : null,
      trois: pk != null && suivi != null ? (pk + 2 * suivi) / (3 * taux) : null,
    };
  });
  const blocs = [...new Set(d.data.lignes.map((l) => l.bloc))];

  return (
    <div className="space-y-5">
      {err && <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{err}</p>}
      {msg && <p className="rounded-md bg-vert/10 p-3 text-sm text-vert">{msg}</p>}
      {totalC !== 50 && (
        <p className="rounded-md bg-orange/15 p-3 text-sm">
          Alerte : le total des critères de qualification C1 à C5 est de {totalC} points, la grille
          en prévoit 50.
        </p>
      )}
      <section className="overflow-x-auto rounded-lg border bg-white">
        <h3 className="p-4 pb-2 text-lg font-semibold">Points et critères</h3>
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left">
            <tr>
              <th className="p-3">Bloc</th>
              <th className="p-3">Critère</th>
              <th className="p-3">Points</th>
              <th className="p-3">Actif</th>
            </tr>
          </thead>
          <tbody>
            {blocs.flatMap((b) =>
              d.data.lignes
                .filter((l) => l.bloc === b)
                .map((l, i) => (
                  <tr key={cle(l)} className="border-t">
                    <td className="p-3 font-medium">{i === 0 ? b : ""}</td>
                    <td className="p-3">{l.critere}</td>
                    <td className="p-3">
                      <Input
                        className="w-20"
                        inputMode="decimal"
                        value={cle(l) in pts ? (pts[cle(l)] as string) : String(l.points)}
                        onChange={(e) => setPts({ ...pts, [cle(l)]: e.target.value })}
                      />
                    </td>
                    <td className="p-3">
                      {l.table_a_modifier === "criteres_score" ? (
                        <input
                          type="checkbox"
                          checked={act(l)}
                          onChange={(e) => setActifs({ ...actifs, [cle(l)]: e.target.checked })}
                        />
                      ) : l.actif ? (
                        "Oui"
                      ) : (
                        "Non"
                      )}
                    </td>
                  </tr>
                )),
            )}
          </tbody>
        </table>
        <p className="p-4 text-xs text-muted-foreground">
          Hypothèse de l'équipe, à recalibrer après 20 à 30 rendez-vous. Le « Malus procédure en
          cours » est la ligne D1 : les points retirés si une procédure collective est à vérifier.
          Pour les métiers, « Actif » reflète leur prise en compte dans le scoring et ne se change
          pas ici.
        </p>
      </section>
      <section className="space-y-3 rounded-lg border bg-white p-5 text-sm">
        <h3 className="text-lg font-semibold">Seuils et validation</h3>
        <div className="flex flex-wrap gap-4">
          <label>
            <span className="mb-1 block font-medium">Classe A à partir de</span>
            <Input
              className="w-24"
              value={pf.chaud}
              onChange={(e) => setP({ ...pf, chaud: e.target.value })}
            />
          </label>
          <label>
            <span className="mb-1 block font-medium">Classe B à partir de</span>
            <Input
              className="w-24"
              value={pf.moyen}
              onChange={(e) => setP({ ...pf, moyen: e.target.value })}
            />
          </label>
          <label>
            <span className="mb-1 block font-medium">Entrée en tournée</span>
            <Input
              className="w-24"
              value={pf.tournee}
              onChange={(e) => setP({ ...pf, tournee: e.target.value })}
            />
          </label>
        </div>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={pf.valide}
            onChange={(e) => setP({ ...pf, valide: e.target.checked })}
          />
          Grille validée
        </label>
        <Button onClick={() => void enregistrer()}>Enregistrer</Button>
        <p className="text-xs text-muted-foreground">
          Classes : A à partir de {pf.chaud}, B de {pf.moyen} à {Number(pf.chaud) - 1}, C en
          dessous. L'entrée en tournée est provisoire. Chaque réglage est journalisé : qui, quand,
          quel champ (pas l'ancienne valeur).
        </p>
      </section>
      <section className="overflow-x-auto rounded-lg border bg-white">
        <h3 className="p-4 pb-2 text-lg font-semibold">
          Seuils de facture (électricité seule, € HT par an)
        </h3>
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left">
            <tr>
              <th className="p-3">Palier</th>
              <th className="p-3">Surface</th>
              <th className="p-3">Seuil 3 ans</th>
              <th className="p-3">Seuil 1re année</th>
            </tr>
          </thead>
          <tbody>
            {paliers.map((x) => (
              <tr key={x.id} className="border-t">
                <td className="p-3 font-medium">{x.id}</td>
                <td className="p-3">{x.surface}</td>
                <td className="p-3">
                  {x.trois != null ? eur(Math.round(x.trois)) : "donnée absente"}
                </td>
                <td className="p-3">{x.an1 != null ? eur(Math.round(x.an1)) : "donnée absente"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="p-4 text-xs text-muted-foreground">
          Calculés à partir de la grille tarifaire et du taux d'économie visé (
          {d.data.param.taux_economie_vise_pct} %) : seuil de 1re année = prix du pack ÷ taux ;
          seuil 3 ans = (pack + 2 × suivi annuel) ÷ (3 × taux). Les prix de la grille tarifaire ne
          se modifient pas ici.
        </p>
      </section>
      <section className="overflow-x-auto rounded-lg border bg-white">
        <h3 className="p-4 pb-2 text-lg font-semibold">Contrôle de la grille par métier</h3>
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left">
            <tr>
              <th className="p-3">Métier</th>
              <th className="p-3">Pré-score max (Métropole)</th>
              <th className="p-3">Pré-score max (hors Métropole)</th>
              <th className="p-3">Score max</th>
              <th className="p-3">Contrôle</th>
            </tr>
          </thead>
          <tbody>
            {d.data.controle.map((c) => (
              <tr key={c.metier} className="border-t">
                <td className="p-3 font-medium">{c.metier}</td>
                <td className="p-3">{c.pre_score_max_metropole}</td>
                <td className="p-3">{c.pre_score_max_hors_metropole}</td>
                <td className="p-3">{c.score_max}</td>
                <td className="p-3">{c.controle}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="p-4 text-xs text-muted-foreground">
          L'essai SIRET de la maquette n'est pas repris : la fonction de données publiques existante
          travaille sur une fiche enregistrée, pas sur un SIRET saisi.
        </p>
      </section>
    </div>
  );
}
