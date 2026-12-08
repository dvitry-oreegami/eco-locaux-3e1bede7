import { Outlet, createFileRoute, useRouterState } from "@tanstack/react-router";
import { Shell } from "@/components/eco/Shell";
import { Onglets } from "@/components/eco/Onglets";

export const Route = createFileRoute("/_app/pilotage")({
  head: () => ({ meta: [{ title: "Pilotage · Eco-Locaux" }] }),
  component: Page,
});

// Les autres onglets (rapport, ce qui marche, arguments, grille, textes des mails) arrivent au lot 4b.
const ONGLETS = [{ to: "/pilotage/demandes", label: "Demandes entrantes" }];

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
