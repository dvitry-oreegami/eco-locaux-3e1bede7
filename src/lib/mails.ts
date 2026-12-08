/** Remplissage des modèles de mail (modeles_mails). Fonctions pures : le texte vient de la base. */

export type Variables = Record<string, string>;

/** Blocs [[nom]]…[[/nom]] : gardés si toutes les variables qu'ils contiennent sont renseignées, sinon retirés. */
export function remplir(texte: string, v: Variables): string {
  const sansBlocs = texte.replace(
    /\[\[(\w+)\]\]([\s\S]*?)\[\[\/\1\]\]/g,
    (_m, _nom: string, dedans: string) => {
      const noms = [...dedans.matchAll(/\{\{(\w+)\}\}/g)].map((x) => x[1] as string);
      if (noms.length === 0 || noms.some((n) => !(v[n] ?? "").trim())) return "";
      return dedans;
    },
  );
  return sansBlocs.replace(/\{\{(\w+)\}\}/g, (m, n: string) => (n in v ? (v[n] as string) : m));
}

/** Variables encore à compléter dans un texte rempli. */
export function restantes(texte: string): string[] {
  return [...new Set([...texte.matchAll(/\{\{(\w+)\}\}/g)].map((x) => x[1] as string))];
}

export function lienGmail(a: string, objet: string, corps: string): string {
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(a)}&su=${encodeURIComponent(objet)}&body=${encodeURIComponent(corps)}`;
}

export function lienMailto(a: string, objet: string, corps: string): string {
  return `mailto:${encodeURIComponent(a)}?subject=${encodeURIComponent(objet)}&body=${encodeURIComponent(corps)}`;
}
