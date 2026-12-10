import { useMutation } from "@tanstack/react-query";

import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { SEARCH_DEADLINE_KEY, isIsoDate, readSearchDeadline } from "@/lib/searchDeadline";

/** Today counts down to this date. Saved on the account, so it follows you across devices. */
export function useSearchDeadline() {
  const { user } = useAuth();
  const deadline = readSearchDeadline(user);
  const save = useMutation({
    mutationFn: async (value: string | null) => {
      if (value !== null && !isIsoDate(value)) throw new Error("Pick a date.");
      const { error } = await supabase.auth.updateUser({ data: { [SEARCH_DEADLINE_KEY]: value } });
      if (error) throw error;
    },
  });
  return { deadline, save };
}
