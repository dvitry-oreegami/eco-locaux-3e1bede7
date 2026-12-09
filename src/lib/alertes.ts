import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Marque une alerte (mail en erreur ou procédure collective) comme traitée : elle disparaît des écrans. */
export function useMarquerTraitee() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (a: { type: "mail" | "procedure"; id: number }) => {
      const { error } = await supabase.rpc("marquer_alerte_traitee", {
        p_type: a.type,
        p_id: a.id,
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["direction-rapport"] });
      void qc.invalidateQueries({ queryKey: ["journee"] });
    },
  });
}

/** Rendez-vous du jour : « Fait » le retire de la liste « À traiter ». */
export function useRdvFait() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      const { error } = await supabase.from("rendez_vous").update({ statut: "Fait" }).eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["journee"] });
    },
  });
}

/** Relance faite (appel, visite…) : statut « Envoyée », elle quitte la liste « À traiter ». */
export function useRelanceFaite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      const { error } = await supabase.from("relances").update({ statut: "Envoyée" }).eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["journee"] });
    },
  });
}
