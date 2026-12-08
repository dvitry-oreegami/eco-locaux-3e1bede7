import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { heureParis } from "@/lib/dates";
import { bloque, dateFr, peutAgir, useDerniereVisite, useFiche } from "@/lib/fiche";
import { lienGmail, lienMailto, remplir, restantes } from "@/lib/mails";

export const Route = createFileRoute("/_app/clients/$id/mail")({
  component: Page,
});

const CODES = [
  { code: "E1", label: "E1 · Confirmation de rendez-vous" },
  { code: "E2", label: "E2 · Récapitulatif de visite" },
  { code: "E4", label: "E4 · Relance" },
  { code: "E5", label: "E5 · Reprise de contact" },
  { code: "E6", label: "E6 · Absent" },
];
const selectCls = "h-10 w-full rounded-md border border-input bg-white px-3 text-sm";

type Modele = {
  id: number;
  code: string;
  registre: string;
  objet: string | null;
  corps: string | null;
};
type Rdv = { date_heure: string; canal: string | null; statut: string | null };
type Rel = {
  type: string | null;
  date_prevue: string | null;
  reportee_au: string | null;
  statut: string | null;
};

function Page() {
  const { id } = Route.useParams();
  const pid = Number(id);
  const { profil } = useAuth();
  const qc = useQueryClient();
  const f = useFiche(pid).data;
  const visite = useDerniereVisite(pid).data;
  const agir = peutAgir(profil?.role) && !bloque(f);
  const [code, setCode] = useState<string | null>(null);
  const [registre, setRegistre] = useState("Vouvoiement");
  const [message, setMessage] = useState("");
  const [copie, setCopie] = useState(false);

  const donnees = useQuery({
    queryKey: ["fiche-mail", pid],
    queryFn: async () => {
      const [m, r, rel] = await Promise.all([
        supabase
          .from("modeles_mails")
          .select("id,code,registre,objet,corps")
          .in(
            "code",
            CODES.map((c) => c.code),
          ),
        supabase
          .from("rendez_vous")
          .select("date_heure,canal,statut")
          .eq("prospect_id", pid)
          .in("statut", ["Confirmé", "Déplacé"])
          .order("date_heure", { ascending: true }),
        supabase
          .from("relances")
          .select("type,date_prevue,reportee_au,statut")
          .eq("prospect_id", pid)
          .in("statut", ["À faire", "Reportée", "Validée"])
          .order("date_prevue", { ascending: true }),
      ]);
      for (const x of [m, r, rel]) if (x.error) throw new Error(x.error.message);
      return {
        modeles: (m.data ?? []) as Modele[],
        rdv: (r.data ?? []) as Rdv[],
        relances: (rel.data ?? []) as Rel[],
      };
    },
  });

  const d = donnees.data;
  const prochainRdv =
    d?.rdv.find((x) => new Date(x.date_heure).getTime() >= Date.now()) ?? d?.rdv[0];
  const prochaineRelance = d?.relances.find((x) => x.statut !== "Validée");

  // Règle du mail proposé : E6 si dernière visite Absent · E1 si rendez-vous Confirmé ou Déplacé ·
  // E4 ou E5 si relance planifiée · E2 si une visite « Reçu » existe.
  const propose = useMemo(() => {
    if (!d) return "E2";
    if (visite?.issue === "Absent") return "E6";
    if (prochainRdv) return "E1";
    if (prochaineRelance)
      return prochaineRelance.type === "Reprise de contact à 12 mois" ? "E5" : "E4";
    return "E2";
  }, [d, visite, prochainRdv, prochaineRelance]);
  const actif = code ?? propose;

  const modele = d?.modeles.find((x) => x.code === actif && x.registre === registre) ?? null;

  const { objet, corps, manque } = useMemo(() => {
    if (!modele || !f) return { objet: "", corps: "", manque: [] as string[] };
    const rdv = prochainRdv;
    const lien = f.jeton_desinscription
      ? `${import.meta.env["VITE_SUPABASE_URL"] ?? "https://aaigbivobxmeqmzkcfgf.supabase.co"}/functions/v1/desinscription?t=${f.jeton_desinscription}`
      : "";
    const recap: string[] = [];
    if (visite?.facture_annuelle_ht)
      recap.push(
        `- Facture d'électricité annuelle : environ ${Math.round(visite.facture_annuelle_ht)} € HT`,
      );
    if (visite?.type_contrat && visite.type_contrat !== "Je ne sais pas")
      recap.push(`- Contrat : ${visite.type_contrat}`);
    if (visite?.accord_linky === "Reçu") recap.push("- Accord Linky reçu");
    const rel = prochaineRelance;
    const v = {
      bonjour: f.contact ? `Bonjour ${f.contact},` : "Bonjour,",
      date_visite: visite ? dateFr(visite.fin_reelle ?? visite.created_at) : "",
      rdv_date: rdv ? dateFr(rdv.date_heure) : "",
      rdv_heure: rdv ? heureParis(rdv.date_heure).replace(":", " h ") : "",
      rdv_canal:
        rdv?.canal === "Appel du commercial"
          ? " par téléphone"
          : rdv?.canal === "Repassez sur place"
            ? " sur place"
            : "",
      rdv_intitule: "",
      relance_date: rel ? dateFr(rel.reportee_au ?? rel.date_prevue) : "",
      relance_texte: "",
      recap: recap.join("\n"),
      commercial: profil?.nom ?? "",
      lien_desinscription: lien,
    };
    const o = remplir(modele.objet ?? "", v);
    const c = remplir(modele.corps ?? "", v);
    return { objet: o, corps: c, manque: restantes(o + c) };
  }, [modele, f, visite, prochainRdv, prochaineRelance, profil]);

  async function copier() {
    try {
      await navigator.clipboard.writeText(`${objet}\n\n${corps}`);
      setCopie(true);
    } catch {
      setMessage("Copie impossible : sélectionnez le texte à la main.");
    }
  }

  async function marquerEnvoye() {
    if (!modele) return;
    setMessage("");
    const { error } = await supabase.from("mails_envoyes").insert({
      prospect_id: pid,
      modele_id: modele.id,
      visite_id: visite?.id ?? null,
      objet,
      corps,
      statut: "Envoyé",
      envoye_le: new Date().toISOString(),
      valide_le: new Date().toISOString(),
      valide_par_id: profil?.id ?? null,
    });
    if (error) return setMessage(error.message);
    setMessage("Envoi enregistré.");
    await qc.invalidateQueries({ queryKey: ["fiche-historique", pid] });
  }

  if (donnees.isLoading) return <p className="text-sm text-muted-foreground">Chargement…</p>;
  if (bloque(f))
    return (
      <section className="rounded-lg border bg-white p-5 text-sm">
        Aucun mail ne peut être préparé ni envoyé à ce commerce ({bloque(f)}).
      </section>
    );

  return (
    <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
      <section className="space-y-3 rounded-lg border bg-white p-5">
        <h3 className="text-lg font-semibold">Mail proposé</h3>
        <div className="flex flex-wrap gap-3">
          <label className="text-sm">
            <span className="mb-1 block font-medium">Modèle</span>
            <select className={selectCls} value={actif} onChange={(e) => setCode(e.target.value)}>
              {CODES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                  {c.code === propose ? " (proposé)" : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">Ton</span>
            <select
              className={selectCls}
              value={registre}
              onChange={(e) => setRegistre(e.target.value)}
            >
              <option>Vouvoiement</option>
              <option>Tutoiement</option>
            </select>
          </label>
        </div>
        {!modele ? (
          <p className="text-sm text-muted-foreground">
            Aucun modèle validé pour {actif} en {registre.toLowerCase()}.
          </p>
        ) : (
          <>
            <div className="text-sm">
              <div className="font-medium">À : {f?.email ?? "(pas d'e-mail sur la fiche)"}</div>
              <div className="mt-1">
                <span className="font-medium">Objet :</span> {objet}
              </div>
            </div>
            <pre className="whitespace-pre-wrap rounded-md border bg-muted/30 p-3 font-sans text-sm">
              {corps}
            </pre>
            {manque.length > 0 && (
              <p className="text-sm text-destructive">
                À compléter à la main avant l'envoi : {manque.join(", ")}.
              </p>
            )}
            {agir ? (
              <div className="flex flex-wrap gap-2">
                <a
                  className="inline-flex h-10 items-center rounded-md bg-orange px-4 text-sm font-semibold text-vert-fonce"
                  href={lienGmail(f?.email ?? "", objet, corps)}
                  target="_blank"
                  rel="noreferrer"
                >
                  Ouvrir dans Gmail
                </a>
                <a
                  className="inline-flex h-10 items-center rounded-md border px-4 text-sm font-medium"
                  href={lienMailto(f?.email ?? "", objet, corps)}
                >
                  Autre messagerie
                </a>
                <Button variant="outline" onClick={() => void copier()}>
                  {copie ? "Copié" : "Copier le texte"}
                </Button>
                <Button variant="outline" onClick={() => void marquerEnvoye()}>
                  J'ai envoyé ce mail
                </Button>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Lecture seule pour votre rôle.</p>
            )}
            {message && <p className="text-sm">{message}</p>}
          </>
        )}
      </section>
      <section className="rounded-lg border bg-white p-5 text-sm">
        <h3 className="mb-2 text-lg font-semibold">Règle du mail proposé</h3>
        <p>
          E2 si une visite « Reçu » existe · E1 si rendez-vous Confirmé ou Déplacé · E4 ou E5 si
          relance planifiée · E6 si dernière visite « Absent » · E3 si offre « Validée » (envoyé par
          le flux n8n 05).
        </p>
        <p className="mt-2 text-xs text-muted-foreground">
          Rien n'est envoyé automatiquement. Le bouton « Envoyer » du flux n8n 02 n'est pas proposé
          tant que ce flux est inactif. « J'ai envoyé ce mail » enregistre l'envoi. Le ton «
          tutoiement » est un choix de Denis ; le dossier Eco-Locaux prescrit le vouvoiement.
          Mention d'opposition à la prospection : à valider juridiquement.
        </p>
      </section>
    </div>
  );
}
