import { normalizeCompanyKey } from "@/lib/companyRegistry";

/**
 * Company → website domain, for real logos instead of letter tiles (UX overhaul, Dec 2026).
 * Keys are normalizeCompanyKey() forms ("ARM Sweden AB" → "arm"). Exact matches only: a partial match
 * would give "Apple Bakery AB" Apple's logo. A wrong logo is worse than none.
 */
const DOMAINS: Record<string, string> = {
  "0to9": "0to9.com",
  "academic work": "academicwork.se",
  afry: "afry.com",
  alan: "alan.com",
  "alva labs": "alvalabs.io",
  amazon: "amazon.com",
  anyfin: "anyfin.com",
  apotea: "apotea.se",
  appfarm: "appfarm.io",
  arm: "arm.com",
  autoliv: "autoliv.com",
  "autoliv sverige": "autoliv.com",
  "avalanche studios": "avalanchestudios.com",
  avanade: "avanade.com",
  avanza: "avanza.se",
  axis: "axis.com",
  "axis communications": "axis.com",
  b3: "b3.se",
  bankid: "bankid.com",
  bertrandt: "bertrandt.com",
  betsson: "betssongroup.com",
  billogram: "billogram.com",
  bosch: "bosch.com",
  budbee: "budbee.com",
  castra: "castra.se",
  cisco: "cisco.com",
  cognite: "cognite.com",
  comsol: "comsol.com",
  corti: "corti.ai",
  databricks: "databricks.com",
  dataiku: "dataiku.com",
  deel: "deel.com",
  detectify: "detectify.com",
  dustin: "dustin.se",
  einride: "einride.tech",
  elevenlabs: "elevenlabs.io",
  "epidemic sound": "epidemicsound.com",
  epiroc: "epiroc.com",
  "epiroc rock drills": "epiroc.com",
  ericsson: "ericsson.com",
  evolution: "evolution.com",
  google: "google.com",
  "h m": "hm.com",
  "h m tech": "hm.com",
  helsing: "helsing.ai",
  hemnet: "hemnet.se",
  hexaware: "hexaware.com",
  "hexaware nordic": "hexaware.com",
  hiq: "hiq.se",
  "hitachi energy": "hitachienergy.com",
  iceye: "iceye.com",
  infosys: "infosys.com",
  inriver: "inriver.com",
  "instabee budbee": "budbee.com",
  iqm: "meetiqm.com",
  kaluza: "kaluza.com",
  kambi: "kambi.com",
  king: "king.com",
  klarna: "klarna.com",
  knightec: "knightecgroup.com",
  knowit: "knowit.se",
  kry: "kry.se",
  legora: "legora.com",
  lovable: "lovable.dev",
  lumenradio: "lumenradio.com",
  mapbox: "mapbox.com",
  mentimeter: "mentimeter.com",
  microsoft: "microsoft.com",
  mistral: "mistral.ai",
  modulai: "modulai.io",
  "modular finance": "modularfinance.se",
  monta: "monta.com",
  "natural cycles": "naturalcycles.com",
  "naturalcycles nordic": "naturalcycles.com",
  nebius: "nebius.com",
  "neko health": "nekohealth.com",
  neo4j: "neo4j.com",
  netlight: "netlight.com",
  nexer: "nexergroup.com",
  "nexer tech talent": "nexergroup.com",
  nice: "nice.com",
  "nordic semiconductor": "nordicsemi.com",
  nordicsemi: "nordicsemi.com",
  nordnet: "nordnet.se",
  northvolt: "northvolt.com",
  nvidia: "nvidia.com",
  omegapoint: "omegapoint.se",
  oura: "ouraring.com",
  paypal: "paypal.com",
  physicsx: "physicsx.ai",
  platform24: "platform24.com",
  prevas: "prevas.se",
  qliro: "qliro.com",
  qred: "qred.se",
  quantexa: "quantexa.com",
  reaktor: "reaktor.com",
  rebtel: "rebtel.com",
  "rebtel networks": "rebtel.com",
  "recorded future": "recordedfuture.com",
  relex: "relexsolutions.com",
  "resolution games": "resolutiongames.com",
  "robin radar": "robinradar.com",
  saab: "saab.com",
  sbab: "sbab.se",
  scania: "scania.com",
  schibsted: "schibsted.com",
  seb: "sebgroup.com",
  "silex microsystems": "silexmicrosystems.com",
  skandia: "skandia.se",
  smartly: "smartly.io",
  softhouse: "softhouse.se",
  solita: "solita.fi",
  "sopra steria": "soprasteria.com",
  spotify: "spotify.com",
  stegra: "stegra.com",
  supercell: "supercell.com",
  swedbank: "swedbank.se",
  swish: "getswish.se",
  "tandem health": "tandemhealth.ai",
  tata: "tatatechnologies.com",
  "tata nordics": "tatatechnologies.com",
  telenor: "telenor.com",
  tieto: "tietoevry.com",
  tietoevry: "tietoevry.com",
  tink: "tink.com",
  trackman: "trackman.com",
  truecaller: "truecaller.com",
  trustpilot: "trustpilot.com",
  ubs: "ubs.com",
  validio: "validio.io",
  veo: "veo.co",
  voi: "voi.com",
  "voi technology": "voi.com",
  volumental: "volumental.com",
  "volvo cars": "volvocars.com",
  "volvo group": "volvogroup.com",
  wolt: "wolt.com",
  yubico: "yubico.com",
  zalando: "zalando.com",
  zenseact: "zenseact.com",
};

