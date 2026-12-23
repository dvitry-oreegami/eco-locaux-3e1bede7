/** Découpe la tournée en parties de 4 arrêts avec adresse, en gardant leur numéro. */
export function partiesItineraire(arrets: { ordre: number; adresse: string | null | undefined }[]) {
  const avec: { ordre: number; adresse: string }[] = [];
  const sansAdresse: number[] = [];
  for (const a of arrets) {
    const adresse = a.adresse?.trim();
    if (adresse) avec.push({ ordre: a.ordre, adresse });
    else sansAdresse.push(a.ordre);
  }
  const parties: { numeros: number[]; adresses: string[] }[] = [];
  for (let i = 0; i < avec.length; i += 4) {
    const bloc = avec.slice(i, i + 4);
    parties.push({ numeros: bloc.map((a) => a.ordre), adresses: bloc.map((a) => a.adresse) });
  }
  return { parties, sansAdresse };
}
