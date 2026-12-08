import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "@/components/eco/Shell";

export const Route = createFileRoute("/_app/clients")({
  head: () => ({ meta: [{ title: "Mes clients · Eco-Locaux" }] }),
  component: Page,
});

function Page() {
  return (
    <Shell
      titre="Mes clients"
      sousTitre="Prospects visités et suivis : relances, rendez-vous, offres."
    >
      <div className="rounded-lg border bg-white p-6 text-sm text-muted-foreground">
        Écran à construire au lot 3 (écrans 17 à 28 de la maquette).
      </div>
    </Shell>
  );
}
