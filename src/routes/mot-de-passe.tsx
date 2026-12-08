import { Link, createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Message, PageAcces } from "@/components/eco/PageAcces";
import { supabase } from "@/integrations/supabase/client";
import { traduireErreur } from "@/lib/auth";

export const Route = createFileRoute("/mot-de-passe")({
  head: () => ({ meta: [{ title: "Mot de passe oublié · Eco-Locaux" }] }),
  component: MotDePasse,
});

// Deux étapes : 1) code reçu par e-mail  2) nouveau mot de passe.
function MotDePasse() {
  const [etape, setEtape] = useState<1 | 2>(1);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [mdp, setMdp] = useState("");
  const [mdp2, setMdp2] = useState("");
  const [verifie, setVerifie] = useState(false);
  const [erreur, setErreur] = useState("");
  const [info, setInfo] = useState("");
  const [fini, setFini] = useState(false);
  const [occupe, setOccupe] = useState(false);

  async function demander(e: FormEvent) {
    e.preventDefault();
    setErreur("");
    setOccupe(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
    setOccupe(false);
    if (error) return setErreur(traduireErreur(error));
    setEtape(2);
    setInfo(
      "Si un compte existe avec cette adresse, un code vient de lui être envoyé. Regardez aussi les courriers indésirables.",
    );
  }

  async function changer(e: FormEvent) {
    e.preventDefault();
    setErreur("");
    if (mdp.length < 12) return setErreur("Mot de passe : 12 caractères au moins.");
    if (mdp !== mdp2) return setErreur("Les deux mots de passe sont différents.");
    setOccupe(true);
    if (!verifie) {
      const { error } = await supabase.auth.verifyOtp({
        type: "recovery",
        email: email.trim(),
        token: code.replace(/\s/g, ""),
      });
      if (error) {
        setOccupe(false);
        return setErreur(traduireErreur(error));
      }
      setVerifie(true);
    }
    const { error } = await supabase.auth.updateUser({ password: mdp });
    if (error) {
      setOccupe(false);
      return setErreur(traduireErreur(error));
    }
    await supabase.auth.signOut();
    setOccupe(false);
    setFini(true);
  }

  return (
    <PageAcces>
      <div className="flex flex-col gap-3.5">
        <h1 className="text-3xl font-bold">
          {etape === 1 ? "Mot de passe oublié" : "Nouveau mot de passe"}
        </h1>
        {erreur && <Message type="erreur">{erreur}</Message>}
        {fini ? (
          <>
            <Message type="ok">
              Mot de passe modifié. Vous pouvez vous connecter avec le nouveau.
            </Message>
            <Button asChild>
              <Link to="/connexion">Retour à la connexion</Link>
            </Button>
          </>
        ) : etape === 1 ? (
          <form onSubmit={demander} className="flex flex-col gap-3.5">
            <p className="text-sm text-muted-foreground">
              Saisissez votre adresse e-mail : un code vous est envoyé.
            </p>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="email">Adresse e-mail *</Label>
              <Input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <Button type="submit" disabled={occupe}>
              Recevoir le code
            </Button>
            <Link to="/connexion" className="text-sm font-medium text-vert underline">
              Retour à la connexion
            </Link>
          </form>
        ) : (
          <form onSubmit={changer} className="flex flex-col gap-3.5">
            {info && <Message type="ok">{info}</Message>}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="code">Code reçu *</Label>
              <Input
                id="code"
                inputMode="numeric"
                required
                disabled={verifie}
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="mdp">Nouveau mot de passe * (12 caractères au moins)</Label>
              <Input
                id="mdp"
                type="password"
                autoComplete="new-password"
                required
                value={mdp}
                onChange={(e) => setMdp(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="mdp2">Confirmer le mot de passe *</Label>
              <Input
                id="mdp2"
                type="password"
                autoComplete="new-password"
                required
                value={mdp2}
                onChange={(e) => setMdp2(e.target.value)}
              />
            </div>
            <Button type="submit" disabled={occupe}>
              Enregistrer
            </Button>
          </form>
        )}
      </div>
    </PageAcces>
  );
}
