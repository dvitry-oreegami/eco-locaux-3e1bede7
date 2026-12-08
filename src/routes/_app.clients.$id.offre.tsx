import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { bloque, eur, peutAgir, useDerniereVisite, useFiche, useScoring } from "@/lib/fiche";

export const Route = createFileRoute("/_app/clients/$id/offre")({
  component: Page,
});

type Offre = {
  id: number;
  offre: string | null;
  statut: string | null;
  facture_annuelle_ht: number | null;
  photo_facture_recue: boolean | null;
  accord_linky: string | null;
  fiche_secteur_renseignee: boolean | null;
  prix_pack_ht: number | null;
  facture_minimale_ht: number | null;
  facture_minimale_an1_ht: number | null;
  viabilite: string | null;
  pret_a_transmettre: string | null;
  a_dire_au_commercant: string | null;
  transmission_demandee_le: string | null;
};
type Ligne = {
  id: number;
  ligne: string | null;
  prix_ht_fige: number | null;
  remise_pct: number | null;
  type_ligne: string | null;
};
type Grille = {
  id: number;
  code: string;
  libelle: string | null;
  type: string | null;
  prix_ht: number | null;
  remise_pct: number | null;
};

const oui = (b: boolean | null | undefined) => (b ? "Oui" : "Non");

