import type { Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";

export type Profil = { id: number; nom: string | null; role: string | null; statut: string | null };

type Etat = {
  /** undefined = chargement en cours */
  session: Session | null | undefined;
  /** null = connecté mais pas encore validé par la direction */
  profil: Profil | null | undefined;
  deconnecter: () => Promise<void>;
  recharger: () => Promise<void>;
};

const Ctx = createContext<Etat>({
  session: undefined,
  profil: undefined,
  deconnecter: async () => {},
  recharger: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [profil, setProfil] = useState<Profil | null | undefined>(undefined);

  const charger = useCallback(async (s: Session | null) => {
    if (!s) return setProfil(null);
    const { data } = await supabase
      .from("commerciaux")
      .select("id,nom,role,statut")
      .eq("user_id", s.user.id)
      .maybeSingle();
    setProfil((data as Profil | null) ?? null);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      void charger(data.session);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_evt, s) => {
      setSession(s);
      // Ne pas appeler Supabase directement dans ce rappel : on diffère.
      setTimeout(() => void charger(s), 0);
    });
    return () => sub.subscription.unsubscribe();
  }, [charger]);

  const deconnecter = useCallback(async () => {
    await supabase.auth.signOut();
    setProfil(null);
  }, []);

  const recharger = useCallback(async () => charger(session ?? null), [charger, session]);

  return (
    <Ctx.Provider value={{ session, profil, deconnecter, recharger }}>{children}</Ctx.Provider>
  );
}

export const useAuth = () => useContext(Ctx);

/** Messages d'erreur d'authentification en français. */
export function traduireErreur(
  e: {
    code?: string | undefined;
    message?: string | undefined;
    status?: number | undefined;
  } | null,
): string {
  const code = e?.code ?? "";
  const m = e?.message ?? "";
  if (code === "invalid_credentials")
    return "Adresse e-mail ou mot de passe incorrect. Vérifiez votre saisie.";
  if (code === "email_not_confirmed")
    return "Adresse e-mail non confirmée : cliquez sur le lien reçu par e-mail.";
  if (code === "user_already_exists") return "Un compte existe déjà avec cette adresse.";
  if (code === "signup_disabled")
    return "Les inscriptions sont fermées. Contactez le directeur commercial.";
  if (code === "weak_password") return "Mot de passe trop faible : 12 caractères au moins.";
  if (code === "otp_expired" || /expired|invalid/i.test(m))
    return "Code invalide ou expiré. Demandez-en un nouveau.";
  if (
    e?.status === 429 ||
    code === "over_request_rate_limit" ||
    code === "over_email_send_rate_limit"
  )
    return "Trop de demandes. Patientez avant de réessayer.";
  return "Opération impossible : " + (m || "erreur inconnue");
}
