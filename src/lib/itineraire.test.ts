import { describe, expect, it } from "vitest";
import { partiesItineraire } from "./itineraire";

const arret = (ordre: number, adresse: string | null) => ({ ordre, adresse });

describe("partiesItineraire", () => {
  it("ne propose aucun lien quand aucun arrêt n'a d'adresse", () => {
    expect(partiesItineraire([arret(1, null), arret(2, "  ")])).toEqual({
      parties: [],
      sansAdresse: [1, 2],
    });
  });

  it("garde le vrai numéro des arrêts et découpe par 4", () => {
    const r = partiesItineraire([
      arret(1, "a"),
      arret(2, null),
      arret(3, "c"),
      arret(4, "d"),
      arret(5, "e"),
      arret(6, "f"),
    ]);
    expect(r.parties).toEqual([
      { numeros: [1, 3, 4, 5], adresses: ["a", "c", "d", "e"] },
      { numeros: [6], adresses: ["f"] },
    ]);
    expect(r.sansAdresse).toEqual([2]);
  });
});
