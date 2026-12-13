import { describe, expect, it } from "vitest";

import { checkFetchTarget, isBlockedIp } from "../../supabase/functions/_shared/fetchGuard";

const publicDns = async () => ["93.184.215.14"];

describe("isBlockedIp", () => {
  it("blocks loopback, private, link-local, CGNAT and unspecified IPv4", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "0.1.2.3", "224.0.0.1", "255.255.255.255"]) {
      expect(isBlockedIp(ip), ip).toBe(true);
    }
  });

  it("blocks loopback, unique-local, link-local and IPv4-mapped IPv6", () => {
    for (const ip of ["::1", "::", "fd00::1", "fc12::3", "fe80::1", "::ffff:7f00:1", "::ffff:127.0.0.1", "::ffff:a9fe:a9fe", "64:ff9b::a9fe:a9fe", "ff02::1"]) {
      expect(isBlockedIp(ip), ip).toBe(true);
    }
  });

  it("allows public addresses", () => {
    for (const ip of ["93.184.215.14", "172.32.0.1", "100.128.0.1", "2606:4700::1111", "::ffff:5db8:d70e"]) {
      expect(isBlockedIp(ip), ip).toBe(false);
    }
  });
});

describe("checkFetchTarget", () => {
  it("accepts a public https page", async () => {
    expect(await checkFetchTarget(new URL("https://jobs.example.com/a"), publicDns)).toBeNull();
  });

  it("rejects bracketed IPv6 literals", async () => {
    expect(await checkFetchTarget(new URL("http://[::1]/"), publicDns)).toBe("host_not_allowed");
    expect(await checkFetchTarget(new URL("http://[::ffff:7f00:1]/"), publicDns)).toBe("host_not_allowed");
  });

  it("rejects names that resolve to a private address", async () => {
    const rebinding = async () => ["127.0.0.1"];
    expect(await checkFetchTarget(new URL("http://127.0.0.1.nip.io/"), rebinding)).toBe("host_not_allowed");
  });

  it("rejects names that do not resolve", async () => {
    expect(await checkFetchTarget(new URL("https://nowhere.example/"), async () => [])).toBe("host_not_allowed");
  });

  it("rejects other schemes, credentials and ports", async () => {
    expect(await checkFetchTarget(new URL("ftp://example.com/"), publicDns)).toBe("scheme_not_allowed");
    expect(await checkFetchTarget(new URL("https://u:p@example.com/"), publicDns)).toBe("credentials_not_allowed");
    expect(await checkFetchTarget(new URL("https://example.com:8443/"), publicDns)).toBe("port_not_allowed");
  });

  it("rejects localhost-style names without resolving", async () => {
    expect(await checkFetchTarget(new URL("http://localhost/"), publicDns)).toBe("host_not_allowed");
    expect(await checkFetchTarget(new URL("http://db.internal/"), publicDns)).toBe("host_not_allowed");
  });
});
