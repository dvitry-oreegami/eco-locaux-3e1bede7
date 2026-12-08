import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";

/** États transverses (écran 42 de la maquette) : vide, chargement, erreur, confirmation, succès, accès refusé. */

export function EtatVide({
  children,
  action,
}: {
  children: ReactNode;
  action?: { to: string; label: string };
}) {
  return (
    <div className="flex flex-col items-start gap-2 rounded-lg border bg-white p-4 text-sm">
      <p className="leading-relaxed">{children}</p>
      {action && (
        <Link
          to={action.to}
          className="rounded-md bg-orange px-3.5 py-2 text-[13px] font-semibold text-vert-fonce"
        >
          {action.label}
        </Link>
      )}
    </div>
  );
}

export function Chargement({ texte = "Chargement…" }: { texte?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col gap-2 rounded-lg border bg-white p-4"
    >
      <div className="h-3 animate-pulse rounded-md bg-muted" />
      <div className="h-3 w-[70%] animate-pulse rounded-md bg-muted" />
      <div className="h-3 w-[85%] animate-pulse rounded-md bg-muted" />
      <p className="text-sm">{texte}</p>
    </div>
  );
}

export function ErreurBloc({
  titre = "Le service ne répond pas",
  children,
  onRetry,
}: {
  titre?: string;
  children?: ReactNode;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex items-center gap-4 rounded-lg border-2 border-destructive bg-white px-4 py-3.5"
    >
      <div className="min-w-0 flex-1">
        <div className="font-display text-[15px] font-semibold">{titre}</div>
        <div className="mt-1 text-sm leading-normal">
          {children ?? "Réessayez dans un instant."}
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="rounded-md bg-orange px-3.5 py-2 text-[13px] font-semibold text-vert-fonce"
        >
          Réessayer
        </button>
      )}
    </div>
  );
}

export function Confirmation({
  titre,
  children,
  libelle = "Confirmer",
  onConfirm,
  onAnnuler,
}: {
  titre: string;
  children?: ReactNode;
  libelle?: string;
  onConfirm: () => void;
  onAnnuler?: () => void;
}) {
  return (
    <div
      role="alertdialog"
      aria-label={titre}
      className="flex items-center gap-4 rounded-lg border-2 border-orange bg-white px-4 py-3.5"
    >
      <div className="min-w-0 flex-1">
        <div className="font-display text-[15px] font-semibold">{titre}</div>
        {children && <div className="mt-1 text-sm leading-normal">{children}</div>}
      </div>
      {onAnnuler && (
        <button type="button" onClick={onAnnuler} className="text-[13px] font-semibold underline">
          Annuler
        </button>
      )}
      <button
        type="button"
        onClick={onConfirm}
        className="rounded-md bg-orange px-3.5 py-2 text-[13px] font-semibold text-vert-fonce"
      >
        {libelle}
      </button>
    </div>
  );
}

/** Message de succès collé en haut de la fenêtre, visible même en bas de fiche. */
export function Succes({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="sticky top-2 z-40 rounded-lg border-2 border-vert bg-white px-4 py-3 text-sm shadow-sm"
    >
      {children}
    </div>
  );
}

export function AccesRefuse() {
  return (
    <div role="alert" className="rounded-lg border bg-white p-4 text-sm leading-relaxed">
      <div className="mb-1 font-display text-[15px] font-semibold text-vert">Accès refusé</div>
      Votre rôle ne donne pas accès à cet écran. Contactez la direction commerciale.
    </div>
  );
}
