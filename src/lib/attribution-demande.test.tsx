import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentType } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => {
  const lignes: Record<string, unknown[]> = {
    demandes_entrantes: [{ id: 1, enseigne: "Commerce fictif", traitement: "Nouvelle" }],
    commerciaux: [{ id: 2, nom: "Commercial fictif" }],
  };
  // Chaque méthode renvoie la même requête ; « await » rend les lignes de la table.
  const requete = (table: string) => {
    const q: Record<string, unknown> = {
      then: (ok: (v: unknown) => unknown) => ok({ data: lignes[table] ?? [], error: null }),
    };
    for (const m of ["select", "or", "order", "eq", "in"]) q[m] = () => q;
    return q;
  };
  return { supabase: { from: requete, rpc: vi.fn() } };
});

import { Route } from "@/routes/_app.pilotage.demandes";

const Page = Route.options.component as ComponentType;

async function ouvrir(bouton: string) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Page />
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByRole("button", { name: bouton }));
}

afterEach(cleanup);

describe("attribution d'une demande", () => {
  it("n'affiche que le formulaire d'attribution", async () => {
    await ouvrir("Attribuer");
    expect(document.body.textContent).not.toContain("mode ===");
    expect(screen.queryByPlaceholderText("Motif (obligatoire)")).toBeNull();
    expect(screen.getByRole("combobox")).toBeTruthy();
  });

  it("n'affiche que le motif pour « Sans suite »", async () => {
    await ouvrir("Sans suite");
    expect(screen.getByPlaceholderText("Motif (obligatoire)")).toBeTruthy();
    expect(screen.queryByRole("combobox")).toBeNull();
  });
});
