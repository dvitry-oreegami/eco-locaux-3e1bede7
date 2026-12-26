import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { RechercheSirene } from "@/components/eco/RechercheSirene";
import { Shell } from "@/components/eco/Shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { aujourdhui } from "@/lib/dates";

export const Route = createFileRoute("/_app/journee/tournee")({
  head: () => ({ meta: [{ title: "Construire ma tournée · Eco-Locaux" }] }),
  component: Page,
});

const MAX_COMMERCIAL = 20;
// Rôle Maintenance : liste « à visiter » sur tous les prospects, plafond de 100 par jour (choix provisoire).
const MAX_MAINTENANCE = 100;

type Commerce = {
  id: number;
  enseigne: string | null;
  adresse: string | null;
  statut: string | null;
  score: number | null;
  classe: string | null;
  metier?: string | null;
};

function Page() {
  const { profil } = useAuth();
  const moi = profil?.id;
  const maintenance = profil?.role === "Maintenance";
  const MAX = maintenance ? MAX_MAINTENANCE : MAX_COMMERCIAL;
  const jour = aujourdhui();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [saisie, setSaisie] = useState("");
  const [recherche, setRecherche] = useState("");
  const [choix, setChoix] = useState<Commerce[]>([]);
  const [nombre, setNombre] = useState("");
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState(false);

  // Tournée déjà validée aujourd'hui : on la recharge pour pouvoir ajouter ou retirer un commerce
  // sans tout reconstruire.
  const existante = useQuery({
    queryKey: ["tournee-existante", moi, jour],
    enabled: moi != null,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tournee_etapes")
        .select("prospect_id,ordre,prospects(enseigne,adresse,metiers(metier))")
        .eq("commercial_id", moi as number)
        .eq("jour", jour)
        .order("ordre");
      if (error) throw new Error(error.message);
      return (data ?? []) as unknown as {
        prospect_id: number;
        ordre: number;
        prospects: {
          enseigne: string | null;
          adresse: string | null;
          metiers: { metier: string | null } | null;
        } | null;
      }[];
    },
  });
  const rechargee = useRef(false);
  useEffect(() => {
    if (rechargee.current || !existante.isSuccess) return;
    rechargee.current = true;
    setChoix(
      existante.data.map((e) => ({
        id: e.prospect_id,
        enseigne: e.prospects?.enseigne ?? null,
        adresse: e.prospects?.adresse ?? null,
        metier: e.prospects?.metiers?.metier ?? null,
        statut: null,
        score: null,
        classe: null,
      })),
    );
  }, [existante.isSuccess, existante.data]);

  const demandees = useQuery({
    queryKey: ["visites-demandees", moi, jour],
    enabled: moi != null,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("visites_demandees")
        .select("nombre")
        .eq("commercial_id", moi as number)
        .eq("jour", jour)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return (data as { nombre: number } | null)?.nombre ?? null;
    },
  });

  const liste = useQuery({
    queryKey: ["liste-a-visiter", moi, jour, recherche, demandees.data, maintenance],
    enabled: moi != null && (maintenance || demandees.isSuccess),
    queryFn: async () => {
      const { data, error } = await supabase.rpc("liste_a_visiter", {
        p_recherche: recherche.trim() === "" ? undefined : recherche.trim(),
      });
      if (error) throw new Error(error.message);
      const lignes = (data ?? []) as Commerce[];
      // La fonction ne renvoie pas le métier : on le lit à part pour ces commerces.
      const ids = lignes.map((l) => l.id);
      if (ids.length === 0) return lignes;
      const m = await supabase.from("prospects").select("id,metiers(metier)").in("id", ids);
      if (m.error) return lignes; // le métier est un confort : la liste reste utilisable sans
      const parId = new Map(
        (
          (m.data ?? []) as unknown as { id: number; metiers: { metier: string | null } | null }[]
        ).map((x) => [x.id, x.metiers?.metier ?? null]),
      );
      return lignes.map((l) => ({ ...l, metier: parId.get(l.id) ?? null }));
    },
  });

  async function fixerNombre(e: FormEvent) {
    e.preventDefault();
    setErreur("");
    const n = Number(nombre);
    if (!Number.isInteger(n) || n < 1 || n > MAX)
      return setErreur(`Indiquez un nombre entier de 1 à ${MAX}.`);
    const { error } = await supabase
      .from("visites_demandees")
      .upsert(
        { commercial_id: moi as number, jour, nombre: n },
        { onConflict: "commercial_id,jour" },
      );
    if (error) return setErreur("Enregistrement impossible : " + error.message);
    await qc.invalidateQueries({ queryKey: ["visites-demandees"] });
    setNombre("");
  }

  function basculer(c: Commerce) {
    setChoix((cur) => {
      if (cur.some((x) => x.id === c.id)) return cur.filter((x) => x.id !== c.id);
      if (cur.length >= MAX) return cur;
      return [...cur, c];
    });
  }

  async function valider() {
    setErreur("");
    setOccupe(true);
    if (choix.length === 0) {
      const { error: e0 } = await supabase
        .from("tournee_etapes")
        .delete()
        .eq("commercial_id", moi as number)
        .eq("jour", jour);
      setOccupe(false);
      if (e0) return setErreur("Validation impossible : " + e0.message);
      await qc.invalidateQueries({ queryKey: ["journee"] });
      return void nav({ to: "/journee/du-jour" });
    }
    const lignes = choix.map((c, i) => ({
      commercial_id: moi as number,
      jour,
      prospect_id: c.id,
      ordre: i + 1,
      reporte: false,
    }));
    const { error } = await supabase
      .from("tournee_etapes")
      .upsert(lignes, { onConflict: "commercial_id,jour,prospect_id" });
    if (error) {
      setOccupe(false);
      return setErreur("Validation impossible : " + error.message);
    }
    const ids = choix.map((c) => c.id);
    const { error: e2 } = await supabase
      .from("tournee_etapes")
      .delete()
      .eq("commercial_id", moi as number)
      .eq("jour", jour)
      .not("prospect_id", "in", `(${ids.join(",")})`);
    setOccupe(false);
    if (e2)
      return setErreur(
        "Tournée enregistrée, mais l'ancienne n'a pas pu être nettoyée : " + e2.message,
      );
    await qc.invalidateQueries({ queryKey: ["journee"] });
    await qc.invalidateQueries({ queryKey: ["tournee-existante"] });
    void nav({ to: "/journee/du-jour" });
  }

  const nb = demandees.data;

  return (
    <Shell
      titre="Construire ma tournée"
      sousTitre="Ajoutez ou retirez des commerces : ceux déjà dans votre tournée du jour sont conservés."
      action={
        <Button
          onClick={() => void valider()}
          disabled={occupe || (choix.length === 0 && !(existante.data ?? []).length)}
        >
          Valider ma tournée
        </Button>
      }
    >
      {erreur && (
        <p className="mb-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive">{erreur}</p>
      )}

      {demandees.isLoading ? (
        <p className="text-sm text-muted-foreground">Chargement…</p>
      ) : nb == null && !maintenance ? (
        <form
          onSubmit={(e) => void fixerNombre(e)}
          className="max-w-md rounded-lg border bg-white p-5"
        >
          <Label htmlFor="nb">Combien de commerces voulez-vous visiter aujourd'hui ?</Label>
          <div className="mt-2 flex gap-2">
            <Input
              id="nb"
              inputMode="numeric"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
            />
            <Button type="submit">Enregistrer</Button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Le site vous propose ensuite ce nombre de commerces, du meilleur score au plus faible
            (maximum {MAX}).
          </p>
        </form>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          {(profil?.role === "Commercial" || maintenance) && moi != null && (
            <div className="min-w-0 lg:col-span-2">
              <RechercheSirene
                commercialId={moi}
                choisis={choix.map((c) => c.id)}
                onChoisir={basculer}
              />
            </div>
          )}
          <section className="rounded-lg border bg-white p-5">
            <form
              className="mb-4 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                setRecherche(saisie);
              }}
            >
              <Input
                aria-label="Rechercher par nom ou adresse"
                placeholder="Rechercher un commerce (nom ou adresse)"
                value={saisie}
                onChange={(e) => setSaisie(e.target.value)}
              />
              <Button type="submit" variant="outline">
                Chercher
              </Button>
            </form>
            {liste.isLoading ? (
              <p className="text-sm text-muted-foreground">Chargement…</p>
            ) : liste.error ? (
              <p className="text-sm text-destructive">Impossible de charger la liste.</p>
            ) : (liste.data ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {recherche
                  ? "Aucun commerce trouvé pour cette recherche."
                  : "Plus aucun commerce à proposer pour aujourd'hui (objectif du jour atteint ou aucune fiche disponible)."}
              </p>
            ) : (
              <ul className="divide-y">
                {(liste.data ?? []).map((c) => {
                  const pris = choix.some((x) => x.id === c.id);
                  return (
                    <li key={c.id} className="flex items-center gap-3 py-3">
                      <span className="w-10 flex-none font-display text-xl font-bold text-vert">
                        {c.score != null ? Math.round(c.score) : "–"}
                      </span>
                      <div className="min-w-0 flex-1 text-sm">
                        <div className="truncate font-semibold">{c.enseigne ?? "Sans nom"}</div>
                        <div className="truncate text-muted-foreground">
                          {[c.metier, c.adresse, c.classe].filter(Boolean).join(" · ")}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant={pris ? "outline" : "default"}
                        onClick={() => basculer(c)}
                      >
                        {pris ? "Retirer" : "Visiter aujourd'hui"}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          <aside className="h-fit rounded-lg border bg-white p-5">
            <h2 className="text-lg">Ma sélection</h2>
            <p className="mb-3 text-sm text-muted-foreground">
              {maintenance || nb == null
                ? `${choix.length} commerce${choix.length > 1 ? "s" : ""} choisi${choix.length > 1 ? "s" : ""} (${MAX} au maximum).`
                : `${choix.length} sur ${Math.min(nb, MAX)} commerce${nb > 1 ? "s" : ""} proposé${nb > 1 ? "s" : ""} aujourd'hui (${MAX} au maximum).`}
            </p>
            <ol className="space-y-1 text-sm">
              {choix.map((c, i) => (
                <li key={c.id} className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate">
                    {i + 1}. {c.enseigne ?? "Sans nom"}
                    {c.metier ? <span className="text-muted-foreground"> · {c.metier}</span> : null}
                  </span>
                  <Button size="sm" variant="outline" onClick={() => basculer(c)}>
                    Retirer
                  </Button>
                </li>
              ))}
            </ol>
            {choix.length === 0 && (
              <p className="text-sm text-muted-foreground">Aucun commerce dans la sélection.</p>
            )}
            <p className="mt-3 text-xs text-muted-foreground">
              Pour ajouter un commerce absent de la liste, cherchez-le par nom ou adresse.
            </p>
            {!maintenance && nb != null && (
              <form onSubmit={(e) => void fixerNombre(e)} className="mt-4 border-t pt-3">
                <Label htmlFor="nb2" className="text-sm">
                  Modifier le nombre de visites du jour (actuellement {nb})
                </Label>
                <div className="mt-2 flex gap-2">
                  <Input
                    id="nb2"
                    inputMode="numeric"
                    placeholder={`1 à ${MAX}`}
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                  />
                  <Button type="submit" variant="outline">
                    Changer
                  </Button>
                </div>
              </form>
            )}
          </aside>
        </div>
      )}
    </Shell>
  );
}
