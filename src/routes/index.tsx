import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Eco Locaux — Trouvez vos prochains prospects" },
      { name: "description", content: "Outil de prospection pour commerciaux : trouvez les entreprises à contacter près de chez vous." },
    ],
  }),
  component: Index,
});

type Prospect = { company: string; sector: string; city: string; size: string; contact: string; role: string };

const prospects: Prospect[] = [
  { company: "Ferme des Tilleuls", sector: "Agriculture", city: "Lyon", size: "10-50", contact: "Claire Martin", role: "Gérante" },
  { company: "Boulangeries Dupré", sector: "Alimentation", city: "Grenoble", size: "50-200", contact: "Paul Dupré", role: "Directeur" },
  { company: "Atelier Zéro Déchet", sector: "Commerce", city: "Grenoble", size: "1-10", contact: "Inès Roux", role: "Fondatrice" },
  { company: "Hôtel Les Cimes", sector: "Hôtellerie", city: "Annecy", size: "10-50", contact: "Marc Blanc", role: "Directeur général" },
  { company: "Transports Rhône Vert", sector: "Logistique", city: "Lyon", size: "50-200", contact: "Sophie Lenoir", role: "Responsable achats" },
  { company: "Clinique Belledonne", sector: "Santé", city: "Grenoble", size: "200+", contact: "Julien Faure", role: "Directeur administratif" },
  { company: "Brasserie du Vieux Port", sector: "Restauration", city: "Valence", size: "10-50", contact: "Amélie Petit", role: "Gérante" },
  { company: "Menuiserie Arnaud", sector: "Artisanat", city: "Annecy", size: "1-10", contact: "Luc Arnaud", role: "Artisan" },
];

const uniq = (k: keyof Prospect) => [...new Set(prospects.map((p) => p[k]))].sort();

function Index() {
  const [q, setQ] = useState("");
  const [sector, setSector] = useState("");
  const [city, setCity] = useState("");
  const list = prospects.filter(
    (p) =>
      (!sector || p.sector === sector) &&
      (!city || p.city === city) &&
      (p.company + p.contact + p.role).toLowerCase().includes(q.toLowerCase()),
  );
  const select = "rounded-full border border-input bg-card px-4 py-3";
  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <span className="font-display text-2xl">Eco Locaux</span>
        <span className="text-sm text-muted-foreground">Prospection locale</span>
      </header>
      <section className="mx-auto max-w-6xl px-6 py-14">
        <p className="text-sm uppercase tracking-widest text-primary">Pour les commerciaux</p>
        <h1 className="mt-4 max-w-3xl font-display text-5xl leading-tight sm:text-6xl">Trouvez vos prochains clients, près de chez vous.</h1>
        <p className="mt-6 max-w-xl text-lg text-muted-foreground">Filtrez les entreprises par secteur et par ville, et identifiez la bonne personne à contacter.</p>
      </section>
      <section className="mx-auto max-w-6xl px-6 pb-24">
        <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto]">
          <input aria-label="Rechercher" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Entreprise, contact, fonction…" className="rounded-full border border-input bg-card px-6 py-3 outline-hidden focus:ring-2 focus:ring-ring" />
          <select aria-label="Secteur" value={sector} onChange={(e) => setSector(e.target.value)} className={select}>
            <option value="">Tous les secteurs</option>
            {uniq("sector").map((s) => <option key={s}>{s}</option>)}
          </select>
          <select aria-label="Ville" value={city} onChange={(e) => setCity(e.target.value)} className={select}>
            <option value="">Toutes les villes</option>
            {uniq("city").map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
        <p className="mt-6 text-sm text-muted-foreground">{list.length} prospect(s)</p>
        <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((p) => (
            <article key={p.company} className="rounded-2xl border bg-card p-6">
              <div className="flex gap-2">
                <span className="rounded-full bg-secondary px-3 py-1 text-xs text-secondary-foreground">{p.sector}</span>
                <span className="rounded-full border px-3 py-1 text-xs text-muted-foreground">{p.size} salariés</span>
              </div>
              <h2 className="mt-4 font-display text-2xl">{p.company}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{p.city}</p>
              <p className="mt-4 font-medium">{p.contact}</p>
              <p className="text-sm text-muted-foreground">{p.role}</p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
