import { Outlet, createFileRoute, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { menuPourRole } from "@/lib/roles";
import { Shell } from "@/components/eco/Shell";
import { AccesRefuse } from "@/components/eco/Etats";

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
  }, [session, profil, menu, nav]);

  if (session === undefined || profil === undefined || !session || !profil || menu.length === 0) {
    return <p className="p-8 text-sm text-muted-foreground">Chargement…</p>;
  }
  if (!autorise) {
    return (
      <Shell titre="Accès refusé">
        <AccesRefuse />
      </Shell>
    );
  }
  return <Outlet />;
}
