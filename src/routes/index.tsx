import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Eco Locaux — Producteurs et commerces locaux" },
      { name: "description", content: "Trouvez les producteurs et commerces locaux et durables près de chez vous." },
    ],
  }),
  component: Index,
});

const producers = [
  { name: "Ferme des Tilleuls", type: "Légumes", city: "Lyon", desc: "Légumes bio de saison, cueillis le matin." },
  { name: "Fromagerie Belle Prairie", type: "Fromages", city: "Annecy", desc: "Tommes et reblochons au lait cru." },
  { name: "Le Fournil du Coin", type: "Boulangerie", city: "Grenoble", desc: "Pains au levain, farines locales." },
  { name: "Miellerie des Coteaux", type: "Miel", city: "Valence", desc: "Miels de lavande et d'acacia." },
  { name: "Verger Saint-Jean", type: "Fruits", city: "Lyon", desc: "Pommes, poires et jus pressés." },
  { name: "Atelier Zéro Déchet", type: "Épicerie", city: "Grenoble", desc: "Vrac, savons et produits d'entretien." },
];

function Index() {
  const [q, setQ] = useState("");
  const list = producers.filter((p) =>
    (p.name + p.type + p.city).toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <span className="font-display text-2xl">Eco Locaux</span>
        <a href="#annuaire" className="rounded-full bg-primary px-5 py-2 text-sm text-primary-foreground">Explorer</a>
      </header>
      <section className="mx-auto max-w-6xl px-6 py-20">
        <p className="text-sm uppercase tracking-widest text-primary">Consommer près de chez soi</p>
        <h1 className="mt-4 max-w-3xl font-display text-5xl leading-tight sm:text-6xl">Le meilleur de votre région, à deux pas de chez vous.</h1>
        <p className="mt-6 max-w-xl text-lg text-muted-foreground">Découvrez les producteurs, artisans et commerces engagés de votre territoire.</p>
      </section>
      <section id="annuaire" className="mx-auto max-w-6xl px-6 pb-24">
        <input
          aria-label="Rechercher"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Rechercher un produit, une ville…"
          className="w-full rounded-full border border-input bg-card px-6 py-4 outline-hidden focus:ring-2 focus:ring-ring"
        />
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((p) => (
            <article key={p.name} className="rounded-2xl border bg-card p-6">
              <span className="rounded-full bg-secondary px-3 py-1 text-xs text-secondary-foreground">{p.type}</span>
              <h2 className="mt-4 font-display text-2xl">{p.name}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{p.city}</p>
              <p className="mt-3">{p.desc}</p>
            </article>
          ))}
          {list.length === 0 && <p className="text-muted-foreground">Aucun résultat.</p>}
        </div>
      </section>
      <footer className="border-t py-8 text-center text-sm text-muted-foreground">© Eco Locaux</footer>
    </main>
  );
}
