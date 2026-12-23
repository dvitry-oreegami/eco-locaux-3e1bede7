import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Logo } from "@/components/eco/Logo";
import { Message } from "@/components/eco/PageAcces";
import { SUPABASE_URL } from "@/integrations/supabase/client";

// Page publique (écran 43) : demande de visite d'un commerçant. Elle appelle la fonction publique
// `demande-entrante` ; les contrôles (piège anti-robot, délai minimal, plafond, consentement, zone)
// sont faits côté fonction et base. Aucune donnée n'est lue : la page ne fait qu'envoyer.
export const Route = createFileRoute("/demande-visite")({
  head: () => ({
    meta: [
      { title: "Demander une visite · Eco-Locaux" },
      {
        name: "description",
        content:
          "Commerçant en Occitanie : demandez la visite d'un conseiller Eco-Locaux pour réduire votre facture d'électricité.",
      },
    ],
  }),
  component: Page,
});

const URL_DEPOT = `${SUPABASE_URL}/functions/v1/demande-entrante`;

type Etat = "saisie" | "envoi" | "recue" | "hors_zone";

function Page() {
  const debut = useRef(Date.now());
  const [etat, setEtat] = useState<Etat>("saisie");
  const [erreur, setErreur] = useState("");
  const [f, setF] = useState({
    enseigne: "",
    adresse: "",
    commune: "",
    code_postal: "",
    gerant: "",
    nom: "",
    metier: "Autre commerce",
    siret: "",
    horaires: "",
    email: "",
    telephone: "",
    disponibilite_visite: "",
    message: "",
    consentement: false,
    site_web: "", // piège anti-robot : doit rester vide
  });
  const maj = (k: keyof typeof f, v: string | boolean) => setF((x) => ({ ...x, [k]: v }));

  const zoneErreur = useRef<HTMLDivElement>(null);
  const [essai, setEssai] = useState(0);

  // Après chaque envoi refusé, amène le message à l'écran et y place le focus.
  useEffect(() => {
    if (!erreur) return;
    zoneErreur.current?.scrollIntoView({ block: "center" });
    zoneErreur.current?.focus({ preventScroll: true });
  }, [erreur, essai]);

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    setEssai((n) => n + 1);
    setErreur("");
    if (!f.enseigne.trim()) return setErreur("Indiquez le nom de votre commerce.");
    if (!f.adresse.trim()) return setErreur("Indiquez l'adresse de votre commerce.");
    if (!f.commune.trim()) return setErreur("Indiquez la commune de votre commerce.");
    if (!/^[0-9]{5}$/.test(f.code_postal))
      return setErreur("Indiquez un code postal à 5 chiffres.");
    if (!f.email.trim() && !f.telephone.trim())
      return setErreur("Indiquez un téléphone ou une adresse e-mail.");
    if (f.siret.replace(/\s/g, "") && !/^[0-9]{14}$/.test(f.siret.replace(/\s/g, "")))
      return setErreur("Le SIRET doit comporter 14 chiffres (ou laissez le champ vide).");
    if (!f.consentement)
      return setErreur("Cochez la case pour que nous puissions traiter votre demande.");
    const corps: Record<string, unknown> = {
      enseigne: f.enseigne.trim(),
      adresse: f.adresse.trim(),
      commune: f.commune.trim(),
      code_postal: f.code_postal,
      gerant: f.gerant.trim(),
      nom: f.nom.trim(),
      metier: f.metier,
      siret: f.siret.replace(/\s/g, ""),
      horaires: f.horaires.trim(),
      email: f.email.trim(),
      telephone: f.telephone.trim(),
      disponibilite_visite: f.disponibilite_visite.trim(),
      message: f.message.trim(),
      consentement: true,
      canal: "Formulaire",
      site_web: f.site_web,
      delai_ms: Date.now() - debut.current,
    };
    for (const k of Object.keys(corps)) if (corps[k] === "") delete corps[k];
    setEtat("envoi");
    const ctrl = new AbortController();
    const minuteur = setTimeout(() => ctrl.abort(), 20000);
    try {
      const r = await fetch(URL_DEPOT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(corps),
        signal: ctrl.signal,
      });
      const j = (await r.json().catch(() => ({}))) as {
        ok?: boolean;
        hors_zone?: boolean;
        message?: string;
      };
      if (!r.ok || !j.ok) {
        setEtat("saisie");
        return setErreur(
          j.message ?? "Votre demande n'a pas pu être envoyée. Réessayez dans un instant.",
        );
      }
      setEtat(j.hors_zone ? "hors_zone" : "recue");
    } catch {
      setEtat("saisie");
      setErreur("Connexion impossible ou délai de 20 secondes dépassé. Réessayez dans un instant.");
    } finally {
      clearTimeout(minuteur);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className="flex h-16 flex-none items-center border-b px-4 md:h-[88px] md:px-10">
        <Logo />
      </header>
      <div className="flex flex-1 justify-center bg-background px-4 py-6">
        <div className="h-fit w-full max-w-[620px] rounded-lg border bg-white p-5 md:p-7">
          {etat === "recue" || etat === "hors_zone" ? (
            <div role="status" className="flex flex-col gap-3">
              <h1 className="text-3xl font-bold">Votre demande est bien reçue</h1>
              <p className="text-[15px]">
                {etat === "hors_zone"
                  ? "Eco-Locaux intervient uniquement en Occitanie : nous ne pourrons pas organiser de visite pour votre commerce. Merci de votre intérêt."
                  : "Un conseiller Eco-Locaux vous recontactera pour convenir d'une visite."}
              </p>
            </div>
          ) : (
            <form onSubmit={envoyer} noValidate className="flex flex-col gap-3">
              <h1 className="text-3xl font-bold">Demander une visite</h1>
              <p className="text-[15px] text-muted-foreground">
                Un conseiller Eco-Locaux vous recontacte. Réservé aux commerces d'Occitanie.
                Eco-Locaux ne vend pas d'énergie et ne fait pas les travaux.
              </p>
              {erreur && (
                <div ref={zoneErreur} tabIndex={-1} className="scroll-mt-4">
                  <Message type="erreur" titre="Demande non envoyée">
                    {erreur}
                  </Message>
                </div>
              )}
              <div className="flex flex-col gap-3 md:flex-row">
                <div className="flex flex-1 flex-col gap-1.5">
                  <Label htmlFor="enseigne">Nom ou enseigne *</Label>
                  <Input
                    id="enseigne"
                    autoComplete="organization"
                    maxLength={160}
                    placeholder="Votre commerce"
                    value={f.enseigne}
                    onChange={(e) => maj("enseigne", e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1.5 md:w-[180px]">
                  <Label htmlFor="commune">Commune *</Label>
                  <Input
                    id="commune"
                    autoComplete="address-level2"
                    maxLength={100}
                    placeholder="Commune"
                    value={f.commune}
                    onChange={(e) => maj("commune", e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1.5 md:w-[140px]">
                  <Label htmlFor="cp">Code postal *</Label>
                  <Input
                    id="cp"
                    inputMode="numeric"
                    autoComplete="postal-code"
                    maxLength={5}
                    placeholder="00000"
                    value={f.code_postal}
                    onChange={(e) => maj("code_postal", e.target.value.replace(/\D/g, ""))}
                  />
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="adresse">Adresse du commerce *</Label>
                <Input
                  id="adresse"
                  autoComplete="street-address"
                  maxLength={200}
                  placeholder="Numéro, rue, commune"
                  value={f.adresse}
                  onChange={(e) => maj("adresse", e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-3 md:flex-row">
                <div className="flex flex-1 flex-col gap-1.5">
                  <Label htmlFor="gerant">Nom du gérant</Label>
                  <Input
                    id="gerant"
                    autoComplete="name"
                    maxLength={120}
                    placeholder="Prénom Nom"
                    value={f.gerant}
                    onChange={(e) => maj("gerant", e.target.value)}
                  />
                </div>
                <div className="flex flex-1 flex-col gap-1.5">
                  <Label htmlFor="contact">Nom du contact, si différent</Label>
                  <Input
                    id="contact"
                    maxLength={120}
                    placeholder="Personne à rappeler"
                    value={f.nom}
                    onChange={(e) => maj("nom", e.target.value)}
                  />
                </div>
              </div>
              <div className="flex flex-col gap-3 md:flex-row">
                <div className="flex flex-1 flex-col gap-1.5">
                  <Label htmlFor="email">E-mail</Label>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    maxLength={200}
                    placeholder="contact@exemple.fr"
                    value={f.email}
                    onChange={(e) => maj("email", e.target.value)}
                  />
                </div>
                <div className="flex flex-1 flex-col gap-1.5">
                  <Label htmlFor="tel">Téléphone</Label>
                  <Input
                    id="tel"
                    type="tel"
                    autoComplete="tel"
                    maxLength={30}
                    placeholder="06 00 00 00 00"
                    value={f.telephone}
                    onChange={(e) => maj("telephone", e.target.value)}
                  />
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="siret">N° SIRET (facultatif)</Label>
                <Input
                  id="siret"
                  inputMode="numeric"
                  maxLength={17}
                  placeholder="14 chiffres"
                  value={f.siret}
                  onChange={(e) => maj("siret", e.target.value.replace(/[^\d ]/g, ""))}
                />
              </div>
              <div className="flex flex-col gap-3 md:flex-row">
                <div className="flex flex-1 flex-col gap-1.5">
                  <Label htmlFor="metier">Type de commerce</Label>
                  <select
                    id="metier"
                    className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm"
                    value={f.metier}
                    onChange={(e) => maj("metier", e.target.value)}
                  >
                    <option>Boulangerie-pâtisserie</option>
                    <option>Restaurant</option>
                    <option>Pressing</option>
                    <option>Autre commerce</option>
                  </select>
                </div>
                <div className="flex flex-1 flex-col gap-1.5">
                  <Label htmlFor="horaires">Horaires d'ouverture</Label>
                  <Input
                    id="horaires"
                    maxLength={300}
                    placeholder="Ex. mar-sam 8h-19h"
                    value={f.horaires}
                    onChange={(e) => maj("horaires", e.target.value)}
                  />
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="dispo">Disponibilité pour la visite</Label>
                <select
                  id="dispo"
                  className="h-10 w-full rounded-md border border-input bg-white px-3 text-sm"
                  value={f.disponibilite_visite}
                  onChange={(e) => maj("disponibilite_visite", e.target.value)}
                >
                  <option value="">— au choix —</option>
                  <option>Matin avant ouverture</option>
                  <option>Après-midi hors rush</option>
                  <option>Jour de fermeture</option>
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="msg">Message</Label>
                <Textarea
                  id="msg"
                  maxLength={2000}
                  placeholder="Votre demande"
                  value={f.message}
                  onChange={(e) => maj("message", e.target.value)}
                />
              </div>
              {/* Piège anti-robot : invisible pour une personne, rempli par un robot */}
              <div
                aria-hidden="true"
                className="absolute -left-[10000px] h-px w-px overflow-hidden"
              >
                <label>
                  Ne pas remplir ce champ
                  <input
                    tabIndex={-1}
                    autoComplete="off"
                    value={f.site_web}
                    onChange={(e) => maj("site_web", e.target.value)}
                  />
                </label>
              </div>
              <label className="flex items-start gap-2.5 text-sm leading-relaxed">
                <input
                  type="checkbox"
                  className="mt-1 h-[18px] w-[18px] flex-none"
                  checked={f.consentement}
                  onChange={(e) => maj("consentement", e.target.checked)}
                />
                <span>J'accepte d'être recontacté au sujet de ma demande (consentement) *</span>
              </label>
              <Button type="submit" disabled={etat === "envoi"} className="w-full">
                {etat === "envoi" ? "Envoi…" : "Envoyer ma demande"}
              </Button>
              <p className="text-xs leading-normal text-muted-foreground">
                * Obligatoire. E-mail ou téléphone obligatoire. Contact RGPD et durée de
                conservation : à définir.
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
