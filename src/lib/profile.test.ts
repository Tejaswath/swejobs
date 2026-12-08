import { describe, expect, it } from "vitest";

import { buildFullName, getUserProfile, normalizeUserProfileInput, suggestProfileFieldsFromResumeText, upsertUserProfile } from "@/lib/profile";

describe("profile", () => {
  it("builds full name from split fields", () => {
    expect(buildFullName("Anna", "Forsström")).toBe("Anna Forsström");
    expect(buildFullName("", "", "Legacy Name")).toBe("Legacy Name");
  });

  it("normalizes profile input and derives full_name", () => {
    expect(
      normalizeUserProfileInput({
        first_name: " Tejas ",
        last_name: "Wath",
        email: "tejas@example.com",
      }),
    ).toEqual({
      first_name: "Tejas",
      last_name: "Wath",
      full_name: "Tejas Wath",
      email: "tejas@example.com",
      phone: "",
      headline: "",
      location: "",
      linkedin_url: "",
      portfolio_url: "",
      about_me: "",
      autofill_extra: {},
    });
  });

  it("suggests basic fields from resume text", () => {
    const suggestions = suggestProfileFieldsFromResumeText(`
      Anna Forsström
      anna@example.com
      +46 70 123 45 67
    `);

    expect(suggestions.first_name).toBe("Anna");
    expect(suggestions.last_name).toBe("Forsström");
    expect(suggestions.email).toBe("anna@example.com");
    expect(suggestions.phone).toContain("+46");
  });
});

describe("github_url before and after the migration", () => {
  function fakeClient(hasGithubColumn: boolean) {
    const calls: string[] = [];
    const client = {
      from: () => {
        const q: Record<string, unknown> = {};
        let columns = "";
        q.select = (c: string) => {
          columns = c;
          calls.push(c);
          return q;
        };
        q.upsert = (payload: Record<string, unknown>) => {
          calls.push(`upsert:${Object.keys(payload).includes("github_url")}`);
          return q;
        };
        q.eq = () => q;
        const result = () =>
          !hasGithubColumn && columns.includes("github_url")
            ? { data: null, error: { code: "42703", message: 'column user_profile.github_url does not exist' } }
            : { data: { user_id: "u", ...(columns.includes("github_url") ? { github_url: "https://github.com/sam" } : {}) }, error: null };
        q.maybeSingle = async () => result();
        q.single = async () => result();
        return q;
      },
    };
    return { client: client as never, calls };
  }

  it("reads github_url when the column exists", async () => {
    const { client } = fakeClient(true);
    expect((await getUserProfile(client, "u"))?.github_url).toBe("https://github.com/sam");
  });

  it("still loads and saves the profile when the column is missing", async () => {
    const { client, calls } = fakeClient(false);
    expect(await getUserProfile(client, "u")).toMatchObject({ user_id: "u" });
    await upsertUserProfile(client, "u", { first_name: "Sam", github_url: "https://github.com/sam" });
    expect(calls.filter((c) => c.startsWith("upsert:"))).toEqual(["upsert:true", "upsert:false"]);
  });
});
