/**
 * Job portals worth the owner's time, grouped by country in priority order
 * (Sweden, Denmark, Norway, Finland, then English-friendly Europe and remote).
 * UI-only data, hand-checked. Search links carry only role keywords, a place and
 * an entry-level filter; never personal data.
 *
 * Dropped on purpose: public-sector portals that need the local language or
 * citizenship (FR/DE/CZ/BE/AT, Kuntarekry, Valtiolle), dead sites (Honeypot,
 * workinnorway.no, workinginsweden.se) and US-only boards.
 */
export type Portal = {
  name: string;
  url: string;
  /** A few words on why it's here. */
  note?: string;
  /** True when SweJobs already pulls this source in automatically. */
  inSweJobs?: boolean;
};

export type PortalGroup = {
  key: string;
  title: string;
  portals: Portal[];
};

export const PORTALS_VERIFIED_AT = "2026-12-09";

const ATS_SITES = [
  "job-boards.greenhouse.io",
  "boards.greenhouse.io",
  "jobs.lever.co",
  "jobs.ashbyhq.com",
  "apply.workable.com",
  "jobs.personio.de",
  "teamtailor.com",
];

const ROLE_TERMS = ['"software engineer"', '"software developer"', '"AI engineer"', '"forward deployed"'];
const LEVEL_TERMS = ["junior", "graduate", '"new grad"', '"entry level"'];

/** One Google search over the ATS sites companies post on, limited to the past week. */
export function atsGoogleSearchUrl(places: string[]): string {
  const sites = `(${ATS_SITES.map((site) => `site:${site}`).join(" OR ")})`;
  const roles = `(${ROLE_TERMS.join(" OR ")})`;
  const levels = `(${LEVEL_TERMS.join(" OR ")})`;
  const where = places.length ? ` (${places.join(" OR ")})` : "";
  const query = `${sites} ${roles} ${levels}${where}`;
  return `https://www.google.com/search?q=${encodeURIComponent(query)}&tbs=qdr:w`;
}

export const ATS_SEARCHES: { label: string; url: string }[] = [
  { label: "Sweden", url: atsGoogleSearchUrl(["Sweden", "Stockholm", "Gothenburg", "Malmö"]) },
  { label: "Denmark", url: atsGoogleSearchUrl(["Denmark", "Copenhagen", "Aarhus"]) },
  { label: "Norway", url: atsGoogleSearchUrl(["Norway", "Oslo", "Trondheim"]) },
  { label: "Finland", url: atsGoogleSearchUrl(["Finland", "Helsinki", "Espoo"]) },
  { label: "Remote Europe", url: atsGoogleSearchUrl(['"remote" Europe', "EMEA"]) },
];

function linkedinSearch(location: string): string {
  const params = new URLSearchParams({
    keywords: "junior software engineer",
    location,
    f_E: "1,2",
    f_TPR: "r604800",
  });
  return `https://www.linkedin.com/jobs/search/?${params.toString()}`;
}

