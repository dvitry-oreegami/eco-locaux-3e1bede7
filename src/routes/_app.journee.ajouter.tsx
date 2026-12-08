import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Shell } from "@/components/eco/Shell";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { aujourdhui } from "@/lib/dates";
import { ajouterALaTournee } from "@/lib/tournee";

export const Route = createFileRoute("/_app/journee/ajouter")({
  head: () => ({ meta: [{ title: "Ajouter un commerce · Eco-Locaux" }] }),
  component: Page,
});

const selectCls = "h-10 w-full rounded-md border border-input bg-white px-3 text-sm";
const SOURCES = [
  { valeur: "Saisie", libelle: "Saisie sur place" },
  { valeur: "Google Maps", libelle: "Google Maps" },
  { valeur: "Photo devanture", libelle: "Photo de devanture" },
  { valeur: "Sirene", libelle: "Sirene" },
];

type Commune = {
  id: number;
  commune: string;
  code_postal: string | null;
  perimetre_occitanie: boolean;
};
type Existant = {
  id: number;
  enseigne: string | null;
  adresse: string | null;
  commune: string | null;
  metier: string | null;
  statut: string | null;
  commercial_nom: string | null;
  visible: boolean;
  raison: string;
  exclu: boolean;
  opposition: boolean;
};

