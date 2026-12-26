import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

// Recherche Sirene à la demande : un métier, une commune de la zone, 20 fiches au plus.
// La base vérifie les droits, le flux n8n 15 fait la recherche et écrit le résultat.
const DELAI_MAX_MS = 90_000;

export type NouveauCommerce = {
  id: number;
  enseigne: string | null;
  adresse: string | null;
  statut: string | null;
  score: number | null;
  classe: string | null;
  metier?: string | null;
};

type Resultat = {
  statut: string;
  trouves: number | null;
  crees: number | null;
  reste: number | null;
  prospect_ids: number[] | null;
};

const rang = (priorite: string | null) =>
  (priorite?.startsWith("Prioritaire") ? "0" : "1") + (priorite ?? "");

export function messageResultat(r: Resultat): string {
  const crees = r.crees ?? 0;
  if (crees > 0) {
    const s = crees > 1 ? "s" : "";
    const reste = r.reste
      ? ` Il en reste ${r.reste} à traiter : relancez la recherche pour les obtenir.`
      : "";
    return `${crees} nouvelle${s} fiche${s} créée${s}.${reste}`;
  }
  if (!r.trouves) return "Sirene ne recense aucun commerce de ce métier dans cette commune.";
  return "Aucun nouveau commerce : ceux que Sirene recense ici sont déjà connus ou écartés de la prospection.";
}

