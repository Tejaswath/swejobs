/**
 * Swedish IT/engineering consultancies that hire juniors, with their own
 * routes in: careers site, open application ("spontanansökan" / Teamtailor
 * Connect) and graduate programmes. UI-only data, hand-checked.
 *
 * `canonicals` are every `jobs.company_canonical` the pipeline has produced
 * for the firm, including legacy forms that predate the alias entries in
 * pipeline/config/company_aliases.yaml.
 *
 * `contactEmail` is set ONLY when the firm itself publishes it. Never guess.
 */
export type Consultancy = {
  key: string;
  name: string;
  canonicals: string[];
  careersUrl: string;
  openApplicationUrl?: string;
  programme?: { name: string; url: string; note?: string };
  contactEmail?: string;
  /** One phrase for intro emails and the row: what makes them worth a junior's time. */
  pitch?: string;
  cities?: string[];
  verifiedAt: string;
};

export const CONSULTANCIES: Consultancy[] = [
  {
    key: "afry",
    name: "AFRY",
    canonicals: ["afry", "afry sweden"],
    careersUrl: "https://afry.com/en/career",
    programme: {
      name: "Foreign-born competence programme",
      url: "https://afry.com/en/join-us/immigrated-competence",
      note: "For engineers educated abroad",
    },
    pitch: "a graduate path and a programme for engineers educated abroad",
    cities: ["Stockholm", "Göteborg", "Malmö"],
    verifiedAt: "2026-12-09",
  },
  {
    key: "knowit",
    name: "Knowit",
    canonicals: ["knowit", "knowit stockholm", "cybercom"],
    careersUrl: "https://careersweden.knowit.se",
    openApplicationUrl: "https://careersweden.knowit.se/connect",
    cities: ["Stockholm", "Göteborg", "Malmö"],
    verifiedAt: "2026-12-09",
  },
  {
    key: "hiq",
    name: "HiQ",
    canonicals: ["hiq"],
    careersUrl: "https://career.hiq.se",
    openApplicationUrl: "https://career.hiq.se/connect",
    programme: { name: "HiQ Leap", url: "https://career.hiq.se/pages/leap", note: "Applications usually open in January" },
    pitch: "HiQ Leap for new graduates",
    cities: ["Stockholm", "Göteborg", "Malmö"],
    verifiedAt: "2026-12-09",
  },
  {
    key: "sopra-steria",
    name: "Sopra Steria",
    canonicals: ["sopra steria"],
    careersUrl: "https://careers.soprasteria.se",
    programme: { name: "Accelerate 2027 (Tech)", url: "https://careers.soprasteria.se", note: "Graduate programme, open now" },
    pitch: "the Accelerate graduate programme",
    cities: ["Stockholm", "Göteborg"],
    verifiedAt: "2026-12-09",
  },
  {
    key: "tieto",
    name: "Tieto",
    canonicals: ["tieto", "tietoevry"],
    careersUrl: "https://careers.tieto.com",
    programme: { name: "Tieto graduate programme", url: "https://careers.tieto.com/early-careers-at-tieto" },
    pitch: "the Tech Consulting graduate programme",
    cities: ["Solna", "Göteborg"],
    verifiedAt: "2026-12-09",
  },
  {
    key: "capgemini",
    name: "Capgemini",
    canonicals: ["capgemini", "capgemini engineering sverige", "capgemini sverige"],
    careersUrl: "https://www.capgemini.com/se-en/careers/",
    programme: {
      name: "IgnITe graduate programme",
      url: "https://www.capgemini.com/se-en/careers/career-paths/students-and-graduates/ignite-graduate-program/",
    },
    pitch: "the IgnITe graduate programme",
    cities: ["Stockholm", "Göteborg", "Malmö"],
    verifiedAt: "2026-12-09",
  },
  {
    key: "academic-work",
    name: "Academic Work",
    canonicals: ["academic work", "academic work sweden"],
    careersUrl: "https://www.academicwork.se",
    pitch: "consulting roles for people early in their careers",
    cities: ["Stockholm", "Göteborg", "Malmö", "Uppsala"],
    verifiedAt: "2026-12-09",
  },
  {
    key: "knightec",
    name: "Knightec Group",
    canonicals: ["knightec", "semcon"],
    careersUrl: "https://career.knightecgroup.com",
    openApplicationUrl: "https://career.knightecgroup.com/connect",
    cities: ["Stockholm", "Göteborg", "Linköping"],
    verifiedAt: "2026-12-09",
  },
  {
    key: "nexer",
    name: "Nexer",
    canonicals: ["nexer"],
    careersUrl: "https://nexergroup.teamtailor.com",
    openApplicationUrl: "https://nexergroup.teamtailor.com/connect",
    verifiedAt: "2026-12-09",
  },
  {
    key: "b3",
    name: "B3 Consulting",
    canonicals: ["b3"],
    careersUrl: "https://bli.b3.se",
    cities: ["Stockholm", "Göteborg"],
    verifiedAt: "2026-12-09",
  },
  {
    key: "combitech",
    name: "Combitech",
    canonicals: ["combitech"],
    careersUrl: "https://www.combitech.se/karriar",
    programme: { name: "Talent programme", url: "https://www.combitech.se/karriar/studenter", note: "Defence work: many roles need clearance" },
    cities: ["Linköping", "Stockholm"],
    verifiedAt: "2026-12-09",
  },
  {
    key: "accenture",
    name: "Accenture",
    canonicals: ["accenture"],
    careersUrl: "https://www.accenture.com/se-en/careers",
    cities: ["Stockholm"],
    verifiedAt: "2026-12-09",
  },
  {
    key: "cgi",
    name: "CGI",
    canonicals: ["cgi"],
    careersUrl: "https://www.cgi.com/se/sv/karriar",
    verifiedAt: "2026-12-09",
  },
  {
    key: "sigma",
    name: "Sigma",
    canonicals: ["sigma", "sigma industry south", "sigma industry east north", "sigma industry west", "sigma technology"],
    careersUrl: "https://sigmatechnology.com/open-positions",
    verifiedAt: "2026-12-09",
  },
  {
    key: "etteplan",
    name: "Etteplan",
    canonicals: ["etteplan"],
    careersUrl: "https://www.etteplan.com/careers",
    openApplicationUrl: "https://www.etteplan.com/careers/open-positions/apply-now/?country=sweden",
    verifiedAt: "2026-12-09",
  },
  {
    key: "alten",
    name: "ALTEN",
    canonicals: ["alten"],
    careersUrl: "https://www.alten.se/en/career",
    contactEmail: "recruitment@alten.se",
    verifiedAt: "2026-12-09",
  },
  {
    key: "consid",
    name: "Consid",
    canonicals: ["consid"],
    careersUrl: "https://consid.com/sv/karriar",
    openApplicationUrl: "https://consid.com/sv/karriar",
    verifiedAt: "2026-12-09",
  },
  {
    key: "omegapoint",
    name: "Omegapoint",
    canonicals: ["omegapoint"],
    careersUrl: "https://omegapoint.teamtailor.com",
    openApplicationUrl: "https://omegapoint.teamtailor.com/connect",
    verifiedAt: "2026-12-09",
  },
  {
    key: "castra",
    name: "Castra",
    canonicals: ["castra"],
    careersUrl: "https://castra.teamtailor.com",
    openApplicationUrl: "https://castra.teamtailor.com/connect",
    verifiedAt: "2026-12-09",
  },
  {
    key: "prevas",
    name: "Prevas",
    canonicals: ["prevas", "prevas industrial innovation"],
    careersUrl: "https://prevas.teamtailor.com",
    openApplicationUrl: "https://prevas.teamtailor.com/connect",
    verifiedAt: "2026-12-09",
  },
  {
    key: "netlight",
    name: "Netlight",
    canonicals: ["netlight"],
    careersUrl: "https://jobs.lever.co/netlight",
    verifiedAt: "2026-12-09",
  },
  {
    key: "devoteam",
    name: "Devoteam",
    canonicals: ["devoteam"],
    careersUrl: "https://jobs.smartrecruiters.com/Devoteam",
    verifiedAt: "2026-12-09",
  },
  {
    key: "sylog",
    name: "Sylog",
    canonicals: ["sylog"],
    careersUrl: "https://sylog.teamtailor.com",
    openApplicationUrl: "https://sylog.teamtailor.com/connect",
    verifiedAt: "2026-12-09",
  },
  {
    key: "redpill-linpro",
    name: "Redpill Linpro",
    canonicals: ["redpill linpro"],
    careersUrl: "https://redpilllinpro.teamtailor.com",
    openApplicationUrl: "https://redpilllinpro.teamtailor.com/connect",
    verifiedAt: "2026-12-09",
  },
];

const BY_CANONICAL = new Map(CONSULTANCIES.flatMap((entry) => entry.canonicals.map((canonical) => [canonical, entry] as const)));

export const CONSULTANCY_CANONICALS: string[] = [...BY_CANONICAL.keys()];

export function consultancyForCanonical(canonical: string | null | undefined): Consultancy | undefined {
  return canonical ? BY_CANONICAL.get(canonical) : undefined;
}
