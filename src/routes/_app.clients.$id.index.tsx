import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { buttonVariants } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { eur, peutAgir, useFiche, useScoring } from "@/lib/fiche";

export const Route = createFileRoute("/_app/clients/$id/")({
  component: Page,
});

type Argument = {
  code: string;
  libelle: string | null;
  statut: string | null;
  avertissement: string | null;
};

function Ligne({ k, v }: { k: string; v: string | null | undefined }) {
  return (
    <div className="flex gap-3 py-1 text-sm">
      <dt className="w-32 flex-none text-muted-foreground">{k}</dt>
      <dd className="min-w-0 flex-1">{v || "—"}</dd>
    </div>
  );
}

function Page() {
  const { id } = Route.useParams();
  const pid = Number(id);
  const { profil } = useAuth();
  const f = useFiche(pid).data;
  const sc = useScoring(pid).data;
  const metierId = f?.metier_id ?? null;

  const args = useQuery({
    queryKey: ["fiche-arguments", metierId],
    enabled: metierId != null,
    queryFn: async (): Promise<Argument[]> => {
      const [liens, tous] = await Promise.all([
        supabase
          .from("arguments_metiers")
          .select("argument_code,avertissement")
          .eq("metier_id", metierId as number),
        supabase
          .from("arguments_commerciaux")
          .select("code,libelle,statut,tous_metiers,actif,ordre")
          .eq("actif", true)
          .order("ordre"),
      ]);
      if (liens.error) throw new Error(liens.error.message);
      if (tous.error) throw new Error(tous.error.message);
      const av = new Map<string, string | null>();
      for (const l of (liens.data ?? []) as {
        argument_code: string;
        avertissement: string | null;
      }[])
        av.set(l.argument_code, l.avertissement);
      return (
        (tous.data ?? []) as {
          code: string;
          libelle: string | null;
          statut: string | null;
          tous_metiers: boolean | null;
        }[]
      )
        .filter((a) => a.tous_metiers || av.has(a.code))
        .map((a) => ({
          code: a.code,
          libelle: a.libelle,
          statut: a.statut,
          avertissement: av.get(a.code) ?? null,
        }));
    },
  });

  if (!f) return null;
  const agir = peutAgir(profil?.role);
  const enjeu =
    sc?.enjeu_bas_eur_an != null || sc?.enjeu_haut_eur_an != null
      ? sc?.enjeu_bas_eur_an === sc?.enjeu_haut_eur_an
        ? eur(sc?.enjeu_bas_eur_an) + " par an"
        : `${eur(sc?.enjeu_bas_eur_an)} à ${eur(sc?.enjeu_haut_eur_an)} par an`
      : "Donnée absente";

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="rounded-lg border bg-white p-5">
        <h3 className="mb-2 text-lg font-semibold">Le commerce</h3>
        <dl>
          <Ligne k="Métier" v={f.metiers?.metier} />
          <Ligne k="Adresse" v={f.adresse} />
          <Ligne
            k="SIRET"
            v={f.siret ?? (f.rapprochement_sirene === "À rapprocher" ? "À rapprocher" : null)}
          />
          <Ligne k="Surface" v={f.surface_m2 ? `${f.surface_m2} m²` : null} />
          <Ligne k="Horaires" v={f.horaires} />
          <Ligne k="Origine" v={f.origine} />
        </dl>
      </section>

      <section className="rounded-lg border bg-white p-5">
        <h3 className="mb-2 text-lg font-semibold">Contact</h3>
        <dl>
          <Ligne k="Contact" v={[f.contact, f.fonction_contact].filter(Boolean).join(", ")} />
          <Ligne k="Téléphone" v={f.telephone} />
          <Ligne k="E-mail" v={f.email} />
          <Ligne
            k="Deuxième contact"
            v={[f.contact2, f.fonction_contact2].filter(Boolean).join(", ")}
          />
        </dl>
      </section>

      <section className="rounded-lg border bg-white p-5">
        <h3 className="mb-2 text-lg font-semibold">Score et enjeu</h3>
        <dl>
          <Ligne
            k="Score"
            v={
              sc?.score != null
                ? `${sc.score} sur 100${sc.classe ? " · classe " + sc.classe : ""}`
                : null
            }
          />
          <Ligne k="Enjeu estimé" v={enjeu} />
          <Ligne k="Source de l'enjeu" v={sc?.source_enjeu} />
          <Ligne k="Qualité de la donnée" v={sc?.qualite_donnee ?? f.qualite_donnee ?? "Absente"} />
        </dl>
        {sc?.a_dire_au_commercant && (
          <p className="mt-2 rounded-md bg-muted/60 p-2 text-sm">{sc.a_dire_au_commercant}</p>
        )}
        {sc?.alertes && <p className="mt-2 text-sm text-destructive">{sc.alertes}</p>}
        <p className="mt-2 text-xs text-muted-foreground">
          Enjeu en euros par an affiché avec sa source et la qualité de la donnée (bonne, ancienne,
          faible, absente). Grille à recalibrer après 20 à 30 rendez-vous.
        </p>
      </section>

      <section className="rounded-lg border bg-white p-5">
        <h3 className="mb-2 text-lg font-semibold">Arguments pour ce métier</h3>
        {args.isLoading ? (
          <p className="text-sm text-muted-foreground">Chargement…</p>
        ) : (args.data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun argument rattaché à ce métier.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {args.data?.map((a) => (
              <li key={a.code}>
                <span className="font-medium">{a.libelle ?? a.code}</span>{" "}
                <span className="rounded bg-muted px-1.5 py-0.5 text-xs">
                  {a.statut ?? "À valider"}
                </span>
                {a.avertissement && (
                  <div className="text-xs text-destructive">{a.avertissement}</div>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-muted-foreground">
          Les arguments propres au métier sont à valider par la direction.
        </p>
      </section>

      {agir && (
        <section className="rounded-lg border bg-white p-5 lg:col-span-2">
          <h3 className="mb-3 text-lg font-semibold">Actions</h3>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/journee/visite/$id"
              params={{ id }}
              className={buttonVariants({ variant: "outline" })}
            >
              Valider la visite
            </Link>
            <Link
              to="/clients/$id/relances"
              params={{ id }}
              className={buttonVariants({ variant: "outline" })}
            >
              Programmer une relance
            </Link>
            <Link
              to="/clients/$id/rendez-vous"
              params={{ id }}
              className={buttonVariants({ variant: "outline" })}
            >
              Planifier un rendez-vous
            </Link>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Compte rendu détaillé et préparation de l'offre : lot 3b.
          </p>
        </section>
      )}
    </div>
  );
}
