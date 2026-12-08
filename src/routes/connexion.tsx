import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Message, PageAcces } from "@/components/eco/PageAcces";
import { supabase } from "@/integrations/supabase/client";
import { traduireErreur } from "@/lib/auth";

export const Route = createFileRoute("/connexion")({
  head: () => ({ meta: [{ title: "Connexion · Eco-Locaux" }] }),
  component: Connexion,
});

function Connexion() {
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [mdp, setMdp] = useState("");
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState(false);

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    setErreur("");
    setOccupe(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password: mdp,
    });
    setOccupe(false);
    if (error) return setErreur(traduireErreur(error));
    void nav({ to: "/", replace: true });
  }

  return (
    <PageAcces>
      <form onSubmit={envoyer} className="flex flex-col gap-3.5">
        <h1 className="text-3xl font-bold">Connexion</h1>
        <p className="text-sm text-muted-foreground">
          Accès réservé à l'équipe commerciale Eco-Locaux.
        </p>
        {erreur && (
          <Message type="erreur" titre="Connexion impossible">
            {erreur}
          </Message>
        )}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email">Adresse e-mail *</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="mdp">Mot de passe *</Label>
          <Input
            id="mdp"
            type="password"
            autoComplete="current-password"
            required
            value={mdp}
            onChange={(e) => setMdp(e.target.value)}
          />
        </div>
        <Button type="submit" disabled={occupe}>
          {occupe ? "Connexion…" : "Se connecter"}
        </Button>
        <div className="flex justify-between text-sm">
          <Link to="/mot-de-passe" className="font-medium text-vert underline">
            Mot de passe oublié
          </Link>
          <Link to="/inscription" className="font-medium text-vert underline">
            Créer mon compte
          </Link>
        </div>
      </form>
    </PageAcces>
  );
}
