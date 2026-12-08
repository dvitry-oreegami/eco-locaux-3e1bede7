import type { ReactNode } from "react";
import { Logo } from "./Logo";

/** Page d'accès (connexion, inscription…) : logo en haut à gauche, panneau vert à droite. */
export function PageAcces({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className="flex h-[88px] flex-none items-center border-b px-6 md:px-10">
        <Logo />
      </header>
      <div className="flex flex-1">
        <div className="flex flex-1 items-start justify-center bg-background px-4 pt-10 md:items-center md:pt-0">
          <div className="w-full max-w-[460px] rounded-lg border bg-white p-7">{children}</div>
        </div>
        <div className="relative hidden w-1/3 flex-none items-center justify-center bg-vert md:flex">
          <img
            src="/ecolocaux-dessin.png"
            alt=""
            aria-hidden="true"
            className="h-[145px] w-[138px] opacity-[.16] brightness-0 invert"
          />
        </div>
      </div>
    </div>
  );
}

export function Message({
  type,
  titre,
  children,
}: {
  type: "erreur" | "ok";
  titre?: string;
  children: ReactNode;
}) {
  const erreur = type === "erreur";
  return (
    <div
      role={erreur ? "alert" : "status"}
      className={`rounded-md border-2 px-3 py-2.5 text-sm ${erreur ? "border-destructive" : "border-vert"}`}
    >
      {titre && <div className="font-display font-semibold">{titre}</div>}
      {children}
    </div>
  );
}
