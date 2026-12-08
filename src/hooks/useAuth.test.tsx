import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const { signInWithOAuth } = vi.hoisted(() => ({ signInWithOAuth: vi.fn(async () => ({ error: null })) }));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: null }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
      signInWithOAuth,
    },
  },
}));

import { AuthProvider, useAuth } from "@/hooks/useAuth";

describe("signInWithGoogle", () => {
  it("asks Google to show its account chooser so you can pick a different account", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });
    await act(async () => {
      await result.current.signInWithGoogle();
    });
    expect(signInWithOAuth).toHaveBeenCalledWith(
      expect.objectContaining({ provider: "google", options: expect.objectContaining({ queryParams: { prompt: "select_account" } }) }),
    );
  });
});
