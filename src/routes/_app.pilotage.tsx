import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "@/components/eco/Shell";

export const Route = createFileRoute("/_app/pilotage")({
  head: () => ({ meta: [{ title: "Pilotage · Eco-Locaux" }] }),
  component: Page,
});

function Page() {
  return (
    <Shell
      titre="Pilotage"
      sousTitre="Rapport, mesures, demandes entrantes, arguments, grille de score, textes des mails."
    >
      <div className="rounded-lg border bg-white p-6 text-sm text-muted-foreground">
        Écran à construire au lot 4 (écrans 32 à 39 de la maquette).
      </div>
    </Shell>
  );
}
