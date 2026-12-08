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
