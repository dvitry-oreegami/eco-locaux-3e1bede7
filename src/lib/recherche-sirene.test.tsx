import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const insertions: unknown[] = [];

vi.mock("@/integrations/supabase/client", () => {
  const lignes: Record<string, unknown[]> = {
    zones_commerciaux: [{ zone_id: 9 }],
    metiers: [
      { id: 7, metier: "Restaurant", priorite: "Prioritaire 2", codes_naf: ["56.10A"] },
      { id: 6, metier: "Laverie", priorite: "Hors cible court terme", codes_naf: ["96.01B"] },
    ],
    communes: [{ id: 5, commune: "Commune fictive", code_postal: "34000" }],
    prospects: [{ id: 42, enseigne: "Commerce fictif", adresse: "1 rue fictive", metiers: null }],
  };
  const unique: Record<string, unknown> = {
    demandes_reperage: {
      id: 1,
      statut: "Terminée",
      trouves: 1,
      crees: 1,
      reste: 0,
      prospect_ids: [42],
    },
  };
  const requete = (table: string) => {
    let seul = false;
    const q: Record<string, unknown> = {
      then: (ok: (v: unknown) => unknown) =>
        ok({ data: seul ? unique[table] : (lignes[table] ?? []), error: null }),
    };
    for (const m of ["select", "order", "eq", "in", "range"]) q[m] = () => q;
    q["insert"] = (v: unknown) => (insertions.push(v), q);
    q["single"] = () => ((seul = true), q);
    return q;
  };
  return { supabase: { from: requete } };
});

import { messageResultat, RechercheSirene } from "@/components/eco/RechercheSirene";

afterEach(cleanup);

describe("recherche Sirene à la demande", () => {
  it("enregistre la demande, propose les fiches créées et les ajoute au choix", async () => {
    const choisir = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RechercheSirene commercialId={3} choisis={[]} onChoisir={choisir} attente={1} />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Chercher de nouveaux commerces" }));
    fireEvent.change(await screen.findByLabelText("Métier"), { target: { value: "7" } });
    expect(screen.queryByRole("option", { name: "Laverie" })).toBeNull();
    fireEvent.change(screen.getByLabelText("Commune de ma zone"), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Lancer la recherche" }));
    fireEvent.click(await screen.findByRole("button", { name: "Visiter aujourd'hui" }));
    expect(insertions).toEqual([{ commercial_id: 3, metier_id: 7, commune_id: 5 }]);
    expect(choisir).toHaveBeenCalledWith(expect.objectContaining({ id: 42 }));
    expect(screen.getByText("1 nouvelle fiche créée.")).toBeTruthy();
  });

  it("dit quand la commune ne donne rien", () => {
    const r = { statut: "Terminée", crees: 0, reste: 0, prospect_ids: [] };
    expect(messageResultat({ ...r, trouves: 0 })).toContain("ne recense aucun");
    expect(messageResultat({ ...r, trouves: 4 })).toContain("déjà connus");
  });
});
