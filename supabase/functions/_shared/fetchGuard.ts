// Checks a URL before an Edge Function fetches it for a user, so the function cannot be used to
// reach loopback, private, link-local or metadata addresses. Call it for the first URL and again
// for every redirect hop. Pure TypeScript: the DNS resolver is passed in (Deno.resolveDns in the
// function, a stub in src/lib/fetchGuard.test.ts).

export type Resolve = (hostname: string) => Promise<string[]>;
export type FetchTargetProblem =
  | "scheme_not_allowed"
  | "credentials_not_allowed"
  | "port_not_allowed"
  | "host_not_allowed";

const BLOCKED_SUFFIXES = [".local", ".internal", ".localhost", ".home.arpa"];

function parseIpv4(value: string): number[] | null {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(value);
  if (!match) return null;
  const parts = match.slice(1).map(Number);
  return parts.every((part) => part >= 0 && part <= 255) ? parts : null;
}

function isBlockedIpv4([a, b, c]: number[]): boolean {
  if (a === 0 || a === 10 || a === 127) return true; // this network, private, loopback
  if (a === 100 && b >= 64 && b <= 127) return true; // carrier-grade NAT
  if (a === 169 && b === 254) return true; // link-local, cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0 && c === 0) return true; // IETF protocol assignments
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
  return a >= 224; // multicast, reserved, broadcast
}

/** Expands an IPv6 address (without brackets) to eight 16-bit groups, or null. */
function parseIpv6(value: string): number[] | null {
  let text = value.toLowerCase().split("%")[0];
  const tail = /(\d{1,3}(?:\.\d{1,3}){3})$/.exec(text);
  if (tail) {
    const v4 = parseIpv4(tail[1]);
    if (!v4) return null;
    text = `${text.slice(0, -tail[1].length)}${((v4[0] << 8) | v4[1]).toString(16)}:${((v4[2] << 8) | v4[3]).toString(16)}`;
  }
  if (!/^[0-9a-f:]+$/.test(text)) return null;
  const halves = text.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const rest = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - head.length - rest.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const groups = [...head, ...Array(halves.length === 2 ? missing : 0).fill("0"), ...rest];
  if (groups.some((group) => !/^[0-9a-f]{1,4}$/.test(group))) return null;
  return groups.map((group) => parseInt(group, 16));
}

function embeddedIpv4(groups: number[]): number[] {
  return [groups[6] >> 8, groups[6] & 0xff, groups[7] >> 8, groups[7] & 0xff];
}

export function isBlockedIp(raw: string): boolean {
  const value = raw.replace(/^\[|\]$/g, "");
  const v4 = parseIpv4(value);
  if (v4) return isBlockedIpv4(v4);
  const g = parseIpv6(value);
  if (!g) return true; // not an address we understand: refuse
  const zeroPrefix = g.slice(0, 5).every((group) => group === 0);
  if (zeroPrefix && g[5] === 0 && g[6] === 0 && (g[7] === 0 || g[7] === 1)) return true; // :: and ::1
  if (zeroPrefix && (g[5] === 0xffff || g[5] === 0)) return isBlockedIpv4(embeddedIpv4(g)); // mapped / compatible
  if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((group) => group === 0)) return isBlockedIpv4(embeddedIpv4(g)); // NAT64
  if (g[0] === 0x2002) return isBlockedIpv4([g[1] >> 8, g[1] & 0xff, g[2] >> 8, g[2] & 0xff]); // 6to4
  if ((g[0] & 0xfe00) === 0xfc00) return true; // unique local
  if ((g[0] & 0xffc0) === 0xfe80) return true; // link-local
  if ((g[0] & 0xff00) === 0xff00) return true; // multicast
  return false;
}

function isIpLiteral(hostname: string): boolean {
  return hostname.startsWith("[") || parseIpv4(hostname) !== null;
}

/** Null when the URL may be fetched, otherwise the reason it may not. */
export async function checkFetchTarget(url: URL, resolve: Resolve): Promise<FetchTargetProblem | null> {
  if (url.protocol !== "http:" && url.protocol !== "https:") return "scheme_not_allowed";
  if (url.username || url.password) return "credentials_not_allowed";
  if (url.port && url.port !== "80" && url.port !== "443") return "port_not_allowed";

  const hostname = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!hostname || hostname === "localhost" || BLOCKED_SUFFIXES.some((suffix) => hostname.endsWith(suffix))) {
    return "host_not_allowed";
  }
  if (isIpLiteral(hostname)) return isBlockedIp(hostname) ? "host_not_allowed" : null;

  let addresses: string[];
  try {
    addresses = await resolve(hostname);
  } catch {
    return "host_not_allowed";
  }
  if (addresses.length === 0 || addresses.some(isBlockedIp)) return "host_not_allowed";
  return null;
}
