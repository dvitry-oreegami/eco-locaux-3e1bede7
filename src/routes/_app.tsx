import { Outlet, createFileRoute, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { menuPourRole } from "@/lib/roles";

// Zone connectée : renvoie vers la connexion sans session, vers « Compte en attente » sans
// validation, et vers le premier écran du menu si le rôle n'a pas accès à la page demandée.
export const Route = createFileRoute("/_app")({ component: ZoneConnectee });

function ZoneConnectee() {
  const { session, profil } = useAuth();
  const nav = useNavigate();
  const chemin = useRouterState({ select: (s) => s.location.pathname });
  const menu = menuPourRole(profil?.role);
  const autorise = menu.some((m) => chemin.startsWith(m.to));

  useEffect(() => {
    if (session === undefined || profil === undefined) return;
    if (!session) void nav({ to: "/connexion", replace: true });
    else if (!profil || menu.length === 0) void nav({ to: "/attente", replace: true });
    else if (!autorise) void nav({ to: menu[0]?.to ?? "/attente", replace: true });
  }, [session, profil, autorise, menu, nav]);

  if (session === undefined || profil === undefined || !session || !profil || !autorise) {
    return <p className="p-8 text-sm text-muted-foreground">Chargement…</p>;
  }
  return <Outlet />;
}
