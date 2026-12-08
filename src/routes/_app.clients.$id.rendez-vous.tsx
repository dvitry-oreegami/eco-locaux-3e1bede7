import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { aujourdhui, dateParis, heureParis, parisVersIso } from "@/lib/dates";
import { bloque, dateFr, peutAgir, useFiche } from "@/lib/fiche";

export const Route = createFileRoute("/_app/clients/$id/rendez-vous")({
  component: Page,
});

const CANAUX = ["Appel du commercial", "Repassez sur place"];
const selectCls = "h-10 w-full rounded-md border border-input bg-white px-3 text-sm";
// Quarts d'heure de 5 h à 22 h.
const HEURES = Array.from({ length: (22 - 5) * 4 + 1 }, (_, i) => {
  const m = 5 * 60 + i * 15;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
});

type Rdv = { id: number; date_heure: string | null; canal: string | null; statut: string | null };

function lienAgenda(titre: string, iso: string): string {
  const fmt = (d: Date) =>
    d
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d+Z$/, "Z");
  const debut = new Date(iso);
  const fin = new Date(debut.getTime() + 30 * 60000);
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(titre)}&dates=${fmt(debut)}/${fmt(fin)}`;
}

function Page() {
  const { id } = Route.useParams();
  const pid = Number(id);
  const { profil } = useAuth();
  const qc = useQueryClient();
  const f = useFiche(pid).data;
  const agir = peutAgir(profil?.role) && !bloque(f);
  const [date, setDate] = useState("");
  const [heure, setHeure] = useState("09:00");
  const [canal, setCanal] = useState(CANAUX[0] ?? "");
  const [agenda, setAgenda] = useState(true);
  const [deplacer, setDeplacer] = useState<{ id: number; date: string; heure: string } | null>(
    null,
  );
  const [erreur, setErreur] = useState("");

  const liste = useQuery({
    queryKey: ["fiche-rdv", pid],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("rendez_vous")
        .select("id,date_heure,canal,statut")
        .eq("prospect_id", pid)
        .order("date_heure", { ascending: false });
      if (error) throw new Error(error.message);
      return (data ?? []) as Rdv[];
    },
  });
  const rafraichir = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["fiche-rdv", pid] }),
      qc.invalidateQueries({ queryKey: ["clients"] }),
    ]);

  async function maj(rid: number, valeurs: Record<string, string>) {
    setErreur("");
    const { error } = await supabase.from("rendez_vous").update(valeurs).eq("id", rid);
    if (error) return setErreur(error.message);
    setDeplacer(null);
    await rafraichir();
  }

  async function planifier(e: FormEvent) {
    e.preventDefault();
    setErreur("");
    if (!date) return setErreur("Choisissez une date.");
    const iso = parisVersIso(date, heure);
    if (new Date(iso).getTime() < Date.now())
      return setErreur("Le rendez-vous ne peut pas être dans le passé.");
    const intitule = `${canal} · ${f?.enseigne ?? ""}`.trim();
    const { error } = await supabase.from("rendez_vous").insert({
      prospect_id: pid,
      commercial_id: profil?.id ?? null,
      date_heure: iso,
      canal,
      origine_canal: "Prospection",
      statut: "Confirmé",
      intitule,
    });
    if (error) return setErreur(error.message);
    if (agenda) window.open(lienAgenda(`Eco-Locaux · ${intitule}`, iso), "_blank", "noopener");
    setDate("");
    await rafraichir();
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
      <section className="rounded-lg border bg-white p-5">
        <h3 className="mb-3 text-lg font-semibold">Rendez-vous de ce client</h3>
        <table className="w-full text-sm">
          <thead className="text-left text-muted-foreground">
            <tr>
              <th className="py-1">Date</th>
              <th>Canal</th>
              <th>Statut</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {(liste.data ?? []).map((r) => (
              <tr key={r.id} className="border-t align-top">
                <td className="py-2">
                  {dateFr(r.date_heure)} à{" "}
                  {r.date_heure ? heureParis(r.date_heure).replace(":", " h ") : ""}
                </td>
                <td>{r.canal}</td>
                <td>{r.statut}</td>
                <td>
                  {agir && (r.statut === "Confirmé" || r.statut === "Déplacé") ? (
                    deplacer?.id === r.id ? (
                      <span className="flex flex-wrap items-center gap-2">
                        <Input
                          type="date"
                          className="h-8 w-36"
                          min={aujourdhui()}
                          value={deplacer.date}
                          onChange={(e) => setDeplacer({ ...deplacer, date: e.target.value })}
                        />
                        <select
                          className="h-8 rounded-md border border-input bg-white px-2 text-sm"
                          value={deplacer.heure}
                          onChange={(e) => setDeplacer({ ...deplacer, heure: e.target.value })}
                        >
                          {HEURES.map((h) => (
                            <option key={h} value={h}>
                              {h.replace(":", " h ")}
                            </option>
                          ))}
                        </select>
                        <Button
                          size="sm"
                          disabled={!deplacer.date}
                          onClick={() =>
                            void maj(r.id, {
                              statut: "Déplacé",
                              date_heure: parisVersIso(deplacer.date, deplacer.heure),
                            })
                          }
                        >
                          Déplacer
                        </Button>
                      </span>
                    ) : (
                      <span className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setDeplacer({
                              id: r.id,
                              date: r.date_heure ? dateParis(r.date_heure) : "",
                              heure: r.date_heure ? heureParis(r.date_heure) : "09:00",
                            })
                          }
                        >
                          Déplacer
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void maj(r.id, { statut: "Annulé" })}
                        >
                          Annuler
                        </Button>
                      </span>
                    )
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            ))}
            {(liste.data ?? []).length === 0 && !liste.isLoading && (
              <tr>
                <td colSpan={4} className="py-4 text-center text-muted-foreground">
                  Aucun rendez-vous pour ce client.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-muted-foreground">
          Statuts : Confirmé, Fait, Annulé, Déplacé. Le mail E1 (confirmation) proposé après un
          rendez-vous Confirmé ou Déplacé arrive avec l'onglet Mail (lot 3b).
        </p>
      </section>

      <section className="rounded-lg border bg-white p-5">
        <h3 className="mb-3 text-lg font-semibold">Planifier un rendez-vous</h3>
        {agir ? (
          <form onSubmit={(e) => void planifier(e)} className="space-y-3">
            <div>
              <Label htmlFor="d">Date</Label>
              <Input
                id="d"
                type="date"
                min={aujourdhui()}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="h">Heure</Label>
              <select
                id="h"
                className={selectCls}
                value={heure}
                onChange={(e) => setHeure(e.target.value)}
              >
                {HEURES.map((h) => (
                  <option key={h} value={h}>
                    {h.replace(":", " h ")}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="c">Canal</Label>
              <select
                id="c"
                className={selectCls}
                value={canal}
                onChange={(e) => setCanal(e.target.value)}
              >
                {CANAUX.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={agenda}
                onChange={(e) => setAgenda(e.target.checked)}
              />
              Ajouter à mon agenda Google
            </label>
            <Button type="submit">Planifier</Button>
            <p className="text-xs text-muted-foreground">
              Ouvre le formulaire Google Agenda prérempli (fenêtre à autoriser).
            </p>
          </form>
        ) : (
          <p className="text-sm text-muted-foreground">
            {bloque(f)
              ? "Fiche bloquée : aucune action de contact."
              : "Lecture seule pour votre rôle."}
          </p>
        )}
        {erreur && <p className="mt-2 text-sm text-destructive">{erreur}</p>}
      </section>
    </div>
  );
}
