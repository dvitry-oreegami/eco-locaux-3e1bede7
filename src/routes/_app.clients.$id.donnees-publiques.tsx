import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { bloque, dateFr, peutAgir, useFiche } from "@/lib/fiche";

export const Route = createFileRoute("/_app/clients/$id/donnees-publiques")({
  component: Page,
});

// Colonnes que l'on peut mettre à jour depuis une proposition.
const MODIFIABLES = ["adresse", "decideur", "stabilite", "territoire"] as const;

function Page() {
  const { id } = Route.useParams();
  const pid = Number(id);
  const { profil } = useAuth();
  const qc = useQueryClient();
  const q = useFiche(pid);
  const f = q.data;
  const agir = peutAgir(profil?.role) && !bloque(f);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function rafraichir() {
    setMsg("");
    setBusy(true);
    const { error } = await supabase.functions.invoke("donnees-publiques", {
      body: { prospect_id: pid },
    });
    setBusy(false);
    if (error) return setMsg(error.message);
    setMsg("Données publiques mises à jour.");
    await qc.invalidateQueries({ queryKey: ["fiche", pid] });
  }

  async function accepter(champ: string, valeur: string) {
    setMsg("");
    if (!(MODIFIABLES as readonly string[]).includes(champ)) return;
    const { error } = await supabase
      .from("prospects")
      .update({ [champ]: valeur })
      .eq("id", pid);
    if (error) return setMsg(error.message);
    setMsg(`« ${champ} » mis à jour.`);
    await qc.invalidateQueries({ queryKey: ["fiche", pid] });
  }

  if (!f) return <p className="text-sm text-muted-foreground">Chargement…</p>;
  const dp = f.donnees_publiques ?? {};
  const propositions = Object.entries(dp.propositions ?? {});
  const actuel = f as unknown as Record<string, unknown>;
  const aTraiter = propositions.filter(([champ, p]) => {
    const courant = actuel[champ];
    return String(courant ?? "") !== String(p.propose ?? "");
  });

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="space-y-2 rounded-lg border bg-white p-5 text-sm">
        <h3 className="text-lg font-semibold">Registres publics</h3>
        <dl className="grid grid-cols-[9rem_1fr] gap-y-1">
          <dt className="text-muted-foreground">Rapprochement Sirene</dt>
          <dd>{f.rapprochement_sirene ?? "Non effectué"}</dd>
          <dt className="text-muted-foreground">SIRET</dt>
          <dd>{f.siret ?? "—"}</dd>
          <dt className="text-muted-foreground">Code NAF</dt>
          <dd>{f.code_naf ?? "—"}</dd>
          <dt className="text-muted-foreground">Collecte Sirene</dt>
          <dd>{f.date_collecte ? dateFr(f.date_collecte) : "—"}</dd>
          <dt className="text-muted-foreground">Contrôle Bodacc</dt>
          <dd>{f.controle_bodacc ?? "Non effectué"}</dd>
          <dt className="text-muted-foreground">Dernière mise à jour</dt>
          <dd>{f.donnees_publiques_le ? dateFr(f.donnees_publiques_le) : "Jamais"}</dd>
        </dl>
        {(dp.alertes ?? []).length > 0 && (
          <ul className="mt-2 list-disc pl-5 text-destructive">
            {(dp.alertes ?? []).map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        )}
        {agir && (
          <Button className="mt-3" disabled={busy} onClick={() => void rafraichir()}>
            {busy ? "Interrogation…" : "Interroger les registres publics"}
          </Button>
        )}
        {msg && <p className="mt-2">{msg}</p>}
      </section>
      <section className="space-y-2 rounded-lg border bg-white p-5 text-sm">
        <h3 className="text-lg font-semibold">Propositions de mise à jour</h3>
        {aTraiter.length === 0 ? (
          <p className="text-muted-foreground">
            Rien à proposer : la fiche est déjà alignée avec les registres.
          </p>
        ) : (
          <ul className="space-y-3">
            {aTraiter.map(([champ, p]) => (
              <li key={champ} className="rounded-md border p-3">
                <div className="font-medium">{champ}</div>
                <div>
                  Actuel : {String(actuel[champ] ?? p.actuel ?? "—")} → proposé :{" "}
                  {String(p.propose ?? "—")}
                </div>
                {agir && (MODIFIABLES as readonly string[]).includes(champ) ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-2"
                    onClick={() => void accepter(champ, String(p.propose))}
                  >
                    Accepter
                  </Button>
                ) : (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Information seulement : non modifiable ici.
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
