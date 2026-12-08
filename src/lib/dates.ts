const FUSEAU = "Europe/Paris";

/** Date du jour à Paris, au format AAAA-MM-JJ. */
export function aujourdhui(): string {
  return dateParis(new Date());
}

/** Date (AAAA-MM-JJ) d'un instant, vue depuis Paris. */
export function dateParis(d: Date | string): string {
  const parts = new Intl.DateTimeFormat("fr-CA", {
    timeZone: FUSEAU,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(typeof d === "string" ? new Date(d) : d);
  return parts; // fr-CA donne AAAA-MM-JJ
}

export function debutMois(jour: string): string {
  return `${jour.slice(0, 7)}-01`;
}

/** Jour précédent un jour donné : sert de borne large, le tri fin se fait ensuite avec dateParis. */
export function veille(jour: string): string {
  const d = new Date(`${jour}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/** Jours ouvrés (lundi à vendredi) restants dans le mois, aujourd'hui compris. Les jours fériés ne sont pas retirés. */
export function joursOuvresRestants(jour: string): number {
  const d = new Date(`${jour}T12:00:00Z`);
  const mois = d.getUTCMonth();
  let n = 0;
  while (d.getUTCMonth() === mois) {
    const j = d.getUTCDay();
    if (j !== 0 && j !== 6) n += 1;
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return n;
}

export function moisEnLettres(jour: string): string {
  return new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" }).format(
    new Date(`${jour}T12:00:00Z`),
  );
}

export function jourCourt(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    timeZone: FUSEAU,
  }).format(new Date(iso));
}

/** Instant (ISO, UTC) correspondant à une date AAAA-MM-JJ et une heure HH:MM lues à Paris. */
export function parisVersIso(jour: string, heure: string): string {
  const [h, m] = heure.split(":").map(Number) as [number, number];
  const [a, mo, j] = jour.split("-").map(Number) as [number, number, number];
  const devine = Date.UTC(a, mo - 1, j, h, m);
  const vu = new Intl.DateTimeFormat("en-GB", {
    timeZone: FUSEAU,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(devine));
  const g = (t: string) => Number(vu.find((x) => x.type === t)?.value);
  const lu = Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"));
  return new Date(devine - (lu - devine)).toISOString();
}

/** Heure HH:MM d'un instant, vue depuis Paris. */
export function heureParis(d: Date | string): string {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: FUSEAU,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(typeof d === "string" ? new Date(d) : d);
}
