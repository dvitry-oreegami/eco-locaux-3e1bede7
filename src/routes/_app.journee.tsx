import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "@/components/eco/Shell";

export const Route = createFileRoute("/_app/journee")({
  head: () => ({ meta: [{ title: "Ma journée · Eco-Locaux" }] }),
  component: Page,
});

function Page() {
  return (
    <Shell titre="Ma journée" sousTitre="Votre prospection, vos demandes et votre tournée du jour.">
      <div className="rounded-lg border bg-white p-6 text-sm text-muted-foreground">
        Écran à construire au lot 2 (écrans 07 à 16 de la maquette).
      </div>
    </Shell>
  );
}
