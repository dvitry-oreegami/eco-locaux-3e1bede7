import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Message, PageAcces } from "@/components/eco/PageAcces";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/attente")({
  head: () => ({ meta: [{ title: "Compte en attente · Eco-Locaux" }] }),
  component: Attente,
});

function Attente() {
  const { session, profil, deconnecter } = useAuth();
  const nav = useNavigate();
  useEffect(() => {
    if (session === null) void nav({ to: "/connexion", replace: true });
    else if (profil) void nav({ to: "/", replace: true });
  }, [session, profil, nav]);
  return (
    <PageAcces>
      <div className="flex flex-col gap-3.5">
        <h1 className="text-3xl font-bold">Compte en attente</h1>
        <Message type="ok">
          Votre adresse est confirmée mais la direction commerciale n'a pas encore validé votre
          accès. Vous recevrez l'accès dès la validation.
        </Message>
        <Button onClick={() => void deconnecter().then(() => nav({ to: "/connexion" }))}>
          Se déconnecter
        </Button>
        <Link to="/" className="text-sm font-medium text-vert underline">
          Vérifier à nouveau
        </Link>
      </div>
    </PageAcces>
  );
}
