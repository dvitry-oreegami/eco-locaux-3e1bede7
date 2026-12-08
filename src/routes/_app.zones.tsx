import { Outlet, createFileRoute, useRouterState } from "@tanstack/react-router";
import { Shell } from "@/components/eco/Shell";
import { Onglets } from "@/components/eco/Onglets";

export const Route = createFileRoute("/_app/zones")({
  head: () => ({ meta: [{ title: "Zones · Eco-Locaux" }] }),
  component: Page,
});

const ONGLETS = [
  { to: "/zones", label: "Zones", exact: true },
  { to: "/zones/objectifs", label: "Objectifs du mois" },
  { to: "/zones/comptes", label: "Comptes à valider" },
];

function Page() {
  const chemin = useRouterState({ select: (s) => s.location.pathname });
  return (
    <Shell titre="Zones" sousTitre="Zones, objectifs de prospection et comptes des commerciaux.">
      <Onglets liste={ONGLETS} chemin={chemin} />
      <Outlet />
    </Shell>
  );
}
