import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/_app/zones/comptes")({
  component: Page,
});

type Attente = {
  user_id: string;
  prenom: string | null;
  nom: string | null;
  email: string | null;
  email_confirme: boolean;
};
type Membre = {
  id: number;
  nom: string | null;
  role: string | null;
  statut: string | null;
  a_acces: boolean;
};

function Page() {
  const qc = useQueryClient();
  const { profil } = useAuth();
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [suppr, setSuppr] = useState<string | null>(null);
  const [retrait, setRetrait] = useState<number | null>(null);

  const d = useQuery({
    queryKey: ["direction-comptes"],
    queryFn: async () => {
      const [a, m] = await Promise.all([
        supabase.rpc("comptes_en_attente"),
        supabase.from("commerciaux").select("id,nom,role,statut,user_id").order("nom"),
      ]);
      if (a.error) throw new Error(a.error.message);
      if (m.error) throw new Error(m.error.message);
      return {
        attente: (a.data ?? []) as unknown as Attente[],
        membres: (
          (m.data ?? []) as {
            id: number;
            nom: string | null;
            role: string | null;
            statut: string | null;
            user_id: string | null;
          }[]
        )
          .filter((x) => x.user_id)
          .map(
            (x) =>
              ({ id: x.id, nom: x.nom, role: x.role, statut: x.statut, a_acces: true }) as Membre,
          ),
      };
    },
  });

  async function rafraichir() {
    await qc.invalidateQueries({ queryKey: ["direction-comptes"] });
  }

  async function valider(a: Attente) {
    setErr("");
    setMsg("");
    const { error } = await supabase.rpc("valider_commercial", { p_user: a.user_id });
    if (error) return setErr(error.message);
    setMsg(`Compte de ${a.prenom ?? ""} ${a.nom ?? ""} validé.`);
    await rafraichir();
  }

  async function supprimer(a: Attente) {
    setErr("");
    setMsg("");
    const { error } = await supabase.from("profils_commerciaux").delete().eq("user_id", a.user_id);
    if (error) return setErr(error.message);
    setSuppr(null);
    setMsg("Demande supprimée.");
    await rafraichir();
  }

  async function retirerAcces(m: Membre) {
    setErr("");
    setMsg("");
    const { error } = await supabase.from("commerciaux").update({ user_id: null }).eq("id", m.id);
    if (error) return setErr(error.message);
    setRetrait(null);
    setMsg(`Accès retiré à ${m.nom}.`);
    await rafraichir();
  }

  if (d.isLoading) return <p className="text-sm text-muted-foreground">Chargement…</p>;
  if (d.error || !d.data)
    return <p className="text-sm text-destructive">Impossible de charger les comptes.</p>;

  return (
    <div className="space-y-5">
      {err && <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{err}</p>}
      {msg && <p className="rounded-md bg-vert/10 p-3 text-sm text-vert">{msg}</p>}
      <section className="overflow-x-auto rounded-lg border bg-white">
        <h3 className="p-4 pb-2 text-lg font-semibold">Demandes d'inscription en attente</h3>
        {d.data.attente.length === 0 ? (
          <p className="p-4 pt-0 text-sm text-muted-foreground">Aucune demande en attente.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-left">
              <tr>
                <th className="p-3">Nom</th>
                <th className="p-3">E-mail</th>
                <th className="p-3">E-mail confirmé</th>
                <th className="p-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {d.data.attente.map((a) => (
                <tr key={a.user_id} className="border-t">
                  <td className="p-3 font-medium">{[a.prenom, a.nom].filter(Boolean).join(" ")}</td>
                  <td className="p-3">{a.email}</td>
                  <td className="p-3">{a.email_confirme ? "Oui" : "Non"}</td>
                  <td className="p-3">
                    <div className="flex flex-wrap gap-2">
                      {a.email_confirme && (
                        <Button size="sm" onClick={() => void valider(a)}>
                          Valider
                        </Button>
                      )}
                      {suppr === a.user_id ? (
                        <Button size="sm" variant="destructive" onClick={() => void supprimer(a)}>
                          Confirmer la suppression
                        </Button>
                      ) : (
                        <Button size="sm" variant="outline" onClick={() => setSuppr(a.user_id)}>
                          Supprimer la demande
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <section className="overflow-x-auto rounded-lg border bg-white">
        <h3 className="p-4 pb-2 text-lg font-semibold">Comptes avec accès</h3>
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left">
            <tr>
              <th className="p-3">Nom</th>
              <th className="p-3">Rôle</th>
              <th className="p-3">Accès</th>
            </tr>
          </thead>
          <tbody>
            {d.data.membres.map((m) => (
              <tr key={m.id} className="border-t">
                <td className="p-3 font-medium">{m.nom}</td>
                <td className="p-3">{m.role}</td>
                <td className="p-3">
                  {m.role === "Commercial" && m.id !== profil?.id ? (
                    retrait === m.id ? (
                      <Button size="sm" variant="destructive" onClick={() => void retirerAcces(m)}>
                        Confirmer le retrait
                      </Button>
                    ) : (
                      <Button size="sm" variant="outline" onClick={() => setRetrait(m.id)}>
                        Retirer l'accès
                      </Button>
                    )
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <p className="text-xs text-muted-foreground">
        Aucun accès avant validation et confirmation de l'e-mail. Retirer l'accès coupe la connexion
        de la personne ; son statut « Absent » seul ne la coupe pas. Un compte supprimé en attente
        subsiste côté connexion, sans droit. Seuls les comptes Commercial se gèrent ici ; les rôles
        Manager et Maintenance ne se modifient pas depuis cet écran.
      </p>
    </div>
  );
}
