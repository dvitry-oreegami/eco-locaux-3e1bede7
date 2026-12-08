import { Outlet, createFileRoute, useRouterState } from "@tanstack/react-router";
import { Shell } from "@/components/eco/Shell";
import { Onglets } from "@/components/eco/Onglets";

export const Route = createFileRoute("/_app/pilotage")({
  head: () => ({ meta: [{ title: "Pilotage · Eco-Locaux" }] }),
  component: Page,
});

const ONGLETS = [
  { to: "/pilotage", label: "Rapport de la semaine", exact: true },
  { to: "/pilotage/marche", label: "Ce qui marche" },
  { to: "/pilotage/demandes", label: "Demandes entrantes" },
  { to: "/pilotage/arguments", label: "Arguments" },
  { to: "/pilotage/grille", label: "Grille de score" },
  { to: "/pilotage/mails", label: "Textes des mails" },
];

function Page() {
  const chemin = useRouterState({ select: (s) => s.location.pathname });
  return (
    <Shell
      titre="Pilotage"
      sousTitre="Rapport, mesures, demandes entrantes, arguments, grille de score, textes des mails."
    >
      <Onglets liste={ONGLETS} chemin={chemin} />
      <Outlet />
    </Shell>
  );
}