/** Hosts that carry many companies' ads (ATS and job boards): their icon is never the employer's logo. */
const SHARED_HOSTS = [
  "ashbyhq.com",
  "greenhouse.io",
  "lever.co",
  "teamtailor.com",
  "smartrecruiters.com",
  "myworkdayjobs.com",
  "workday.com",
  "arbetsformedlingen.se",
  "arbeitnow.com",
  "arbeitnow.co.uk",
  "arbeitnow.nl",
  "arbeitnow.fr",
  "arbeitnow.de",
  "thehub.io",
  "contactrh.com",
  "onlyfy.jobs",
  "ponty-system.se",
  "talentadore.com",
  "zerolime.se",
  "wopify.se",
  "clarityloop.com",
  "newly.app",
  "jobylon.com",
  "recruitee.com",
  "workable.com",
  "linkedin.com",
  "nav.no",
  "eightfold.ai",
  "successfactors.com",
  "successfactors.eu",
  "jobs2web.com",
  "varbi.com",
  "himalayas.app",
  "ycombinator.com",
  "reachmee.com",
];

const TWO_PART_SUFFIXES = new Set(["co.uk", "com.au", "co.nz", "co.jp", "com.br"]);

function registrableDomain(hostname: string): string {
  const parts = hostname.toLowerCase().replace(/\.$/, "").split(".");
  const lastTwo = parts.slice(-2).join(".");
  return TWO_PART_SUFFIXES.has(lastTwo) ? parts.slice(-3).join(".") : lastTwo;
}

/**
 * Does the site's name look like the company's? "metabytes.se" for "Meta Bytes AB", "sennagroup.se" for "Senna AB".
 * Stops a Google Form or Typeform apply link from giving the company Google's or Typeform's logo.
 */
function siteMatchesCompany(domain: string, companyKey: string): boolean {
  const label = domain.split(".")[0];
  const tokens = companyKey.split(" ").filter(Boolean);
  if (!label || tokens.length === 0) return false;
  const joined = tokens.join("");
  // "sigma.se" for "Sigma Industry South", "metabytes.se" for "Meta Bytes", "sennagroup.se" for "Senna".
  if (label === joined || label.startsWith(joined) || (label.length >= 4 && joined.startsWith(label))) return true;
  // "qbemanning.se" for "Quattro Bemanning": a long word of the name inside the site's. Not the other way round:
  // "adeptus.se" sits inside "Radeptus" but is another firm.
  return tokens.some((token) => token === label || (token.length >= 4 && label.startsWith(token)) || (token.length >= 5 && label.includes(token)));
}

export function companyLogoDomain({ name, sourceUrl }: { name: string | null | undefined; sourceUrl?: string | null }): string | null {
  const key = normalizeCompanyKey(name);
  const known = DOMAINS[key];
  if (known) return known;
  if (!sourceUrl || !key) return null;
  let host: string;
  try {
    host = new URL(sourceUrl).hostname.toLowerCase();
  } catch {
    return null;
  }
  if (!host.includes(".")) return null;
  if (SHARED_HOSTS.some((shared) => host === shared || host.endsWith(`.${shared}`))) return null;
  const domain = registrableDomain(host);
  return siteMatchesCompany(domain, key) ? domain : null;
}

/** A 64px site icon. Google answers with a 16px globe when it has none; the avatar treats that as missing. */
export function companyLogoUrl(domain: string): string {
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`;
}
