import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { JobFlagTags } from "@/components/jobs/JobFlagTags";

describe("JobFlagTags", () => {
  it("explains each check in words, not just a tag", () => {
    render(<JobFlagTags reasonCodes={["lang:sv", "check:clearance", "kind:solutions"]} />);
    expect(screen.getByText("Check: may need Swedish")).toBeInTheDocument();
    expect(screen.getByText("Check: may need clearance")).toBeInTheDocument();
    expect(screen.getByText("Solutions role")).toBeInTheDocument();
    expect(screen.getByText(/written in Swedish/)).toBeInTheDocument();
    expect(screen.getByText(/security clearance or citizenship/)).toBeInTheDocument();
  });

  it("renders nothing for a clean role", () => {
    const { container } = render(<JobFlagTags reasonCodes={["language_matched"]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