function Champ({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

function Page() {
  const { profil } = useAuth();
  const moi = profil?.id;
  const nav = useNavigate();
  const [v, setV] = useState<Record<string, string>>({ source: "Saisie" });
  const set = (k: string) => (e: { target: { value: string } }) =>
    setV((cur) => ({ ...cur, [k]: e.target.value }));
  const [commune, setCommune] = useState<Commune | null>(null);
  const [texteCommune, setTexteCommune] = useState("");
  const [tournee, setTournee] = useState(true);
  const [existants, setExistants] = useState<Existant[] | null>(null);
  const [erreur, setErreur] = useState("");
  const [info, setInfo] = useState("");
  const [occupe, setOccupe] = useState(false);

  const metiers = useQuery({
    queryKey: ["metiers"],
    queryFn: async () => {
      const { data, error } = await supabase.from("metiers").select("id,metier").order("metier");
      if (error) throw new Error(error.message);
      return (data ?? []) as { id: number; metier: string }[];
    },
  });

  const communes = useQuery({
    queryKey: ["communes", texteCommune],
    enabled: texteCommune.trim().length >= 2 && !commune,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("chercher_communes", {
        p_texte: texteCommune.trim(),
      });
      if (error) throw new Error(error.message);
      return (data ?? []) as Commune[];
    },
  });

  const val = (k: string) => (v[k] ?? "").trim();
  const exacts = (existants ?? []).filter((e) => e.raison !== "Nom proche dans la commune");
  const proches = (existants ?? []).filter((e) => e.raison === "Nom proche dans la commune");

  async function creer() {
    const siret = val("siret").replace(/\D/g, "");
    const surface = val("surface").replace(",", ".");
    const { data, error } = await supabase
      .from("prospects")
      .insert({
        enseigne: val("nom"),
        metier_id: Number(val("metier")),
        commune_id: (commune as Commune).id,
        adresse: val("adresse") || null,
        siret: siret || null,
        surface_m2: surface ? Number(surface) : null,
        contact: val("contact") || null,
        fonction_contact: val("fonction") || null,
        telephone: val("telephone") || null,
        email: val("email") || null,
        horaires: val("horaires") || null,
        source_reperage: val("source") || "Saisie",
        notes: val("notes") || null,
        origine: "Repérage terrain",
        commercial_id: moi as number,
        statut: "Nouveau",
        rapprochement_sirene: "À rapprocher",
        controle_bodacc: "Non contrôlé",
        date_collecte: aujourdhui(),
      })
      .select("id")
      .single();
    if (error) {
      setOccupe(false);
      return setErreur(
        /doublon|unique/i.test(error.message)
          ? "La base refuse la création : ce commerce existe déjà. Rien n'a été enregistré."
          : "Enregistrement impossible : " + error.message,
      );
    }
    const id = (data as { id: number }).id;
    let message = "Commerce enregistré.";
    if (tournee) {
      const e = await ajouterALaTournee(moi as number, id);
      message += e ? ` Ajout à la tournée impossible : ${e}` : " Ajouté à votre tournée du jour.";
    }
    setOccupe(false);
    setInfo(message);
    void nav({ to: "/journee/du-jour" });
  }

  async function envoyer(e: FormEvent, forcer = false) {
    e.preventDefault();
    setErreur("");
    setInfo("");
    if (!val("nom") || !val("metier") || !commune)
      return setErreur("Obligatoires : nom, métier, commune.");
    if (!commune.perimetre_occitanie)
      return setErreur(
        "Cette commune est hors Occitanie : un commercial ne peut pas y créer de fiche. Demandez au manager.",
      );
    const siret = val("siret").replace(/\D/g, "");
    if (val("siret") && siret.length !== 14)
      return setErreur("Le SIRET doit comporter 14 chiffres.");
    const surface = val("surface").replace(",", ".");
    if (surface && !(Number(surface) > 0))
      return setErreur("La surface doit être un nombre supérieur à 0.");
    setOccupe(true);
    if (!forcer) {
      const { data, error } = await supabase.rpc("chercher_commerce_existant", {
        p_enseigne: val("nom"),
        p_adresse: val("adresse"),
        p_commune_id: commune.id,
        p_siret: siret,
      });
      if (error) {
        setOccupe(false);
        return setErreur("Vérification des doublons impossible : " + error.message);
      }
      const trouves = (data ?? []) as Existant[];
      setExistants(trouves);
      const exacts = trouves.filter((t) => t.raison !== "Nom proche dans la commune");
      if (exacts.length > 0 || trouves.some((t) => !t.visible) || trouves.length > 0) {
        setOccupe(false);
        return;
      }
    }
    await creer();
  }

  async function dejaLa(ex: Existant) {
    setErreur("");
    const e = await ajouterALaTournee(moi as number, ex.id);
    if (e) return setErreur("Ajout à la tournée impossible : " + e);
    void nav({ to: "/journee/du-jour" });
  }

  return (
    <Shell
      titre="Ajouter un commerce"
      sousTitre="Pour un commerce que la liste ne vous propose pas. Obligatoires : nom, métier, commune."
    >
      <form
        onSubmit={(e) => void envoyer(e)}
        className="max-w-2xl space-y-4 rounded-lg border bg-white p-5"
      >
        {erreur && (
          <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{erreur}</p>
        )}
        {info && <p className="rounded-md bg-vert/10 p-3 text-sm text-vert">{info}</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Champ id="nom" label="Nom du commerce *">
            <Input id="nom" value={v["nom"] ?? ""} onChange={set("nom")} />
          </Champ>
          <Champ id="metier" label="Métier *">
            <select
              id="metier"
              className={selectCls}
              value={v["metier"] ?? ""}
              onChange={set("metier")}
            >
              <option value="">Choisir…</option>
              {(metiers.data ?? []).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.metier}
                </option>
              ))}
            </select>
          </Champ>
          <div className="sm:col-span-2">
            <Label htmlFor="commune">Commune *</Label>
            {commune ? (
              <div className="flex items-center gap-2 text-sm">
                <span className="font-semibold">
                  {commune.commune} {commune.code_postal}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setCommune(null);
                    setTexteCommune("");
                    setExistants(null);
                  }}
                >
                  Changer
                </Button>
              </div>
            ) : (
              <>
                <Input
                  id="commune"
                  placeholder="Nom ou code postal"
                  value={texteCommune}
                  onChange={(e) => setTexteCommune(e.target.value)}
                />
                {(communes.data ?? []).length > 0 && (
                  <ul className="mt-1 max-h-48 overflow-auto rounded-md border bg-white text-sm">
                    {(communes.data ?? []).map((c) => (
                      <li key={c.id}>
                        <button
                          type="button"
                          className="w-full px-3 py-2 text-left hover:bg-muted"
                          onClick={() => {
                            setCommune(c);
                            setExistants(null);
                          }}
                        >
                          {c.commune} {c.code_postal}
                          {c.perimetre_occitanie ? "" : " (hors Occitanie)"}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
          <Champ id="adresse" label="Adresse">
            <Input id="adresse" value={v["adresse"] ?? ""} onChange={set("adresse")} />
          </Champ>
          <Champ id="siret" label="SIRET">
            <Input
              id="siret"
              inputMode="numeric"
              placeholder="14 chiffres"
              value={v["siret"] ?? ""}
              onChange={set("siret")}
            />
          </Champ>
          <Champ id="surface" label="Surface (m²)">
            <Input
              id="surface"
              inputMode="decimal"
              value={v["surface"] ?? ""}
              onChange={set("surface")}
            />
          </Champ>
          <Champ id="horaires" label="Horaires">
            <Input id="horaires" value={v["horaires"] ?? ""} onChange={set("horaires")} />
          </Champ>
          <Champ id="contact" label="Contact">
            <Input
              id="contact"
              placeholder="Prénom Nom"
              value={v["contact"] ?? ""}
              onChange={set("contact")}
            />
          </Champ>
          <Champ id="fonction" label="Fonction">
            <Input id="fonction" value={v["fonction"] ?? ""} onChange={set("fonction")} />
          </Champ>
          <Champ id="telephone" label="Téléphone">
            <Input
              id="telephone"
              inputMode="tel"
              value={v["telephone"] ?? ""}
              onChange={set("telephone")}
            />
          </Champ>
          <Champ id="email" label="E-mail">
            <Input id="email" type="email" value={v["email"] ?? ""} onChange={set("email")} />
          </Champ>
          <Champ id="source" label="Source du repérage">
            <select
              id="source"
              className={selectCls}
              value={v["source"] ?? "Saisie"}
              onChange={set("source")}
            >
              {SOURCES.map((s) => (
                <option key={s.valeur} value={s.valeur}>
                  {s.libelle}
                </option>
              ))}
            </select>
          </Champ>
        </div>
        <Champ id="notes" label="Notes">
          <textarea
            id="notes"
            rows={3}
            className="w-full rounded-md border border-input bg-white px-3 py-2 text-sm"
            value={v["notes"] ?? ""}
            onChange={set("notes")}
          />
        </Champ>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={tournee} onChange={(e) => setTournee(e.target.checked)} />
          L'ajouter à ma tournée du jour
        </label>

        {exacts.length > 0 && (
          <section className="rounded-md border border-orange bg-orange/10 p-4 text-sm">
            <h3 className="mb-2 font-semibold">Ce commerce existe déjà dans la base</h3>
            <ul className="space-y-3">
              {exacts.map((ex) => (
                <li key={ex.id}>
                  <div>
                    {ex.enseigne} · {ex.commune} · {ex.raison.toLowerCase()}. Création impossible.
                  </div>
                  {ex.visible ? (
                    ex.exclu || ex.opposition ? (
                      <p className="mt-1 text-muted-foreground">
                        Cette fiche porte « ne pas démarcher » : ajout à la tournée impossible.
                      </p>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        className="mt-2"
                        onClick={() => void dejaLa(ex)}
                      >
                        Ajouter à ma tournée
                      </Button>
                    )
                  ) : (
                    <p className="mt-1">
                      Cette fiche existe déjà mais vous n'y avez pas accès. Elle est suivie par{" "}
                      {ex.commercial_nom ?? "un autre commercial"}. Demandez au manager de vous la
                      confier.
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {exacts.length === 0 && proches.length > 0 && (
          <section className="rounded-md border border-orange bg-orange/10 p-4 text-sm">
            <h3 className="mb-2 font-semibold">
              Un commerce au nom proche existe dans cette commune
            </h3>
            <ul className="mb-3 space-y-1">
              {proches.map((p) => (
                <li key={p.id}>
                  {p.enseigne} · {p.commune}
                  {p.visible
                    ? ""
                    : ` (fiche suivie par ${p.commercial_nom ?? "un autre commercial"}, hors de vos droits)`}
                  . Est-ce le même ?
                </li>
              ))}
            </ul>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={occupe}
              onClick={(e) => void envoyer(e, true)}
            >
              C'est un autre commerce : créer quand même
            </Button>
          </section>
        )}

        <div className="flex items-center gap-3">
          <Button type="submit" disabled={occupe}>
            Enregistrer
          </Button>
          <Link to="/journee" className={buttonVariants({ variant: "outline" })}>
            Annuler
          </Link>
        </div>
      </form>
    </Shell>
  );
}
