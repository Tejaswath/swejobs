import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ToastProvider, ToastViewport } from "@/components/ui/toast";

describe("ToastViewport", () => {
  it("sits at the bottom on every screen, clear of the Close button sheets keep at the top", () => {
    const { container } = render(
      <ToastProvider>
        <ToastViewport />
      </ToastProvider>,
    );
    const viewport = container.querySelector("ol") as HTMLElement;
    expect(viewport.className).toMatch(/(^| )bottom-0( |$)/);
    expect(viewport.className).not.toMatch(/(^| )top-0( |$)/);
  });
});
