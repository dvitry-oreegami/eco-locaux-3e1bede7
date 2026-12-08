import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { bloque, dateFr, eur, peutAgir, useFiche } from "@/lib/fiche";

export const Route = createFileRoute("/_app/clients/$id/facture")({
  component: Page,
});

const TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
const MAX = 10 * 1024 * 1024;
const BUCKET = "factures-clients";

type Fichier = { chemin: string; nom: string; type: string; taille: number };
type Facture = {
  id: number;
  facture: string | null;
  fichier: Fichier[] | null;
  recue_le: string | null;
  statut: string | null;
  type: string | null;
  lecture_statut: string | null;
  montant_ht: number | null;
  kwh: number | null;
  periode_debut: string | null;
  periode_fin: string | null;
};

async function reduire(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) return file;
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 2200 / Math.max(bmp.width, bmp.height));
  if (k === 1) return file;
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext("2d")?.drawImage(bmp, 0, 0, c.width, c.height);
  const type = file.type === "image/png" ? "image/png" : "image/jpeg";
  return await new Promise<Blob>((ok, ko) =>
    c.toBlob((b) => (b ? ok(b) : ko(new Error("Image illisible"))), type, 0.9),
  );
}

function Page() {
  const { id } = Route.useParams();
  const pid = Number(id);
  const { profil } = useAuth();
  const qc = useQueryClient();
  const f = useFiche(pid).data;
  const agir = peutAgir(profil?.role) && !bloque(f);
  const [accord, setAccord] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [suppr, setSuppr] = useState<number | null>(null);
  const [saisie, setSaisie] = useState<number | null>(null);
  const [form, setForm] = useState({ montant: "", kwh: "", debut: "", fin: "" });

  const liste = useQuery({
    queryKey: ["fiche-factures", pid],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("factures")
        .select(
          "id,facture,fichier,recue_le,statut,type,lecture_statut,montant_ht,kwh,periode_debut,periode_fin",
        )
        .eq("prospect_id", pid)
        .order("id", { ascending: false });
      if (error) throw new Error(error.message);
      return (data ?? []) as unknown as Facture[];
    },
  });

  async function deposer(file: File | undefined) {
    if (!file) return;
    setMsg("");
    if (!accord) return setMsg("Cochez d'abord l'accord du commerçant.");
    if (!TYPES.includes(file.type)) return setMsg("Format accepté : JPEG, PNG, WebP ou PDF.");
    if (file.size > MAX) return setMsg("Fichier trop lourd (10 Mo maximum).");
    setBusy(true);
    try {
      const blob = await reduire(file);
      const ext =
        file.type === "application/pdf"
          ? "pdf"
          : file.type === "image/png"
            ? "png"
            : file.type === "image/webp" && blob === file
              ? "webp"
              : "jpg";
      const chemin = `${pid}/${crypto.randomUUID()}.${ext}`;
      const up = await supabase.storage
        .from(BUCKET)
        .upload(chemin, blob, { contentType: blob.type || file.type });
      if (up.error) throw new Error(up.error.message);
      const ins = await supabase.from("factures").insert({
        prospect_id: pid,
        facture: file.name.slice(0, 120),
        fichier: [{ chemin, nom: file.name, type: blob.type || file.type, taille: blob.size }],
        recue_le: new Date().toISOString().slice(0, 10),
        statut: "Reçue",
        type: "Référence (12 mois avant)",
        saisie_par_id: profil?.id ?? null,
        lecture_statut: "En attente",
      });
      if (ins.error) {
        await supabase.storage.from(BUCKET).remove([chemin]);
        throw new Error(ins.error.message);
      }
      setMsg("Facture enregistrée.");
      setAccord(false);
      await qc.invalidateQueries({ queryKey: ["fiche-factures", pid] });
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Dépôt impossible.");
    } finally {
      setBusy(false);
    }
  }

  async function voir(x: Facture) {
    const chemin = x.fichier?.[0]?.chemin;
    if (!chemin) return;
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(chemin, 120);
    if (error || !data) return setMsg(error?.message ?? "Lien impossible.");
    window.open(data.signedUrl, "_blank", "noopener");
  }

  async function supprimer(x: Facture) {
    setMsg("");
    const chemins = (x.fichier ?? []).map((y) => y.chemin);
    if (chemins.length) {
      const r = await supabase.storage.from(BUCKET).remove(chemins);
      if (r.error) return setMsg(r.error.message);
    }
    const { error } = await supabase.from("factures").delete().eq("id", x.id);
    if (error) return setMsg(error.message);
    setSuppr(null);
    await qc.invalidateQueries({ queryKey: ["fiche-factures", pid] });
  }

  async function valider(x: Facture) {
    setMsg("");
    const m = Number(form.montant.replace(",", "."));
    const k = Number(form.kwh.replace(",", "."));
    if (!(m > 0)) return setMsg("Montant HT : nombre supérieur à 0.");
    if (form.kwh && !(k > 0)) return setMsg("kWh : nombre supérieur à 0.");
    if (form.debut && form.fin && form.fin < form.debut)
      return setMsg("La fin de période précède le début.");
    const { error } = await supabase
      .from("factures")
      .update({
        montant_ht: m,
        kwh: form.kwh ? k : null,
        periode_debut: form.debut || null,
        periode_fin: form.fin || null,
        statut: "Saisie",
        lecture_statut: "Validée",
      })
      .eq("id", x.id);
    if (error) return setMsg(error.message);
    setSaisie(null);
    await qc.invalidateQueries({ queryKey: ["fiche-factures", pid] });
  }

  if (bloque(f))
    return (
      <section className="rounded-lg border bg-white p-5 text-sm">
        Aucune facture ne peut être déposée pour ce commerce ({bloque(f)}).
      </section>
    );

  return (
    <div className="space-y-5">
      {agir && (
        <section className="space-y-3 rounded-lg border bg-white p-5">
          <h3 className="text-lg font-semibold">Déposer une facture</h3>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={accord}
              onChange={(e) => setAccord(e.target.checked)}
            />
            Le commerçant m'a donné son accord pour que je conserve cette facture.
          </label>
          <Input
            type="file"
            accept={TYPES.join(",")}
            disabled={busy || !accord}
            onChange={(e) => {
              void deposer(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <p className="text-xs text-muted-foreground">
            JPEG, PNG, WebP ou PDF, 10 Mo maximum. Les photos sont réduites à 2 200 px. La lecture
            automatique est en pause : les chiffres se saisissent à la main.
          </p>
        </section>
      )}
      {msg && <p className="text-sm">{msg}</p>}
      <section className="rounded-lg border bg-white p-5">
        <h3 className="mb-3 text-lg font-semibold">Factures déposées</h3>
        {liste.isLoading ? (
          <p className="text-sm text-muted-foreground">Chargement…</p>
        ) : (liste.data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune facture pour ce commerce.</p>
        ) : (
          <ul className="space-y-3">
            {(liste.data ?? []).map((x) => (
              <li key={x.id} className="rounded-md border p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-medium">{x.facture ?? `Facture ${x.id}`}</div>
                    <div className="text-xs text-muted-foreground">
                      Reçue le {dateFr(x.recue_le)} · {x.type ?? "—"} · {x.statut ?? "—"} · lecture
                      : {x.lecture_statut ?? "—"}
                    </div>
                    {x.montant_ht != null && (
                      <div className="mt-1">
                        {eur(x.montant_ht)} HT{x.kwh ? ` · ${x.kwh} kWh` : ""}
                        {x.periode_debut
                          ? ` · du ${dateFr(x.periode_debut)} au ${dateFr(x.periode_fin)}`
                          : ""}
                      </div>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => void voir(x)}>
                      Voir
                    </Button>
                    {agir && x.lecture_statut !== "Validée" && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setSaisie(saisie === x.id ? null : x.id)}
                      >
                        Saisir les chiffres
                      </Button>
                    )}
                    {agir &&
                      (suppr === x.id ? (
                        <Button variant="destructive" size="sm" onClick={() => void supprimer(x)}>
                          Confirmer la suppression
                        </Button>
                      ) : (
                        <Button variant="outline" size="sm" onClick={() => setSuppr(x.id)}>
                          Supprimer
                        </Button>
                      ))}
                  </div>
                </div>
                {saisie === x.id && (
                  <div className="mt-3 grid gap-2 sm:grid-cols-4">
                    <Input
                      placeholder="Montant HT (€)"
                      inputMode="decimal"
                      value={form.montant}
                      onChange={(e) => setForm({ ...form, montant: e.target.value })}
                    />
                    <Input
                      placeholder="kWh (facultatif)"
                      inputMode="decimal"
                      value={form.kwh}
                      onChange={(e) => setForm({ ...form, kwh: e.target.value })}
                    />
                    <Input
                      type="date"
                      value={form.debut}
                      onChange={(e) => setForm({ ...form, debut: e.target.value })}
                    />
                    <Input
                      type="date"
                      value={form.fin}
                      onChange={(e) => setForm({ ...form, fin: e.target.value })}
                    />
                    <div className="sm:col-span-4">
                      <Button size="sm" onClick={() => void valider(x)}>
                        Valider les chiffres lus
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
