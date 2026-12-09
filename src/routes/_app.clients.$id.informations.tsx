import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { DECIDEURS, peutAgir, STABILITES, TERRITOIRES, useFiche } from "@/lib/fiche";

export const Route = createFileRoute("/_app/clients/$id/informations")({
  component: Page,
});

const selectCls =
  "h-10 w-full rounded-md border border-input bg-white px-3 text-sm disabled:opacity-60";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Valeurs = Record<string, string>;
const CHAMPS = [
  "metier_id",
  "siret",
  "adresse",
  "surface_m2",
  "decideur",
  "stabilite",
  "territoire",
  "horaires",
  "notes",
  "contact",
  "fonction_contact",
  "telephone",
  "email",
  "contact2",
  "fonction_contact2",
  "telephone2",
  "email2",
] as const;

function Page() {
  const { id } = Route.useParams();
  const pid = Number(id);
  const { profil } = useAuth();
  const qc = useQueryClient();
  const f = useFiche(pid).data;
  const agir = peutAgir(profil?.role);
  const [v, setV] = useState<Valeurs>({});
  const [erreur, setErreur] = useState("");
  const [ok, setOk] = useState(false);
  const metiers = useQuery({
    queryKey: ["metiers-liste"],
    queryFn: async () => {
      const { data, error } = await supabase.from("metiers").select("id,metier").order("metier");
      if (error) throw error;
      return data ?? [];
    },
  });

  useEffect(() => {
    if (!f) return;
    const r = f as unknown as Record<string, unknown>;
    const init: Valeurs = {};
    for (const c of CHAMPS) init[c] = r[c] == null ? "" : String(r[c]);
    setV(init);
  }, [f]);

  if (!f) return null;
  const set = (k: string) => (e: { target: { value: string } }) => {
    setOk(false);
    setV((x) => ({ ...x, [k]: e.target.value }));
  };

  async function enregistrer(e: FormEvent) {
    e.preventDefault();
    setErreur("");
    setOk(false);
    const adresse = (v["adresse"] ?? "").trim();
    if (!adresse) return setErreur("L'adresse ne peut pas être vide.");
    const siret = (v["siret"] ?? "").replace(/\s/g, "");
    if (siret && !/^[0-9]{14}$/.test(siret))
      return setErreur("Le SIRET doit comporter 14 chiffres.");
    const surface = (v["surface_m2"] ?? "").trim();
    if (surface && !(Number(surface.replace(",", ".")) > 0))
      return setErreur("La surface doit être supérieure à 0.");
    for (const k of ["email", "email2"])
      if ((v[k] ?? "").trim() && !EMAIL.test((v[k] ?? "").trim()))
        return setErreur("Une adresse e-mail n'est pas valide.");
    const vide = (k: string) => ((v[k] ?? "").trim() === "" ? null : (v[k] ?? "").trim());
    const { error } = await supabase
      .from("prospects")
      .update({
        metier_id: v["metier_id"] ? Number(v["metier_id"]) : null,
        siret: siret || null,
        adresse,
        surface_m2: surface ? Number(surface.replace(",", ".")) : null,
        decideur: vide("decideur"),
        stabilite: vide("stabilite"),
        territoire: vide("territoire"),
        horaires: vide("horaires"),
        notes: vide("notes"),
        contact: vide("contact"),
        fonction_contact: vide("fonction_contact"),
        telephone: vide("telephone"),
        email: vide("email"),
        contact2: vide("contact2"),
        fonction_contact2: vide("fonction_contact2"),
        telephone2: vide("telephone2"),
        email2: vide("email2"),
      })
      .eq("id", pid);
    if (error) return setErreur(error.message);
    setOk(true);
    await qc.invalidateQueries({ queryKey: ["fiche", pid] });
  }

  const champ = (k: string, label: string, type = "text") => (
    <div>
      <Label htmlFor={k}>{label}</Label>
      <Input id={k} type={type} disabled={!agir} value={v[k] ?? ""} onChange={set(k)} />
    </div>
  );
  const liste = (k: string, label: string, options: string[]) => (
    <div>
      <Label htmlFor={k}>{label}</Label>
      <select id={k} className={selectCls} disabled={!agir} value={v[k] ?? ""} onChange={set(k)}>
        <option value="">— non renseigné —</option>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </div>
  );

  return (
    <form onSubmit={(e) => void enregistrer(e)} className="grid gap-5 lg:grid-cols-2">
      <section className="space-y-3 rounded-lg border bg-white p-5">
        <h3 className="text-lg font-semibold">Le commerce</h3>
        <div>
          <Label htmlFor="metier_id">Métier</Label>
          <select
            id="metier_id"
            className={selectCls}
            disabled={!agir}
            value={v["metier_id"] ?? ""}
            onChange={set("metier_id")}
          >
            <option value="">— non renseigné —</option>
            {(metiers.data ?? []).map((m) => (
              <option key={m.id} value={String(m.id)}>
                {m.metier}
              </option>
            ))}
          </select>
        </div>
        {champ("siret", "SIRET (14 chiffres)")}
        {champ("adresse", "Adresse")}
        {champ("surface_m2", "Surface (m², > 0)")}
        {liste("decideur", "Décideur", DECIDEURS)}
        {liste("stabilite", "Ancienneté", STABILITES)}
        {liste("territoire", "Territoire", TERRITOIRES)}
        {champ("horaires", "Horaires d'ouverture")}
        <div>
          <Label htmlFor="notes">Notes libres</Label>
          <textarea
            id="notes"
            rows={3}
            disabled={!agir}
            className="w-full rounded-md border border-input bg-white px-3 py-2 text-sm"
            value={v["notes"] ?? ""}
            onChange={set("notes")}
          />
        </div>
      </section>
      <div className="space-y-5">
        <section className="space-y-3 rounded-lg border bg-white p-5">
          <h3 className="text-lg font-semibold">Interlocuteurs</h3>
          {champ("contact", "Contact")}
          {champ("fonction_contact", "Fonction")}
          {champ("telephone", "Téléphone", "tel")}
          {champ("email", "E-mail", "email")}
        </section>
        <section className="space-y-3 rounded-lg border bg-white p-5">
          <h3 className="text-lg font-semibold">Deuxième interlocuteur</h3>
          {champ("contact2", "Contact")}
          {champ("fonction_contact2", "Fonction")}
          {champ("telephone2", "Téléphone", "tel")}
          {champ("email2", "E-mail", "email")}
        </section>
      </div>
      <div className="lg:col-span-2">
        {erreur && <p className="mb-2 text-sm text-destructive">{erreur}</p>}
        {ok && <p className="mb-2 text-sm text-vert-fonce">Informations enregistrées.</p>}
        {agir ? (
          <Button type="submit">Enregistrer les informations</Button>
        ) : (
          <p className="text-sm text-muted-foreground">Lecture seule pour votre rôle.</p>
        )}
        <p className="mt-2 text-xs text-muted-foreground">
          Contrôles : adresse non vide, surface supérieure à 0, e-mails valides. Modifier l'adresse
          déclenche le contrôle de doublon côté base (un refus s'affiche ici).
        </p>
      </div>
    </form>
  );
}
