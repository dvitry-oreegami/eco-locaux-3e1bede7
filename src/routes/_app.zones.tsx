import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "@/components/eco/Shell";

export const Route = createFileRoute("/_app/zones")({
  head: () => ({ meta: [{ title: "Zones · Eco-Locaux" }] }),
  component: Page,
});

function Page() {
  return (
    <Shell titre="Zones" sousTitre="Attribuer, transférer ou retirer une zone à un commercial.">
      <div className="rounded-lg border bg-white p-6 text-sm text-muted-foreground">
        Écran à construire au lot 4 (écrans 29 à 31 de la maquette).
      </div>
    </Shell>
  );
}
