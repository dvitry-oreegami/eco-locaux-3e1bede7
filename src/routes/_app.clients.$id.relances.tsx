import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { aujourdhui } from "@/lib/dates";
import { bloque, dateFr, peutAgir, useFiche } from "@/lib/fiche";

export const Route = createFileRoute("/_app/clients/$id/relances")({
  component: Page,
});

const TYPES = ["Après la visite", "Proposition envoyée", "Reprise de contact à 12 mois", "Absent"];
const selectCls = "h-10 w-full rounded-md border border-input bg-white px-3 text-sm";

type Relance = {
  id: number;
  type: string | null;
  date_prevue: string | null;
  reportee_au: string | null;
  statut: string | null;
};

function Page() {
  const { id } = Route.useParams();
  const pid = Number(id);
  const { profil } = useAuth();
  const qc = useQueryClient();
  const f = useFiche(pid).data;
  const agir = peutAgir(profil?.role) && !bloque(f);
  const [type, setType] = useState(TYPES[0] ?? "");
  const [date, setDate] = useState("");
  const [reporter, setReporter] = useState<{ id: number; date: string } | null>(null);
  const [erreur, setErreur] = useState("");

  const liste = useQuery({
    queryKey: ["fiche-relances", pid],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("relances")
        .select("id,type,date_prevue,reportee_au,statut")
        .eq("prospect_id", pid)
        .order("date_prevue", { ascending: false });
      if (error) throw new Error(error.message);
      return (data ?? []) as Relance[];
    },
  });
  const rafraichir = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["fiche-relances", pid] }),
      qc.invalidateQueries({ queryKey: ["clients"] }),
      qc.invalidateQueries({ queryKey: ["journee"] }),
    ]);

  async function maj(rid: number, valeurs: Record<string, string>) {
    setErreur("");
    const { error } = await supabase.from("relances").update(valeurs).eq("id", rid);
    if (error) return setErreur(error.message);
    setReporter(null);
    await rafraichir();
  }

  async function programmer(e: FormEvent) {
    e.preventDefault();
    setErreur("");
    if (!date) return setErreur("Choisissez une date.");
    if (date < aujourdhui()) return setErreur("La date ne peut pas être passée.");
    const { error } = await supabase.from("relances").insert({
      prospect_id: pid,
      type,
      date_prevue: date,
      statut: "À faire",
      responsable_id: profil?.id ?? null,
      relance: `${type} · ${f?.enseigne ?? ""}`.trim(),
    });
    if (error) return setErreur(error.message);
    setDate("");
    await rafraichir();
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
      <section className="rounded-lg border bg-white p-5">
        <h3 className="mb-3 text-lg font-semibold">Relances de ce client</h3>
        {liste.isLoading ? (
          <p className="text-sm text-muted-foreground">Chargement…</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="py-1">Type</th>
                <th>Échéance</th>
                <th>Statut</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {(liste.data ?? []).map((r) => (
                <tr key={r.id} className="border-t align-top">
                  <td className="py-2">{r.type}</td>
                  <td>{dateFr(r.reportee_au ?? r.date_prevue)}</td>
                  <td>{r.statut}</td>
                  <td>
                    {agir && (r.statut === "À faire" || r.statut === "Reportée") ? (
                      reporter?.id === r.id ? (
                        <span className="flex flex-wrap items-center gap-2">
                          <Input
                            type="date"
                            className="h-8 w-40"
                            min={aujourdhui()}
                            value={reporter.date}
                            onChange={(e) => setReporter({ id: r.id, date: e.target.value })}
                          />
                          <Button
                            size="sm"
                            disabled={!reporter.date}
                            onClick={() =>
                              void maj(r.id, { statut: "Reportée", reportee_au: reporter.date })
                            }
                          >
                            Reporter
                          </Button>
                        </span>
                      ) : (
                        <span className="flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void maj(r.id, { statut: "Validée" })}
                          >
                            Valider
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setReporter({ id: r.id, date: "" })}
                          >
                            Reporter
                          </Button>
                        </span>
                      )
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
              {(liste.data ?? []).length === 0 && (
                <tr>
                  <td colSpan={4} className="py-4 text-center text-muted-foreground">
                    Aucune relance pour ce client.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
        <p className="mt-3 text-xs text-muted-foreground">
          Une relance ne s'annule pas aujourd'hui. Aucune action de contact si opposition,
          désinscription ou exclusion.
        </p>
      </section>

      <section className="rounded-lg border bg-white p-5">
        <h3 className="mb-3 text-lg font-semibold">Programmer une relance</h3>
        {agir ? (
          <form onSubmit={(e) => void programmer(e)} className="space-y-3">
            <div>
              <Label htmlFor="type">Type</Label>
              <select
                id="type"
                className={selectCls}
                value={type}
                onChange={(e) => setType(e.target.value)}
              >
                {TYPES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="date">Date</Label>
              <Input
                id="date"
                type="date"
                min={aujourdhui()}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            <Button type="submit">Programmer</Button>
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
