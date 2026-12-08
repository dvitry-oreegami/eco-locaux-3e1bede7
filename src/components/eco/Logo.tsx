/** Logo Eco-Locaux : fichier d'origine, non modifié, toujours en haut à gauche sur fond blanc. */
export function Logo({ className = "" }: { className?: string }) {
  return (
    <img
      src="/ecolocaux-logo.png"
      alt="Eco-locaux"
      className={`block h-auto w-[208px] ${className}`}
    />
  );
}