function Page() {
  const { id } = Route.useParams();
  const pid = Number(id);
  const { profil } = useAuth();
  const qc = useQueryClient();
  const f = useFiche(pid).data;
  const sc = useScoring(pid).data;
  const visite = useDerniereVisite(pid).data;
  const agir = peutAgir(profil?.role) && !bloque(f);
  const [choix, setChoix] = useState<"DIAG" | "PACK">("PACK");
  const [reseau, setReseau] = useState(false);
  const [confirme, setConfirme] = useState(false);
  const [erreur, setErreur] = useState("");

  const offre = useQuery({
    queryKey: ["fiche-offre", pid],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("v_offres")
        .select(
          "id,offre,statut,facture_annuelle_ht,photo_facture_recue,accord_linky,fiche_secteur_renseignee,prix_pack_ht,facture_minimale_ht,facture_minimale_an1_ht,viabilite,pret_a_transmettre,a_dire_au_commercant",
        )
        .eq("prospect_id", pid)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return null;
      const o = data as unknown as Offre;
      const [l, d] = await Promise.all([
        supabase
          .from("v_lignes_offre")
          .select("id,ligne,prix_ht_fige,remise_pct,type_ligne")
          .eq("offre_id", o.id),
        supabase.from("offres").select("transmission_demandee_le").eq("id", o.id).maybeSingle(),
      ]);
      if (l.error) throw new Error(l.error.message);
      o.transmission_demandee_le =
        (d.data as { transmission_demandee_le: string | null } | null)?.transmission_demandee_le ??
        null;
      return { offre: o, lignes: (l.data ?? []) as Ligne[] };
    },
  });
  const grille = useQuery({
    queryKey: ["grille"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("grille_tarifaire")
        .select("id,code,libelle,type,prix_ht,remise_pct");
      if (error) throw new Error(error.message);
      return (data ?? []) as Grille[];
    },
  });
  const rafraichir = () => qc.invalidateQueries({ queryKey: ["fiche-offre", pid] });

  const palier =
    sc?.palier ??
    (f?.surface_m2 ? (f.surface_m2 < 80 ? "S" : f.surface_m2 <= 200 ? "M" : "L") : null);
  const courante = offre.data?.offre;
  const active = courante && courante.statut !== "Abandonnée";

  async function creer() {
    setErreur("");
    if (!palier)
      return setErreur("Renseignez la surface de la fiche : elle fixe le palier de prix.");
    const g = grille.data ?? [];
    const code = `${choix}-${palier}`;
    const ligne = g.find((x) => x.code === code);
    if (!ligne) return setErreur(`Le code ${code} est absent de la grille tarifaire.`);
    const { data, error } = await supabase
      .from("offres")
      .insert({
        prospect_id: pid,
        visite_id: visite?.id ?? null,
        statut: "Brouillon",
        offre: `Offre ${f?.enseigne ?? ""}`.trim(),
        facture_annuelle_ht: visite?.facture_annuelle_ht ?? null,
        accord_linky: visite?.accord_linky ?? "Manquant",
        photo_facture_recue: false,
        fiche_secteur_renseignee: false,
      })
      .select("id")
      .single();
    if (error || !data) return setErreur(error?.message ?? "Création refusée.");
    const oid = (data as { id: number }).id;
    const lignes = [
      {
        offre_id: oid,
        grille_id: ligne.id,
        ligne: `${ligne.libelle ?? ligne.code} (${ligne.code})`,
        quantite: 1,
        prix_ht_fige: ligne.prix_ht,
        remise_pct: null as number | null,
      },
    ];
    const remise = g.find((x) => x.code === "REMISE-RESEAU");
    if (reseau && remise)
      lignes.push({
        offre_id: oid,
        grille_id: remise.id,
        ligne: remise.libelle ?? remise.code,
        quantite: 1,
        prix_ht_fige: null,
        remise_pct: remise.remise_pct,
      });
    const r = await supabase.from("lignes_offre").insert(lignes);
    if (r.error)
      return setErreur("Offre créée, mais les lignes ont été refusées : " + r.error.message);
    await rafraichir();
  }

  async function abandonner() {
    if (!courante) return;
    setErreur("");
    const { error } = await supabase
      .from("offres")
      .update({ statut: "Abandonnée" })
      .eq("id", courante.id);
    setConfirme(false);
    if (error) return setErreur(error.message);
    await rafraichir();
  }

  async function demander() {
    if (!courante) return;
    setErreur("");
    const { error } = await supabase
      .from("offres")
      .update({
        transmission_demandee_le: new Date().toISOString(),
        statut: "Transmise au service études",
      })
      .eq("id", courante.id);
    if (error) return setErreur(error.message);
    await rafraichir();
  }

  if (offre.isLoading) return <p className="text-sm text-muted-foreground">Chargement…</p>;

  if (!active)
    return (
      <section className="max-w-xl rounded-lg border bg-white p-5 text-sm">
        <h3 className="mb-2 text-lg font-semibold">Préparer l'offre</h3>
        {courante && (
          <p className="mb-3 text-muted-foreground">Dernière offre : {courante.statut}.</p>
        )}
        {agir ? (
          <div className="space-y-3">
            <p>
              Palier de prix : <b>{palier ?? "surface manquante"}</b> (prix lus dans la grille
              tarifaire, figés à la création).
            </p>
            <div className="space-y-1">
              <label className="flex items-center gap-2">
                <input type="radio" checked={choix === "PACK"} onChange={() => setChoix("PACK")} />
                Pack accompagnement 12 mois
              </label>
              <label className="flex items-center gap-2">
                <input type="radio" checked={choix === "DIAG"} onChange={() => setChoix("DIAG")} />
                Diagnostic express
              </label>
              <p className="text-xs text-muted-foreground">
                Pas de cumul DIAG + PACK. Travaux non chiffrés.
              </p>
            </div>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={reseau}
                onChange={(e) => setReseau(e.target.checked)}
              />
              Remise réseau 10 % (adhérent d'une association partenaire, justificatif vu)
            </label>
            <Button onClick={() => void creer()} disabled={grille.isLoading}>
              Créer l'offre (brouillon)
            </Button>
          </div>
        ) : (
          <p className="text-muted-foreground">
            {bloque(f) ? "Fiche bloquée." : "Lecture seule pour votre rôle."}
          </p>
        )}
        {erreur && <p className="mt-2 text-destructive">{erreur}</p>}
      </section>
    );

  const o = courante;
  const pret = /^oui/i.test(o.pret_a_transmettre ?? "");
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="rounded-lg border bg-white p-5">
        <h3 className="mb-3 text-lg font-semibold">
          {o.offre ?? "Offre"} · {o.statut}
        </h3>
        <table className="w-full text-sm">
          <thead className="text-left text-muted-foreground">
            <tr>
              <th className="py-1">Ligne</th>
              <th>Prix</th>
            </tr>
          </thead>
          <tbody>
            {(offre.data?.lignes ?? []).map((l) => (
              <tr key={l.id} className="border-t">
                <td className="py-2">{l.ligne}</td>
                <td>{l.remise_pct ? `${l.remise_pct} %` : eur(l.prix_ht_fige)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-muted-foreground">
          Prix pris dans la grille tarifaire, figés à la création. Pas de cumul DIAG + PACK. Travaux
          non chiffrés. Pour changer les lignes : abandonner puis recréer.
        </p>
        {agir && o.statut === "Brouillon" && (
          <div className="mt-3">
            {confirme ? (
              <span className="flex items-center gap-2 text-sm">
                Abandonner cette offre ?
                <Button size="sm" onClick={() => void abandonner()}>
                  Confirmer
                </Button>
                <Button size="sm" variant="outline" onClick={() => setConfirme(false)}>
                  Non
                </Button>
              </span>
            ) : (
              <Button size="sm" variant="outline" onClick={() => setConfirme(true)}>
                Abandonner l'offre
              </Button>
            )}
          </div>
        )}
      </section>

      <div className="space-y-5">
        <section className="rounded-lg border bg-white p-5 text-sm">
          <h3 className="mb-2 text-lg font-semibold">Viabilité sur 3 ans</h3>
          <dl className="space-y-1">
            <div className="flex justify-between">
              <dt>Facture annuelle HT</dt>
              <dd>{eur(o.facture_annuelle_ht)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Seuil 3 ans</dt>
              <dd>{eur(o.facture_minimale_ht)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Seuil 1re année</dt>
              <dd>{eur(o.facture_minimale_an1_ht)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Verdict</dt>
              <dd>{o.viabilite ?? "—"}</dd>
            </div>
          </dl>
          {o.a_dire_au_commercant && (
            <p className="mt-2 rounded-md bg-muted/60 p-2">{o.a_dire_au_commercant}</p>
          )}
          <p className="mt-2 text-xs text-muted-foreground">
            Seuils de la grille de score, électricité seule HT. Entre les deux seuils : dire que le
            pack n'est pas rentabilisé la 1re année.
          </p>
        </section>
        <section className="rounded-lg border bg-white p-5 text-sm">
          <h3 className="mb-2 text-lg font-semibold">
            Prêt à transmettre ? {o.pret_a_transmettre ?? "—"}
          </h3>
          <ul className="space-y-1">
            <li>Photo de la facture d'électricité : {oui(o.photo_facture_recue)}</li>
            <li>Accord Linky reçu : {oui(o.accord_linky === "Reçu")}</li>
            <li>
              Fiche secteur renseignée par le service études : {oui(o.fiche_secteur_renseignee)}
            </li>
            <li>Viabilité vérifiée : {o.viabilite ?? "—"}</li>
          </ul>
          {agir && o.statut === "Brouillon" && (
            <Button
              className="mt-3"
              disabled={!pret || !!o.transmission_demandee_le}
              onClick={() => void demander()}
            >
              Demander l'offre au service études
            </Button>
          )}
          <p className="mt-2 text-xs text-muted-foreground">
            Possible seulement si « prêt à transmettre » = Oui. L'envoi du mail au service études
            dépend du flux n8n 04, aujourd'hui inactif.
          </p>
        </section>
      </div>
      {erreur && <p className="text-sm text-destructive lg:col-span-2">{erreur}</p>}
    </div>
  );
}
