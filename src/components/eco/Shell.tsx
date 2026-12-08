import { Link, useRouterState } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { libelleRole, menuPourRole } from "@/lib/roles";
import { Logo } from "./Logo";

/** Coque de l'application : logo en haut à gauche, colonne verte avec filigrane, nom du connecté en haut, déconnexion en bas. */
export function Shell({
  titre,
  sousTitre,
  action,
  children,
}: {
  titre: string;
  sousTitre?: string | undefined;
  action?: ReactNode | undefined;
  children: ReactNode;
}) {
  const { profil, deconnecter } = useAuth();
  const chemin = useRouterState({ select: (s) => s.location.pathname });
  const [ouvert, setOuvert] = useState(false);
  const menu = menuPourRole(profil?.role);
  const nom = profil?.nom ?? "";

  const colonne = (
    <div className="relative flex h-full flex-col gap-7 overflow-hidden bg-vert px-5 py-6 text-white">
      <img
        src="/ecolocaux-dessin.png"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute bottom-24 left-1/2 -ml-[69px] h-[145px] w-[138px] opacity-[.16] brightness-0 invert"
      />
      <div className="relative flex items-center gap-3">
        <span className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-orange font-display text-lg font-bold text-vert-fonce">
          {nom.charAt(0).toUpperCase() || "?"}
        </span>
        <div className="min-w-0">
          <div className="truncate font-display text-base font-semibold">{nom}</div>
          <div className="text-[13px] opacity-85">{libelleRole[profil?.role ?? ""] ?? ""}</div>
        </div>
      </div>
      <nav className="relative flex flex-col gap-1.5" aria-label="Menu principal">
        {menu.map((m) => {
          const actif = chemin.startsWith(m.to);
          return (
            <Link
              key={m.to}
              to={m.to}
              onClick={() => setOuvert(false)}
              className={`rounded-md px-3 py-2.5 text-[15px] font-medium ${actif ? "bg-vert-fonce font-semibold" : "hover:bg-vert-fonce/60"}`}
            >
              {m.label}
            </Link>
          );
        })}
      </nav>
      <div className="relative mt-auto">
        <Button className="w-full" onClick={() => void deconnecter()}>
          Se déconnecter
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="flex h-16 flex-none items-center justify-between border-b bg-white px-4 md:h-[88px] md:px-6">
        <Logo />
        <Button
          variant="outline"
          size="icon"
          className="md:hidden"
          aria-label="Ouvrir le menu"
          onClick={() => setOuvert(true)}
        >
          <Menu />
        </Button>
      </header>
      <div className="flex flex-1">
        <aside className="hidden w-[248px] flex-none md:block">{colonne}</aside>
        {ouvert && (
          <div className="fixed inset-0 z-50 flex md:hidden">
            <div className="flex w-[300px] flex-col bg-white">
              <div className="flex h-[72px] items-center justify-between px-4">
                <Logo />
              </div>
              <div className="flex-1">{colonne}</div>
            </div>
            <button
              className="flex-1 bg-black/40"
              aria-label="Fermer le menu"
              onClick={() => setOuvert(false)}
            >
              <X className="m-3 text-white" />
            </button>
          </div>
        )}
        <main className="min-w-0 flex-1 p-4 md:p-8">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold">{titre}</h1>
              {sousTitre && <p className="mt-1 text-sm text-muted-foreground">{sousTitre}</p>}
            </div>
            {action}
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
