import { describe, expect, it } from "vitest";

import { parseYcCompanyPage } from "../../supabase/functions/_shared/ycPage";

function page(props: unknown): string {
  const json = JSON.stringify(props)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;")
    .replace(/</g, "&lt;");
  return `<html><body><div id="app" data-page="${json}"></div></body></html>`;
}

describe("parseYcCompanyPage", () => {
  it("reads active founders and decodes entities", () => {
    const html = page({
      component: "ShowPage",
      props: {
        company: {
          founders: [
            { full_name: "Ada O'Byron", title: "CEO & Co-founder", linkedin_url: "https://linkedin.com/in/ada", twitter_url: null, is_active: true },
            { full_name: "Gone Person", title: "CTO", is_active: false },
          ],
          jobPostings: [{ title: "Founding Engineer", location: "Remote", url: "/companies/acme/jobs/1" }],
        },
      },
    });
    expect(parseYcCompanyPage(html)).toEqual({
      founders: [{ name: "Ada O'Byron", title: "CEO & Co-founder", linkedin_url: "https://linkedin.com/in/ada", twitter_url: null }],
      jobs: [{ title: "Founding Engineer", location: "Remote", url: "https://www.ycombinator.com/companies/acme/jobs/1" }],
    });
  });

  it("finds a founders array elsewhere in the props", () => {
    const html = page({ props: { other: { founders: [{ full_name: "Lin Wu", title: "" }] } } });
    expect(parseYcCompanyPage(html).founders.map((f) => f.name)).toEqual(["Lin Wu"]);
  });

  it("returns empty lists for pages without data", () => {
    expect(parseYcCompanyPage("<html></html>")).toEqual({ founders: [], jobs: [] });
    expect(parseYcCompanyPage('<div data-page="not json"></div>')).toEqual({ founders: [], jobs: [] });
  });
  it("drops founder and job links that are not http or https", () => {
    const html = page({
      props: {
        company: {
          founders: [{ full_name: "Eve", title: "CEO", linkedin_url: "javascript:alert(1)", twitter_url: "data:text/html,x" }],
          jobPostings: [{ title: "Engineer", location: "Remote", url: "javascript:alert(2)" }],
        },
      },
    });
    expect(parseYcCompanyPage(html)).toEqual({
      founders: [{ name: "Eve", title: "CEO", linkedin_url: null, twitter_url: null }],
      jobs: [{ title: "Engineer", location: "Remote", url: "" }],
    });
  });
});