export function RechercheSirene({
  commercialId,
  choisis,
  onChoisir,
  attente = 2000,
}: {
  commercialId: number;
  choisis: number[];
  onChoisir: (c: NouveauCommerce) => void;
  attente?: number;
}) {
  const qc = useQueryClient();
  const [ouvert, setOuvert] = useState(false);
  const [metier, setMetier] = useState("");
  const [commune, setCommune] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [message, setMessage] = useState("");
  const [erreur, setErreur] = useState("");
  const [nouveaux, setNouveaux] = useState<NouveauCommerce[]>([]);

  const listes = useQuery({
    queryKey: ["listes-recherche-sirene", commercialId],
    enabled: ouvert,
    queryFn: async () => {
      const [zc, mt] = await Promise.all([
        supabase.from("zones_commerciaux").select("zone_id").eq("commercial_id", commercialId),
        supabase.from("metiers").select("id,metier,priorite,codes_naf"),
      ]);
      if (zc.error) throw new Error(zc.error.message);
      if (mt.error) throw new Error(mt.error.message);
      const metiers = (
        (mt.data ?? []) as {
          id: number;
          metier: string;
          priorite: string | null;
          codes_naf: string[] | null;
        }[]
      )
        .filter((m) => m.priorite && !m.priorite.startsWith("Hors cible") && m.codes_naf?.length)
        // Les métiers prioritaires de l'étude d'abord (1, 2, 3), puis les extensions.
        .sort((a, b) => rang(a.priorite).localeCompare(rang(b.priorite)));
      const zones = ((zc.data ?? []) as { zone_id: number }[]).map((z) => z.zone_id);
      if (zones.length === 0) return { metiers, communes: [] };
      // Une zone peut dépasser 1000 communes : lecture par tranches.
      const communes: { id: number; commune: string; code_postal: string | null }[] = [];
      for (let debut = 0; ; debut += 1000) {
        const c = await supabase
          .from("communes")
          .select("id,commune,code_postal")
          .in("zone_id", zones)
          .order("commune")
          .order("id")
          .range(debut, debut + 999);
        if (c.error) throw new Error(c.error.message);
        communes.push(...((c.data ?? []) as typeof communes));
        if ((c.data ?? []).length < 1000) break;
      }
      return { metiers, communes };
    },
  });

  async function chercher(e: FormEvent) {
    e.preventDefault();
    setErreur("");
    setMessage("");
    setNouveaux([]);
    if (!metier || !commune) return setErreur("Choisissez un métier et une commune.");
    setOccupe(true);
    try {
      const demande = await supabase
        .from("demandes_reperage")
        .insert({
          commercial_id: commercialId,
          metier_id: Number(metier),
          commune_id: Number(commune),
        })
        .select("id")
        .single();
      if (demande.error) throw new Error(demande.error.message);
      const id = (demande.data as { id: number }).id;
      const fin = Date.now() + DELAI_MAX_MS;
      let resultat: Resultat | null = null;
      while (Date.now() < fin) {
        await new Promise((r) => setTimeout(r, attente));
        const { data, error } = await supabase
          .from("demandes_reperage")
          .select("statut,trouves,crees,reste,prospect_ids")
          .eq("id", id)
          .single();
        if (error) throw new Error(error.message);
        const r = data as Resultat;
        if (r.statut === "Terminée" || r.statut === "Échec") {
          resultat = r;
          break;
        }
      }
      if (!resultat || resultat.statut === "Échec")
        throw new Error("La recherche n'a pas abouti. Réessayez dans quelques minutes.");
      const ids = resultat.prospect_ids ?? [];
      if (ids.length) {
        const p = await supabase
          .from("prospects")
          .select("id,enseigne,adresse,statut,metiers(metier)")
          .in("id", ids)
          .order("enseigne");
        if (p.error) throw new Error(p.error.message);
        setNouveaux(
          (
            (p.data ?? []) as unknown as {
              id: number;
              enseigne: string | null;
              adresse: string | null;
              statut: string | null;
              metiers: { metier: string | null } | null;
            }[]
          ).map((x) => ({
            id: x.id,
            enseigne: x.enseigne,
            adresse: x.adresse,
            statut: x.statut,
            score: null,
            classe: null,
            metier: x.metiers?.metier ?? null,
          })),
        );
        await qc.invalidateQueries({ queryKey: ["liste-a-visiter"] });
      }
      setMessage(messageResultat(resultat));
    } catch (err) {
      setErreur(err instanceof Error ? err.message : "La recherche n'a pas abouti.");
    } finally {
      setOccupe(false);
    }
  }

  const champ = "h-9 w-full rounded-md border border-input bg-white px-3 text-sm";

  return (
    <section className="mb-4 rounded-lg border bg-white p-5">
      <Button
        type="button"
        variant="outline"
        aria-expanded={ouvert}
        onClick={() => setOuvert(!ouvert)}
      >
        Chercher de nouveaux commerces
      </Button>
      {ouvert && (
        <div className="mt-4">
          {listes.isLoading ? (
            <p className="text-sm text-muted-foreground">Chargement…</p>
          ) : listes.error ? (
            <p className="text-sm text-destructive">
              Impossible de charger les métiers et communes.
            </p>
          ) : (listes.data?.communes.length ?? 0) === 0 ? (
            <p className="text-sm text-muted-foreground">
              Aucune zone ne vous est attribuée : la recherche se fait dans les communes de votre
              zone.
            </p>
          ) : (
            <form
              onSubmit={(e) => void chercher(e)}
              className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end"
            >
              <div>
                <Label htmlFor="rs-metier">Métier</Label>
                <select
                  id="rs-metier"
                  className={champ}
                  value={metier}
                  onChange={(e) => setMetier(e.target.value)}
                >
                  <option value="">Choisir…</option>
                  {listes.data?.metiers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.metier}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label htmlFor="rs-commune">Commune de ma zone</Label>
                <select
                  id="rs-commune"
                  className={champ}
                  value={commune}
                  onChange={(e) => setCommune(e.target.value)}
                >
                  <option value="">Choisir…</option>
                  {listes.data?.communes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.commune}
                      {c.code_postal ? ` (${c.code_postal})` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <Button type="submit" disabled={occupe}>
                {occupe ? "Recherche en cours…" : "Lancer la recherche"}
              </Button>
            </form>
          )}
          <p className="mt-2 text-xs text-muted-foreground">
            Source : annuaire Sirene (données au 31/10/2026). 20 fiches au plus par recherche, sans
            téléphone ni adresse mail. Les entreprises opposées à la prospection sont écartées.
          </p>
          <div aria-live="polite">
            {message && <p className="mt-3 text-sm font-semibold">{message}</p>}
            {erreur && <p className="mt-3 text-sm text-destructive">{erreur}</p>}
          </div>
          {nouveaux.length > 0 && (
            <ul className="mt-2 divide-y">
              {nouveaux.map((c) => {
                const pris = choisis.includes(c.id);
                return (
                  <li key={c.id} className="flex items-center gap-3 py-2">
                    <div className="min-w-0 flex-1 text-sm">
                      <div className="truncate font-semibold">{c.enseigne ?? "Sans nom"}</div>
                      <div className="truncate text-muted-foreground">
                        {[c.metier, c.adresse].filter(Boolean).join(" · ")}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      type="button"
                      variant={pris ? "outline" : "default"}
                      onClick={() => onChoisir(c)}
                    >
                      {pris ? "Retirer" : "Visiter aujourd'hui"}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
