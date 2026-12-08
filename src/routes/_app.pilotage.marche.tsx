import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_app/pilotage/marche")({
  component: Page,
});

type Vue = "argument" | "metier" | "canal" | "refus" | "origine";
const VUES: { id: Vue; label: string }[] = [
  { id: "argument", label: "Par argument" },
  { id: "metier", label: "Par métier" },
  { id: "canal", label: "Par canal" },
  { id: "refus", label: "Par refus" },
  { id: "origine", label: "Par origine de la fiche" },
];
const selectCls = "h-10 rounded-md border border-input bg-white px-3 text-sm";

type Ligne = Record<string, string | number | boolean | null>;

function Tableau({
  colonnes,
  lignes,
}: {
  colonnes: { cle: string; titre: string; pct?: [string, string] }[];
  lignes: Ligne[];
}) {
  if (lignes.length === 0)
    return <p className="p-4 text-sm text-muted-foreground">Aucune donnée.</p>;
  return (
    <table className="w-full text-sm">
      <thead className="bg-muted/40 text-left">
        <tr>
          {colonnes.map((c) => (
            <th key={c.titre} className="p-3">
              {c.titre}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {lignes.map((l, i) => (
          <tr key={i} className="border-t">
            {colonnes.map((c, k) => {
              let v: string;
              if (c.pct) {
                const a = Number(l[c.pct[0]] ?? 0);
                const b = Number(l[c.pct[1]] ?? 0);
                v = b > 0 ? `${Math.round((100 * a) / b)} %` : "—";
              } else v = String(l[c.cle] ?? "—");
              return (
                <td key={c.titre} className={`p-3 ${k === 0 ? "font-medium" : ""}`}>
                  {v}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Page() {
  const [vue, setVue] = useState<Vue>("argument");
  const [metier, setMetier] = useState("");

  const metiers = useQuery({
    queryKey: ["direction-metiers"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("metiers")
        .select("id,metier")
        .eq("couvert", true)
        .order("id");
      if (error) throw new Error(error.message);
      return (data ?? []) as { id: number; metier: string }[];
    },
  });

  const d = useQuery({
    queryKey: ["direction-marche", vue, metier],
    queryFn: async () => {
      if (vue === "argument" && metier) {
        const r = await supabase
          .from("v_perf_argument_metier")
          .select("*")
          .eq("metier_id", Number(metier))
          .order("ordre");
        if (r.error) throw new Error(r.error.message);
        return (r.data ?? []) as Ligne[];
      }
      const table = {
        argument: "v_perf_argument",
        metier: "v_perf_metier",
        canal: "v_perf_canal",
        refus: "v_perf_refus",
        origine: "v_perf_origine_fiche",
      }[vue];
      const r = await supabase.from(table).select("*");
      if (r.error) throw new Error(r.error.message);
      let lignes = (r.data ?? []) as Ligne[];
      if (metier && vue === "refus") {
        const nom = metiers.data?.find((m) => String(m.id) === metier)?.metier;
        lignes = lignes.filter((l) => l["metier"] === nom);
      }
      return lignes;
    },
  });

  const colonnes: Record<Vue, { cle: string; titre: string; pct?: [string, string] }[]> = {
    argument: [
      { cle: "libelle", titre: "Argument" },
      { cle: "visites_utilisees", titre: "Visites" },
      { cle: "dont_recues", titre: "Reçues" },
      { cle: "cite_decisif", titre: "Cité décisif" },
      { cle: "commerces_offre_signee", titre: "Offres signées" },
      { cle: "", titre: "Couverture", pct: ["visites_avec_argument_saisi", "visites_total"] },
    ],
    metier: [
      { cle: "metier", titre: "Métier" },
      { cle: "qualite_donnee", titre: "Qualité de la donnée" },
      { cle: "prospects", titre: "Fiches" },
      { cle: "visites", titre: "Visites" },
      { cle: "recus", titre: "Reçues" },
      { cle: "refus", titre: "Refus" },
      { cle: "offres", titre: "Offres" },
      { cle: "signees", titre: "Signées" },
      { cle: "classe_a", titre: "Classe A" },
    ],
    canal: [
      { cle: "canal", titre: "Canal" },
      { cle: "rdv", titre: "RDV" },
      { cle: "faits", titre: "Faits" },
      { cle: "annules", titre: "Annulés" },
      { cle: "deplaces", titre: "Déplacés" },
      { cle: "avec_visite_recue", titre: "Avec visite reçue" },
      { cle: "avec_offre_signee", titre: "Avec offre signée" },
    ],
    refus: [
      { cle: "motif_refus", titre: "Motif de refus" },
      { cle: "metier", titre: "Métier" },
      { cle: "nombre", titre: "Nombre" },
    ],
    origine: [
      { cle: "origine", titre: "Origine" },
      { cle: "source_reperage", titre: "Source de repérage" },
      { cle: "commercial", titre: "Commercial" },
      { cle: "fiches", titre: "Fiches" },
      { cle: "visitees", titre: "Visitées" },
      { cle: "recues", titre: "Reçues" },
      { cle: "signees", titre: "Signées" },
    ],
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-1">
          {VUES.map((v) => (
            <button
              key={v.id}
              onClick={() => setVue(v.id)}
              className={`rounded-md border px-3 py-1.5 text-sm ${vue === v.id ? "border-orange bg-orange/15 font-semibold" : "bg-white"}`}
            >
              {v.label}
            </button>
          ))}
        </div>
        {(vue === "argument" || vue === "refus") && (
          <select className={selectCls} value={metier} onChange={(e) => setMetier(e.target.value)}>
            <option value="">Tous les métiers</option>
            {(metiers.data ?? []).map((m) => (
              <option key={m.id} value={m.id}>
                {m.metier}
              </option>
            ))}
          </select>
        )}
      </div>
      <section className="overflow-x-auto rounded-lg border bg-white">
        {d.isLoading ? (
          <p className="p-4 text-sm text-muted-foreground">Chargement…</p>
        ) : d.error ? (
          <p className="p-4 text-sm text-destructive">Impossible de charger cette vue.</p>
        ) : (
          <Tableau colonnes={colonnes[vue]} lignes={d.data ?? []} />
        )}
      </section>
      <p className="text-xs text-muted-foreground">
        Volumes seulement : aucun taux de transformation n'est calculé sans données réelles. Un
        argument utilisé n'est pas la cause de la signature. Un argument propre à un métier ne se
        compare pas à un argument générique. La couverture est la part des visites où les arguments
        ont été saisis.
      </p>
    </div>
  );
}
