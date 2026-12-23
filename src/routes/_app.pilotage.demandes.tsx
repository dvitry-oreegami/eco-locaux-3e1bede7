import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { Fragment, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { aujourdhui } from "@/lib/dates";
import { dateFr } from "@/lib/fiche";

export const Route = createFileRoute("/_app/pilotage/demandes")({
  component: Page,
});

type Demande = {
  id: number;
  recue_le: string | null;
  enseigne: string | null;
  nom: string | null;
  gerant: string | null;
  siret: string | null;
  adresse: string | null;
  code_postal: string | null;
  email: string | null;
  telephone: string | null;
  message: string | null;
  disponibilite_visite: string | null;
  canal: string | null;
  commune_id: number | null;
  prospect_id: number | null;
  metier: string | null;
  commune_saisie: string | null;
  traitement: string | null;
  hors_zone_ou_cible: boolean | null;
  commercial_suggere_id: number | null;
  commercial_alerte_id: number | null;
  a_traiter_le: string | null;
};

const selectCls = "h-10 rounded-md border border-input bg-white px-3 text-sm";

function Page() {
  const qc = useQueryClient();
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [ouvert, setOuvert] = useState<number | null>(null);
  const [mode, setMode] = useState<"attribuer" | "sans-suite">("attribuer");
  const [com, setCom] = useState("");
  const [jour, setJour] = useState(aujourdhui());
  const [motif, setMotif] = useState("");

  const d = useQuery({
    queryKey: ["direction-demandes"],
    queryFn: async () => {
      const [r, c, z] = await Promise.all([
        supabase
          .from("demandes_entrantes")
          .select(
            "id,recue_le,enseigne,nom,gerant,siret,adresse,code_postal,email,telephone,message,disponibilite_visite,canal,commune_id,prospect_id,metier,commune_saisie,traitement,hors_zone_ou_cible,commercial_suggere_id,commercial_alerte_id,a_traiter_le",
          )
          .or("traitement.is.null,traitement.in.(Nouvelle,Attribuée,Qualifiée)")
          .order("recue_le", { ascending: false }),
        supabase
          .from("commerciaux")
          .select("id,nom")
          .eq("role", "Commercial")
          .eq("statut", "Actif")
          .order("nom"),
        supabase.from("zones").select("id,zone"),
      ]);
      if (r.error) throw new Error(r.error.message);
      if (c.error) throw new Error(c.error.message);
      const demandes = (r.data ?? []) as unknown as Demande[];
      const ids = [
        ...new Set(demandes.map((x) => x.commune_id).filter((v): v is number => v != null)),
      ];
      const communes = ids.length
        ? (((await supabase.from("communes").select("id,commune,zone_id").in("id", ids)).data ??
            []) as { id: number; commune: string | null; zone_id: number | null }[])
        : [];
      return {
        communes,
        zones: (z.data ?? []) as { id: number; zone: string | null }[],
        demandes,
        commerciaux: (c.data ?? []) as { id: number; nom: string | null }[],
      };
    },
  });

  const communeDe = (x: Demande) => d.data?.communes.find((c) => c.id === x.commune_id) ?? null;
  const zoneDe = (x: Demande) => {
    const zid = communeDe(x)?.zone_id;
    return zid ? (d.data?.zones.find((z) => z.id === zid)?.zone ?? null) : null;
  };
  const nom = (id: number | null) => d.data?.commerciaux.find((c) => c.id === id)?.nom ?? "—";

  function ouvrir(x: Demande, m: "attribuer" | "sans-suite") {
    setOuvert(x.id);
    setMode(m);
    setCom(
      x.commercial_alerte_id
        ? String(x.commercial_alerte_id)
        : x.commercial_suggere_id
          ? String(x.commercial_suggere_id)
          : "",
    );
    setJour(aujourdhui());
    setMotif("");
    setErr("");
    setMsg("");
  }

  async function attribuer(x: Demande) {
    if (!com) return setErr("Choisissez un commercial.");
    const { error } = await supabase.rpc("attribuer_demande", {
      p_demande: x.id,
      p_commercial: Number(com),
      p_jour: jour,
    });
    if (error) return setErr(error.message);
    setOuvert(null);
    setMsg(
      `Demande attribuée à ${nom(Number(com))} pour le ${dateFr(jour)}. L'action « Qualifier une demande » apparaît dans sa journée.`,
    );
    await qc.invalidateQueries({ queryKey: ["direction-demandes"] });
  }

  async function classer(x: Demande) {
    if (!motif.trim()) return setErr("Indiquez un motif.");
    const { error } = await supabase.rpc("classer_demande_sans_suite", {
      p_demande: x.id,
      p_motif: motif.trim(),
    });
    if (error) return setErr(error.message);
    setOuvert(null);
    setMsg("Demande classée sans suite. Le commerçant n'est pas prévenu.");
    await qc.invalidateQueries({ queryKey: ["direction-demandes"] });
  }

  if (d.isLoading) return <p className="text-sm text-muted-foreground">Chargement…</p>;
  if (d.error || !d.data)
    return <p className="text-sm text-destructive">Impossible de charger les demandes.</p>;

  return (
    <div className="space-y-4">
      {err && <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{err}</p>}
      {msg && <p className="rounded-md bg-vert/10 p-3 text-sm text-vert">{msg}</p>}
      {d.data.demandes.length === 0 ? (
        <p className="rounded-lg border bg-white p-5 text-sm text-muted-foreground">
          Aucune demande à traiter.
        </p>
      ) : (
        <section className="overflow-x-auto rounded-lg border bg-white">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-left">
              <tr>
                <th className="p-3">Reçue le</th>
                <th className="p-3">Commerce</th>
                <th className="p-3">Métier</th>
                <th className="p-3">Commune</th>
                <th className="p-3">Suggestion</th>
                <th className="p-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {d.data.demandes.map((x) => (
                <Fragment key={x.id}>
                  <tr className="border-t align-top">
                    <td className="p-3">{x.recue_le ? dateFr(x.recue_le) : "—"}</td>
                    <td className="p-3">
                      <div className="font-medium">
                        {x.prospect_id ? (
                          <Link
                            to="/clients/$id"
                            params={{ id: String(x.prospect_id) }}
                            className="text-vert-fonce underline"
                          >
                            {x.enseigne ?? x.nom ?? "Commerce sans nom"}
                          </Link>
                        ) : (
                          (x.enseigne ?? x.nom ?? "Commerce sans nom")
                        )}
                      </div>
                      {x.prospect_id && (
                        <div className="text-xs font-medium text-orange">
                          Fiche existante : cliquez sur le nom pour l'ouvrir
                        </div>
                      )}
                      <div className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                        {x.adresse && (
                          <div>
                            Adresse : {x.adresse}
                            {x.code_postal ? `, ${x.code_postal}` : ""}
                          </div>
                        )}
                        {x.gerant && <div>Gérant : {x.gerant}</div>}
                        {x.siret && <div>SIRET : {x.siret}</div>}
                        {x.nom && x.enseigne && x.nom !== x.gerant && <div>Contact : {x.nom}</div>}
                        {x.telephone && <div>Téléphone : {x.telephone}</div>}
                        {x.email && <div>E-mail : {x.email}</div>}
                        {x.disponibilite_visite && (
                          <div>Disponibilité : {x.disponibilite_visite}</div>
                        )}
                        {x.message && <div>Message : {x.message}</div>}
                        {x.canal && <div>Reçue par : {x.canal}</div>}
                      </div>
                    </td>
                    <td className="p-3">{x.metier ?? "—"}</td>
                    <td className="p-3">
                      {x.commune_saisie ?? communeDe(x)?.commune ?? "—"}
                      {x.code_postal && (
                        <div className="text-xs text-muted-foreground">{x.code_postal}</div>
                      )}
                    </td>
                    <td className="p-3">
                      {x.hors_zone_ou_cible
                        ? "Hors cible ou hors zone"
                        : x.commercial_suggere_id
                          ? nom(x.commercial_suggere_id)
                          : zoneDe(x)
                            ? `Aucun commercial sur la zone « ${zoneDe(x)} »`
                            : "Commune non reconnue : choisissez un commercial"}
                      {!x.hors_zone_ou_cible && zoneDe(x) && (
                        <div className="text-xs text-muted-foreground">Zone : {zoneDe(x)}</div>
                      )}
                      {x.traitement === "Attribuée" && (
                        <div className="text-xs text-muted-foreground">
                          Attribuée à {nom(x.commercial_alerte_id)}
                          {x.a_traiter_le ? ` · à traiter le ${dateFr(x.a_traiter_le)}` : ""}
                        </div>
                      )}
                    </td>
                    <td className="p-3">
                      {ouvert !== x.id && (
                        <div className="flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => ouvrir(x, "attribuer")}
                          >
                            {x.traitement === "Attribuée" ? "Réattribuer" : "Attribuer"}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => ouvrir(x, "sans-suite")}
                          >
                            Sans suite
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                  {ouvert === x.id && (
                    <tr className="bg-muted/30">
                      <td colSpan={6} className="p-3">
                        {mode === "attribuer" ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              className={selectCls}
                              value={com}
                              onChange={(e) => setCom(e.target.value)}
                            >
                              <option value="">Choisir un commercial</option>
                              {d.data.commerciaux.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.nom}
                                </option>
                              ))}
                            </select>
                            <Input
                              className="w-44"
                              aria-label="Jour de la visite"
                              type="date"
                              value={jour}
                              onChange={(e) => setJour(e.target.value)}
                            />
                            <div className="flex gap-2">
                              <Button size="sm" onClick={() => void attribuer(x)}>
                                Attribuer
                              </Button>
                              <Button size="sm" variant="outline" onClick={() => setOuvert(null)}>
                                Annuler
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <Input
                              className="max-w-md"
                              placeholder="Motif (obligatoire)"
                              maxLength={300}
                              value={motif}
                              onChange={(e) => setMotif(e.target.value)}
                            />
                            <div className="flex gap-2">
                              <Button
                                size="sm"
                                variant="destructive"
                                onClick={() => void classer(x)}
                              >
                                Classer
                              </Button>
                              <Button size="sm" variant="outline" onClick={() => setOuvert(null)}>
                                Annuler
                              </Button>
                            </div>
                          </div>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <p className="text-xs text-muted-foreground">
        L'attribution crée l'action « Qualifier une demande » dans la journée du commercial. Une
        demande hors Occitanie reçoit une réponse automatique, sans visite ni alerte. La suggestion
        est vide quand la zone n'a pas de titulaire. Les motifs proposés sont une liste provisoire à
        valider.
      </p>
    </div>
  );
}
