import { Link, createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Message, PageAcces } from "@/components/eco/PageAcces";
import { supabase } from "@/integrations/supabase/client";
import { traduireErreur } from "@/lib/auth";

export const Route = createFileRoute("/inscription")({
  head: () => ({ meta: [{ title: "Créer mon compte · Eco-Locaux" }] }),
  component: Inscription,
});

const CHAMPS = [
  ["prenom", "Prénom"],
  ["nom", "Nom"],
  ["telephone", "Téléphone"],
  ["adresse", "Adresse"],
  ["code_postal", "Code postal"],
  ["ville", "Ville"],
] as const;

function Inscription() {
  const [v, setV] = useState<Record<string, string>>({});
  const [erreur, setErreur] = useState("");
  const [fait, setFait] = useState(false);
  const [occupe, setOccupe] = useState(false);
  const set = (k: string) => (e: { target: { value: string } }) =>
    setV((o) => ({ ...o, [k]: e.target.value }));

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    setErreur("");
    const infos: Record<string, string> = {};
    for (const [k] of CHAMPS) infos[k] = (v[k] ?? "").trim();
    if (Object.values(infos).some((x) => !x)) return setErreur("Remplissez tous les champs.");
    if ((v["mdp"] ?? "").length < 12) return setErreur("Mot de passe : 12 caractères au moins.");
    if (v["mdp"] !== v["mdp2"]) return setErreur("Les deux mots de passe sont différents.");
    setOccupe(true);
    const { error } = await supabase.auth.signUp({
      email: (v["email"] ?? "").trim(),
      password: v["mdp"] ?? "",
      options: { data: { demande: "commercial", ...infos } },
    });
    setOccupe(false);
    if (error) return setErreur(traduireErreur(error));
    setFait(true);
  }

  return (
    <PageAcces>
      {fait ? (
        <div className="flex flex-col gap-3.5">
          <h1 className="text-3xl font-bold">Demande envoyée</h1>
          <Message type="ok">
            Confirmez d'abord votre adresse e-mail avec le lien reçu. La direction commerciale
            valide ensuite votre compte.
          </Message>
          <Button asChild>
            <Link to="/connexion">Retour à la connexion</Link>
          </Button>
        </div>
      ) : (
        <form onSubmit={envoyer} className="flex flex-col gap-3">
          <h1 className="text-3xl font-bold">Créer mon compte</h1>
          <p className="text-sm text-muted-foreground">
            Votre demande est validée par la direction commerciale avant le premier accès.
          </p>
          {erreur && <Message type="erreur">{erreur}</Message>}
          {CHAMPS.map(([k, l]) => (
            <div key={k} className="flex flex-col gap-1.5">
              <Label htmlFor={k}>{l} *</Label>
              <Input id={k} required value={v[k] ?? ""} onChange={set(k)} />
            </div>
          ))}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email">Adresse e-mail *</Label>
            <Input
              id="email"
              type="email"
              required
              value={v["email"] ?? ""}
              onChange={set("email")}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="mdp">Mot de passe * (12 caractères au moins)</Label>
            <Input
              id="mdp"
              type="password"
              autoComplete="new-password"
              required
              value={v["mdp"] ?? ""}
              onChange={set("mdp")}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="mdp2">Confirmer le mot de passe *</Label>
            <Input
              id="mdp2"
              type="password"
              autoComplete="new-password"
              required
              value={v["mdp2"] ?? ""}
              onChange={set("mdp2")}
            />
          </div>
          <Button type="submit" disabled={occupe}>
            {occupe ? "Envoi…" : "Envoyer ma demande"}
          </Button>
          <Link to="/connexion" className="text-sm font-medium text-vert underline">
            Retour à la connexion
          </Link>
        </form>
      )}
    </PageAcces>
  );
}