export const PORTAL_GROUPS: PortalGroup[] = [
  {
    key: "se",
    title: "Sweden",
    portals: [
      { name: "Platsbanken", url: "https://arbetsformedlingen.se/platsbanken/annonser?q=junior%20developer", note: "National board", inSweJobs: true },
      { name: "The Hub", url: "https://thehub.io/jobs?countryCode=SE", note: "Nordic startups" },
      { name: "LinkedIn", url: linkedinSearch("Sweden"), note: "Entry level, past week" },
      { name: "Glassdoor", url: "https://www.glassdoor.com/Job/index.htm", note: "Salaries and reviews too" },
      { name: "JobTeaser (was Graduateland)", url: "https://www.jobteaser.com/en/job-offers", note: "Graduate roles" },
      { name: "Wellfound", url: "https://wellfound.com/location/sweden", note: "Startups" },
      { name: "Offentliga jobb", url: "https://www.offentligajobb.se/", note: "Public sector" },
      { name: "Work in Sweden", url: "https://sweden.se/work-business/working-in-sweden", note: "Permits and practical guides" },
    ],
  },
  {
    key: "dk",
    title: "Denmark",
    portals: [
      { name: "Jobindex", url: "https://www.jobindex.dk/jobsoegning?q=junior+developer", note: "Main Danish board" },
      { name: "The Hub", url: "https://thehub.io/jobs?countryCode=DK", note: "Danish startups" },
      { name: "LinkedIn", url: linkedinSearch("Denmark"), note: "Entry level, past week" },
      { name: "Jobnet", url: "https://jobnet.dk/", note: "National board" },
      { name: "Work in Denmark", url: "https://www.workindenmark.dk/", note: "English jobs and permits" },
    ],
  },
  {
    key: "no",
    title: "Norway",
    portals: [
      { name: "Finn.no", url: "https://www.finn.no/job/search?q=junior%20developer", note: "Main Norwegian board" },
      { name: "NAV Arbeidsplassen", url: "https://arbeidsplassen.nav.no/stillinger?q=junior%20developer", note: "National board" },
      { name: "The Hub", url: "https://thehub.io/jobs?countryCode=NO", note: "Norwegian startups" },
      { name: "LinkedIn", url: linkedinSearch("Norway"), note: "Entry level, past week" },
      { name: "Jobbnorge", url: "https://www.jobbnorge.no/", note: "Universities and public sector" },
    ],
  },
  {
    key: "fi",
    title: "Finland",
    portals: [
      { name: "Duunitori", url: "https://duunitori.fi/tyopaikat?haku=junior+developer", note: "Main Finnish board" },
      { name: "The Hub", url: "https://thehub.io/jobs?countryCode=FI", note: "Finnish startups" },
      { name: "LinkedIn", url: linkedinSearch("Finland"), note: "Entry level, past week" },
      { name: "Työmarkkinatori", url: "https://tyomarkkinatori.fi/en", note: "National board" },
      { name: "Work in Finland", url: "https://www.workinfinland.com/", note: "English jobs and permits" },
    ],
  },
  {
    key: "eu",
    title: "English-friendly Europe",
    portals: [
      { name: "Arbeitnow", url: "https://www.arbeitnow.com/?visa_sponsorship=true", note: "Filtered to visa sponsorship" },
      { name: "Relocate.me", url: "https://relocate.me/international-jobs", note: "Jobs with relocation" },
      { name: "Welcome to the Jungle", url: "https://www.welcometothejungle.com/en/jobs", note: "Now includes Otta" },
      { name: "Landing.jobs", url: "https://landing.jobs/jobs", note: "Tech, relocation-friendly" },
      { name: "WeAreDevelopers", url: "https://www.wearedevelopers.com/jobs", note: "Developer jobs" },
      { name: "EuroTechJobs", url: "https://www.eurotechjobs.com/", note: "Tech across Europe" },
      { name: "EURES", url: "https://eures.europa.eu/", note: "EU job mobility portal" },
      { name: "Euraxess", url: "https://euraxess.ec.europa.eu/jobs/search", note: "Research jobs" },
      { name: "Berlin Startup Jobs", url: "https://berlinstartupjobs.com/" },
      { name: "GermanTechJobs", url: "https://germantechjobs.de/" },
      { name: "English Jobs Germany", url: "https://englishjobs.de/" },
      { name: "SwissDevJobs", url: "https://swissdevjobs.ch/" },
      { name: "DevITjobs NL", url: "https://devitjobs.nl/" },
      { name: "IamExpat", url: "https://www.iamexpat.nl/career/jobs-netherlands", note: "Netherlands" },
      { name: "Together Abroad", url: "https://www.togetherabroad.nl/", note: "Netherlands, English-speaking jobs" },
      { name: "Europe Language Jobs", url: "https://www.europelanguagejobs.com/", note: "Jobs for English speakers across Europe" },
      { name: "Work in Estonia", url: "https://www.workinestonia.com/", note: "Estonia, easy relocation" },
      { name: "Escape the City", url: "https://www.escapethecity.org/", note: "Mission-driven and impact roles" },
      { name: "IND sponsor register", url: "https://ind.nl/en/public-register-recognised-sponsors", note: "Dutch employers that sponsor" },
      { name: "jobs.lu", url: "https://www.jobs.lu/", note: "Luxembourg" },
    ],
  },
  {
    key: "remote",
    title: "Remote and developer boards",
    portals: [
      { name: "arc.dev", url: "https://arc.dev/remote-jobs", note: "Remote developer jobs" },
      { name: "Built In", url: "https://builtin.com/jobs/remote", note: "Mostly US; remote filter" },
      { name: "Remotive", url: "https://remotive.com/remote-jobs/software-development" },
      { name: "We Work Remotely", url: "https://weworkremotely.com/categories/remote-programming-jobs" },
      { name: "Remote OK", url: "https://remoteok.com/remote-dev-jobs" },
      { name: "Himalayas", url: "https://himalayas.app/jobs" },
      { name: "YC Work at a Startup", url: "https://www.workatastartup.com/", note: "YC startups" },
      { name: "HN Who's hiring", url: "https://news.ycombinator.com/submitted?id=whoishiring", note: "Also under Outreach → Fresh", inSweJobs: true },
    ],
  },
  {
    key: "recruiters",
    title: "Recruiters with Nordic offices",
    portals: [
      { name: "Academic Work", url: "https://www.academicwork.se/", note: "Young professionals" },
      { name: "Experis", url: "https://www.experis.se/", note: "IT" },
      { name: "Michael Page", url: "https://www.michaelpage.se/" },
      { name: "Hays", url: "https://www.hays.se/" },
      { name: "Robert Half", url: "https://www.roberthalf.com/se/en/jobs" },
      { name: "Randstad", url: "https://www.randstad.se/" },
      { name: "Adecco", url: "https://www.adecco.se/" },
      { name: "Manpower", url: "https://www.manpower.se/" },
      { name: "Darwin Recruitment", url: "https://www.darwinrecruitment.com/", note: "Tech" },
      { name: "Undutchables", url: "https://www.undutchables.nl/", note: "Netherlands, international staff" },
    ],
  },
  {
    key: "discover",
    title: "Discover startups",
    portals: [
      { name: "Breakout List", url: "https://breakoutlist.com/", note: "Fast-growing startups" },
      { name: "Ramp vendors", url: "https://ramp.com/vendors", note: "What companies are buying" },
      { name: "a16z portfolio jobs", url: "https://jobs.a16z.com/" },
      { name: "Lenny's Jobs", url: "https://www.lennysjobs.com/" },
      { name: "Next Play", url: "https://nextplay.so/", note: "Startup jobs newsletter" },
    ],
  },
];
