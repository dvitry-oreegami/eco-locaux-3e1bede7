import { Link } from "@tanstack/react-router";

/** Logo Eco-Locaux : fichier d'origine, non modifié, toujours en haut à gauche sur fond blanc. Cliquable : retour à l'accueil. */
export function Logo({ className = "" }: { className?: string }) {
  return (
    <Link to="/" aria-label="Eco-Locaux : retour à l'accueil" className="block">
      <img
        src="/ecolocaux-logo.png"
        alt="Eco-locaux"
        className={`block h-auto w-[208px] ${className}`}
      />
    </Link>
  );
}
