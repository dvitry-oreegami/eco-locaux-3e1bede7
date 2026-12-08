import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "@/components/eco/Shell";

export const Route = createFileRoute("/_app/offres")({
  head: () => ({ meta: [{ title: "Offres · Eco-Locaux" }] }),
  component: Page,
});

function Page() {
  return (
    <Shell titre="Offres" sousTitre="Offres transmises au service études, en lecture seule.">
      <div className="rounded-lg border bg-white p-6 text-sm text-muted-foreground">
        Écran à construire au lot 4 (écran 41 de la maquette).
      </div>
    </Shell>
  );
}
