import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { CompanyAvatar } from "@/components/shell/CompanyAvatar";

describe("CompanyAvatar", () => {
  it("shows the company's real logo without sending a referrer", () => {
    render(<CompanyAvatar name="Spotify" />);
    const img = screen.getByTestId("company-logo");
    expect(img).toHaveAttribute("src", "https://www.google.com/s2/favicons?domain=spotify.com&sz=64");
    expect(img).toHaveAttribute("referrerpolicy", "no-referrer");
    expect(img).toHaveAttribute("alt", "");
  });

  it("puts the logo on a light tile in dark mode, so black logos stay visible", () => {
    render(<CompanyAvatar name="Legora" />);
    expect(screen.getByTestId("company-logo").parentElement?.className).toMatch(/dark:bg-\S+/);
  });

  it("shows no letter tile for a company without a known logo", () => {
    const { container } = render(<CompanyAvatar name="Unknown Co" />);
    expect(screen.queryByTestId("company-logo")).not.toBeInTheDocument();
    expect(container).not.toHaveTextContent(/\S/);
  });

  it("drops a logo that fails or is only the generic 16px placeholder", () => {
    render(<CompanyAvatar name="Spotify" />);
    const img = screen.getByTestId("company-logo");
    Object.defineProperty(img, "naturalWidth", { value: 16 });
    fireEvent.load(img);
    expect(screen.queryByTestId("company-logo")).not.toBeInTheDocument();

    render(<CompanyAvatar name="Klarna" />);
    fireEvent.error(screen.getByTestId("company-logo"));
    expect(screen.queryByTestId("company-logo")).not.toBeInTheDocument();
  });

  it("can take no space at all where an empty slot would look odd", () => {
    const { container } = render(<CompanyAvatar name="Unknown Co" whenMissing="none" />);
    expect(container).toBeEmptyDOMElement();
  });
});
