import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { menuPourRole } from "@/lib/roles";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "Eco-Locaux · Application commerciale" }] }),
  component: Accueil,
});

function Accueil() {
  const { session, profil } = useAuth();
  const nav = useNavigate();
  useEffect(() => {
    if (session === undefined || profil === undefined) return;
    if (!session) void nav({ to: "/connexion", replace: true });
    else if (!profil) void nav({ to: "/attente", replace: true });
    else void nav({ to: menuPourRole(profil.role)[0]?.to ?? "/attente", replace: true });
  }, [session, profil, nav]);
  return <p className="p-8 text-sm text-muted-foreground">Chargement…</p>;
}
