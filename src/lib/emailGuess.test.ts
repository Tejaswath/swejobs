import { describe, expect, it } from "vitest";

import { domainFromWebsite, emailCandidates, guessEmail, guessFounderEmails, hasMx } from "./emailGuess";

describe("domainFromWebsite", () => {
  it("handles missing scheme, www, paths and case", () => {
    expect(domainFromWebsite("acme.ai/home")).toBe("acme.ai");
    expect(domainFromWebsite("https://www.Acme.ai")).toBe("acme.ai");
    expect(domainFromWebsite("http://acme.io:8080/x?y=1")).toBe("acme.io");
    expect(domainFromWebsite("")).toBe("");
  });
});

describe("emailCandidates", () => {
  it("lists the common patterns in order", () => {
    expect(emailCandidates("Michael Baron", "aurorincad.com")).toEqual([
      "michael@aurorincad.com",
      "michael.baron@aurorincad.com",
      "michaelbaron@aurorincad.com",
      "m.baron@aurorincad.com",
      "mbaron@aurorincad.com",
    ]);
  });

  it("strips accents and odd characters", () => {
    expect(emailCandidates("Zoë Ölund", "x.io")[0]).toBe("zoe@x.io");
    expect(emailCandidates("Jean-Luc O'Neil", "x.io")[1]).toBe("jeanluc.oneil@x.io");
  });

  it("uses only first@ for a single name and nothing without a domain", () => {
    expect(emailCandidates("Ali", "x.io")).toEqual(["ali@x.io"]);
    expect(emailCandidates("Ali Khan", "")).toEqual([]);
    expect(emailCandidates("   ", "x.io")).toEqual([]);
  });
});

describe("guessEmail", () => {
  const input = { fullName: "Michael Baron", domain: "aurorincad.com" };
  it("is high for small teams with a mail server", () => {
    expect(guessEmail({ ...input, teamSize: 5, hasMx: true })).toEqual({ email: "michael@aurorincad.com", confidence: "high" });
  });
  it("is medium for bigger teams", () => {
    expect(guessEmail({ ...input, teamSize: 40, hasMx: true }).confidence).toBe("medium");
    expect(guessEmail({ ...input, teamSize: null, hasMx: true }).confidence).toBe("medium");
  });
  it("is low without a mail server or without a usable name", () => {
    expect(guessEmail({ ...input, teamSize: 5, hasMx: false }).confidence).toBe("low");
    expect(guessEmail({ fullName: "", domain: "x.io", teamSize: 1, hasMx: true })).toEqual({ email: "", confidence: "low" });
  });
});

describe("hasMx", () => {
  const fakeFetch = (body: unknown) => (async () => ({ ok: true, json: async () => body })) as unknown as typeof fetch;
  it("reads DNS-over-HTTPS answers", async () => {
    expect(await hasMx("acme.dev", fakeFetch({ Status: 0, Answer: [{ type: 15, data: "10 mx.acme.dev." }] }))).toBe(true);
    expect(await hasMx("acme.dev", fakeFetch({ Status: 3 }))).toBe(false);
    expect(await hasMx("acme.dev", fakeFetch({ Status: 0, Answer: [{ type: 5 }] }))).toBe(false);
  });
  it("is false when the lookup fails or there is no domain", async () => {
    const broken = (async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;
    expect(await hasMx("acme.dev", broken)).toBe(false);
    expect(await hasMx("", fakeFetch({ Status: 0, Answer: [{ type: 15 }] }))).toBe(false);
  });
});

describe("guessFounderEmails", () => {
  it("gives two founders with the same first name different addresses", () => {
    const guesses = guessFounderEmails(["Alex Kim", "Alex Berg"], { domain: "x.io", teamSize: 2, hasMx: true });
    expect(guesses.map((g) => g.email)).toEqual(["alex@x.io", "alex.berg@x.io"]);
    expect(guesses[1].confidence).toBe("medium");
  });

  it("keeps empty guesses empty", () => {
    expect(guessFounderEmails(["", "Ali"], { domain: "x.io", teamSize: 2, hasMx: true }).map((g) => g.email)).toEqual(["", "ali@x.io"]);
  });
});
