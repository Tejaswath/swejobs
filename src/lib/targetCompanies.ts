/**
 * Companies the owner wants to work at: AI, climate and energy, food and farming, health,
 * security, space and quantum, robotics, sports and motorsport, and product companies, Nordics first. UI-only data,
 * hand-checked like consultancies.ts.
 *
 * `tracked` companies have a company feed in pipeline/config/company_feeds.yaml, so their jobs
 * come in on their own. The rest have no free official feed: Portals lists them under
 * "Check by hand". Swedish ones may still show up through JobTech.
 *
 * `canonicals` are `jobs.company_canonical` values (lower case, legal suffix removed).
 */
import { normalizeCompanyKey } from "@/lib/companyRegistry";
import type { KV } from "@/lib/exploreViewState";
import type { CountryCode } from "@/lib/jobCountry";

export type Sector =
  | "ai"
  | "climate_energy"
  | "food_agri"
  | "health"
  | "security"
  | "space_quantum"
  | "robotics"
  | "sports_motorsport"
  | "product";

export const SECTORS: { key: Sector; label: string }[] = [
  { key: "ai", label: "AI" },
  { key: "climate_energy", label: "Climate" },
  { key: "food_agri", label: "Food & farming" },
  { key: "health", label: "Health" },
  { key: "security", label: "Security" },
  { key: "space_quantum", label: "Space & quantum" },
  { key: "robotics", label: "Robotics" },
  { key: "sports_motorsport", label: "Sports" },
  { key: "product", label: "Product" },
];

export type TargetCompany = {
  key: string;
  name: string;
  canonicals: string[];
  sectors: Sector[];
  /** Where the Nordic office (or HQ) is; XX for companies outside the Nordics. */
  country: CountryCode;
  careersUrl: string;
  tracked: boolean;
};

export const TARGET_COMPANIES: TargetCompany[] = [
  { key: "legora", name: "Legora", canonicals: ["legora"], sectors: ["ai"], country: "SE", careersUrl: "https://jobs.ashbyhq.com/legora", tracked: true },
  { key: "lovable", name: "Lovable", canonicals: ["lovable"], sectors: ["ai"], country: "SE", careersUrl: "https://jobs.ashbyhq.com/lovable", tracked: true },
  { key: "corti", name: "Corti", canonicals: ["corti"], sectors: ["ai", "health"], country: "DK", careersUrl: "https://jobs.ashbyhq.com/corti", tracked: true },
  { key: "redpine", name: "Redpine", canonicals: ["redpine"], sectors: ["ai"], country: "SE", careersUrl: "https://jobs.ashbyhq.com/redpine", tracked: true },
  { key: "mistral", name: "Mistral AI", canonicals: ["mistral", "mistral ai"], sectors: ["ai"], country: "XX", careersUrl: "https://jobs.ashbyhq.com/mistral.ai", tracked: true },
  { key: "elevenlabs", name: "ElevenLabs", canonicals: ["elevenlabs"], sectors: ["ai"], country: "XX", careersUrl: "https://jobs.ashbyhq.com/elevenlabs", tracked: true },
  { key: "synthesia", name: "Synthesia", canonicals: ["synthesia"], sectors: ["ai"], country: "XX", careersUrl: "https://jobs.ashbyhq.com/synthesia", tracked: true },
  { key: "deepl", name: "DeepL", canonicals: ["deepl"], sectors: ["ai"], country: "XX", careersUrl: "https://jobs.ashbyhq.com/DeepL", tracked: true },
  { key: "langdock", name: "Langdock", canonicals: ["langdock"], sectors: ["ai"], country: "XX", careersUrl: "https://jobs.ashbyhq.com/langdock", tracked: true },
  { key: "n8n", name: "n8n", canonicals: ["n8n"], sectors: ["ai"], country: "XX", careersUrl: "https://jobs.ashbyhq.com/n8n", tracked: true },
  { key: "huggingface", name: "Hugging Face", canonicals: ["hugging face", "huggingface"], sectors: ["ai"], country: "XX", careersUrl: "https://apply.workable.com/huggingface", tracked: true },
  { key: "audif1", name: "Audi F1", canonicals: ["audi f1", "audi formula racing"], sectors: ["sports_motorsport"], country: "XX", careersUrl: "https://www.audif1.com/en/careers", tracked: true },
  { key: "verda", name: "Verda (DataCrunch)", canonicals: ["datacrunch", "verda", "verda datacrunch"], sectors: ["ai"], country: "FI", careersUrl: "https://verda.com/careers", tracked: true },
  { key: "cognite", name: "Cognite", canonicals: ["cognite"], sectors: ["ai"], country: "NO", careersUrl: "https://job-boards.greenhouse.io/cognite", tracked: true },
  { key: "relex", name: "RELEX Solutions", canonicals: ["relex", "relex solutions"], sectors: ["ai"], country: "FI", careersUrl: "https://job-boards.greenhouse.io/relex", tracked: true },
  { key: "strise", name: "Strise", canonicals: ["strise"], sectors: ["ai"], country: "NO", careersUrl: "https://apply.workable.com/strise", tracked: true },
  { key: "nvidia", name: "NVIDIA", canonicals: ["nvidia"], sectors: ["ai"], country: "SE", careersUrl: "https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite", tracked: true },
  { key: "tibber", name: "Tibber", canonicals: ["tibber"], sectors: ["climate_energy"], country: "SE", careersUrl: "https://jobs.tibber.com/jobs", tracked: true },
  { key: "stegra", name: "Stegra", canonicals: ["stegra"], sectors: ["climate_energy"], country: "SE", careersUrl: "https://stegra.teamtailor.com/jobs", tracked: true },
  { key: "vattenfall", name: "Vattenfall", canonicals: ["vattenfall"], sectors: ["climate_energy"], country: "SE", careersUrl: "https://careers.smartrecruiters.com/Vattenfall", tracked: true },
  { key: "ingrid", name: "Ingrid Capacity", canonicals: ["ingrid", "ingrid capacity"], sectors: ["climate_energy"], country: "SE", careersUrl: "https://ingridcapacity.teamtailor.com/jobs", tracked: true },
  { key: "monta", name: "Monta", canonicals: ["monta"], sectors: ["climate_energy"], country: "DK", careersUrl: "https://careers.monta.com/jobs", tracked: true },
  { key: "easee", name: "Easee", canonicals: ["easee"], sectors: ["climate_energy"], country: "NO", careersUrl: "https://easee.teamtailor.com/jobs", tracked: true },
  { key: "cactos", name: "Cactos", canonicals: ["cactos"], sectors: ["climate_energy"], country: "FI", careersUrl: "https://cactos.teamtailor.com/jobs", tracked: true },
  { key: "corpowerocean", name: "CorPower Ocean", canonicals: ["corpower ocean", "corpowerocean"], sectors: ["climate_energy"], country: "SE", careersUrl: "https://corpowerocean.teamtailor.com/jobs", tracked: true },
  { key: "epishine", name: "Epishine", canonicals: ["epishine"], sectors: ["climate_energy"], country: "SE", careersUrl: "https://epishine.teamtailor.com/jobs", tracked: true },
  { key: "doconomy", name: "Doconomy", canonicals: ["doconomy"], sectors: ["climate_energy"], country: "SE", careersUrl: "https://doconomy.teamtailor.com/jobs", tracked: true },
  { key: "flower", name: "Flower", canonicals: ["flower", "flower infrastructure technologies"], sectors: ["climate_energy"], country: "SE", careersUrl: "https://flower.teamtailor.com/jobs", tracked: true },
  { key: "tomra", name: "TOMRA", canonicals: ["tomra"], sectors: ["climate_energy"], country: "NO", careersUrl: "https://careers.smartrecruiters.com/tomra", tracked: true },
  { key: "polestar", name: "Polestar", canonicals: ["polestar", "polestar performance"], sectors: ["climate_energy"], country: "SE", careersUrl: "https://polestar.teamtailor.com/jobs", tracked: true },
  { key: "iceye", name: "ICEYE", canonicals: ["iceye"], sectors: ["space_quantum"], country: "FI", careersUrl: "https://jobs.ashbyhq.com/iceye", tracked: true },
  { key: "iqm", name: "IQM Quantum Computers", canonicals: ["iqm", "iqm finland", "iqm quantum computers"], sectors: ["space_quantum"], country: "FI", careersUrl: "https://iqm.teamtailor.com/jobs", tracked: true },
  { key: "neko_health", name: "Neko Health", canonicals: ["neko health"], sectors: ["health"], country: "SE", careersUrl: "https://jobs.ashbyhq.com/neko-health", tracked: true },
  { key: "tandem_health", name: "Tandem Health", canonicals: ["tandem health"], sectors: ["health"], country: "SE", careersUrl: "https://jobs.ashbyhq.com/tandem-health", tracked: true },
  { key: "platform24", name: "Platform24", canonicals: ["platform24"], sectors: ["health"], country: "SE", careersUrl: "https://careers.platform24.com/jobs", tracked: true },
  { key: "naturalcycles", name: "Natural Cycles", canonicals: ["natural cycles", "naturalcycles", "naturalcycles nordic"], sectors: ["health"], country: "SE", careersUrl: "https://naturalcycles.teamtailor.com/jobs", tracked: true },
  { key: "mentice", name: "Mentice", canonicals: ["mentice"], sectors: ["health"], country: "SE", careersUrl: "https://mentice.teamtailor.com/jobs", tracked: true },
  { key: "elekta", name: "Elekta", canonicals: ["elekta"], sectors: ["health"], country: "SE", careersUrl: "https://elekta.wd3.myworkdayjobs.com/Elekta_Careers", tracked: true },
  { key: "raysearch_laboratories", name: "RaySearch", canonicals: ["raysearch", "raysearch laboratories"], sectors: ["health"], country: "SE", careersUrl: "https://career.raysearchlabs.com/jobs", tracked: true },
  { key: "oura", name: "Oura", canonicals: ["oura", "oura health"], sectors: ["health"], country: "FI", careersUrl: "https://job-boards.greenhouse.io/oura", tracked: true },
  { key: "zenseact", name: "Zenseact", canonicals: ["zenseact"], sectors: ["robotics"], country: "SE", careersUrl: "https://career.zenseact.com/jobs", tracked: true },
  { key: "airpelago", name: "Airpelago", canonicals: ["airpelago"], sectors: ["robotics"], country: "SE", careersUrl: "https://airpelago.teamtailor.com/jobs", tracked: true },
  { key: "veo", name: "Veo", canonicals: ["veo", "veo technologies"], sectors: ["sports_motorsport"], country: "DK", careersUrl: "https://jobs.lever.co/veo", tracked: true },
  { key: "trackman", name: "Trackman", canonicals: ["trackman"], sectors: ["sports_motorsport"], country: "DK", careersUrl: "https://trackman.recruitee.com", tracked: true },
  { key: "spiideo", name: "Spiideo", canonicals: ["spiideo"], sectors: ["sports_motorsport"], country: "SE", careersUrl: "https://spiideo.teamtailor.com/jobs", tracked: true },
  { key: "spotify", name: "Spotify", canonicals: ["spotify"], sectors: ["product"], country: "SE", careersUrl: "https://jobs.lever.co/spotify", tracked: true },
  { key: "sanity", name: "Sanity", canonicals: ["sanity", "sanity io"], sectors: ["product"], country: "NO", careersUrl: "https://jobs.ashbyhq.com/sanity", tracked: true },
  { key: "reaktor", name: "Reaktor", canonicals: ["reaktor"], sectors: ["product"], country: "FI", careersUrl: "https://jobs.ashbyhq.com/reaktor", tracked: true },
  { key: "supercell", name: "Supercell", canonicals: ["supercell"], sectors: ["product"], country: "FI", careersUrl: "https://supercell.com/en/careers/", tracked: true },
  { key: "templafy", name: "Templafy", canonicals: ["templafy"], sectors: ["product"], country: "DK", careersUrl: "https://templafy.teamtailor.com/jobs", tracked: true },
  { key: "smartly", name: "Smartly.io", canonicals: ["smartly", "smartly io"], sectors: ["product"], country: "FI", careersUrl: "https://job-boards.greenhouse.io/smartlyio", tracked: true },
  { key: "kognity", name: "Kognity", canonicals: ["kognity"], sectors: ["product"], country: "SE", careersUrl: "https://jobs.ashbyhq.com/kognity", tracked: true },
  { key: "mentimeter", name: "Mentimeter", canonicals: ["mentimeter"], sectors: ["product"], country: "SE", careersUrl: "https://job-boards.greenhouse.io/mentimeter", tracked: true },
  { key: "truecaller", name: "Truecaller", canonicals: ["truecaller"], sectors: ["product"], country: "SE", careersUrl: "https://job-boards.greenhouse.io/truecaller", tracked: true },
  { key: "voi_technology", name: "Voi Technology", canonicals: ["voi", "voi technology"], sectors: ["product", "climate_energy"], country: "SE", careersUrl: "https://careers.voi.com/jobs", tracked: true },
  { key: "wolt", name: "Wolt", canonicals: ["wolt"], sectors: ["product"], country: "SE", careersUrl: "https://job-boards.greenhouse.io/wolt", tracked: true },
  { key: "neo4j", name: "Neo4j", canonicals: ["neo4j"], sectors: ["product"], country: "SE", careersUrl: "https://job-boards.greenhouse.io/neo4j", tracked: true },
  { key: "recorded_future", name: "Recorded Future", canonicals: ["recorded future"], sectors: ["product", "security"], country: "SE", careersUrl: "https://job-boards.greenhouse.io/recordedfuture", tracked: true },
  { key: "yubico", name: "Yubico", canonicals: ["yubico"], sectors: ["product", "security"], country: "SE", careersUrl: "https://job-boards.greenhouse.io/yubico", tracked: true },
  { key: "aira", name: "Aira", canonicals: ["aira", "aira group"], sectors: ["climate_energy"], country: "SE", careersUrl: "https://career.airahome.com/jobs", tracked: true },
  { key: "checkwatt", name: "Checkwatt", canonicals: ["checkwatt"], sectors: ["climate_energy"], country: "SE", careersUrl: "https://checkwatt.teamtailor.com/jobs", tracked: true },
  { key: "svea_solar", name: "Svea Solar", canonicals: ["svea solar"], sectors: ["climate_energy"], country: "SE", careersUrl: "https://sveasolar.teamtailor.com/jobs", tracked: true },
  { key: "climeon", name: "Climeon", canonicals: ["climeon"], sectors: ["climate_energy"], country: "SE", careersUrl: "https://climeon.teamtailor.com/jobs", tracked: true },
  { key: "oatly", name: "Oatly", canonicals: ["oatly"], sectors: ["food_agri"], country: "SE", careersUrl: "https://oatly.teamtailor.com/jobs", tracked: true },
  { key: "too_good_to_go", name: "Too Good To Go", canonicals: ["too good to go"], sectors: ["food_agri", "climate_energy"], country: "DK", careersUrl: "https://www.toogoodtogo.com/en/careers", tracked: true },
  { key: "karma", name: "Karma", canonicals: ["karma"], sectors: ["food_agri", "climate_energy"], country: "SE", careersUrl: "https://karma.life/careers", tracked: true },
  { key: "meela", name: "Meela", canonicals: ["meela", "meela health"], sectors: ["health"], country: "SE", careersUrl: "https://meelahealth.teamtailor.com/jobs", tracked: true },
  { key: "flow_neuroscience", name: "Flow Neuroscience", canonicals: ["flow neuroscience"], sectors: ["health"], country: "SE", careersUrl: "https://flowneuroscience.teamtailor.com/jobs", tracked: true },
  { key: "zymego", name: "Zymego", canonicals: ["zymego"], sectors: ["health"], country: "SE", careersUrl: "https://zymego.teamtailor.com/jobs", tracked: true },
  { key: "detectify", name: "Detectify", canonicals: ["detectify"], sectors: ["security"], country: "SE", careersUrl: "https://detectify.teamtailor.com/jobs", tracked: true },
  { key: "endra", name: "Endra", canonicals: ["endra"], sectors: ["climate_energy", "ai"], country: "SE", careersUrl: "https://jobs.ashbyhq.com/endra", tracked: true },
  { key: "bluefors", name: "Bluefors", canonicals: ["bluefors"], sectors: ["space_quantum"], country: "FI", careersUrl: "https://bluefors.teamtailor.com/jobs", tracked: true },
  { key: "aiforia", name: "Aiforia", canonicals: ["aiforia", "aiforia technologies"], sectors: ["health", "ai"], country: "FI", careersUrl: "https://careers.aiforia.com/jobs", tracked: true },
  { key: "modulai", name: "Modulai", canonicals: ["modulai"], sectors: ["ai"], country: "SE", careersUrl: "https://modulai.teamtailor.com/jobs", tracked: true },
  { key: "ai_sweden", name: "AI Sweden", canonicals: ["ai sweden"], sectors: ["ai"], country: "SE", careersUrl: "https://aisweden.teamtailor.com/jobs", tracked: true },
  { key: "kry", name: "Kry", canonicals: ["kry", "kry international"], sectors: ["health"], country: "SE", careersUrl: "https://kry-1719827697.teamtailor.com/jobs", tracked: true },
  { key: "scania", name: "Scania", canonicals: ["scania", "scania cv"], sectors: ["robotics"], country: "SE", careersUrl: "https://jobs.scania.com/", tracked: true },
  { key: "volvo_group", name: "Volvo Group", canonicals: ["volvo group", "ab volvo"], sectors: ["robotics"], country: "SE", careersUrl: "https://jobs.volvogroup.com/", tracked: true },
  { key: "sportradar", name: "Sportradar", canonicals: ["sportradar"], sectors: ["sports_motorsport"], country: "XX", careersUrl: "https://jobs.smartrecruiters.com/Sportradar", tracked: true },
  { key: "hoxhunt", name: "Hoxhunt", canonicals: ["hoxhunt"], sectors: ["security"], country: "FI", careersUrl: "https://jobs.ashbyhq.com/hoxhunt", tracked: true },
  { key: "simucube", name: "Simucube", canonicals: ["simucube", "granite devices"], sectors: ["sports_motorsport"], country: "FI", careersUrl: "https://simucube.teamtailor.com/jobs", tracked: true },
  { key: "normative", name: "Normative", canonicals: ["normative"], sectors: ["climate_energy"], country: "SE", careersUrl: "https://normative.teamtailor.com/jobs", tracked: false },
  { key: "truesec", name: "Truesec", canonicals: ["truesec"], sectors: ["security"], country: "SE", careersUrl: "https://www.truesec.com/jobs", tracked: false },
  { key: "zenniz", name: "Zenniz", canonicals: ["zenniz"], sectors: ["sports_motorsport"], country: "SE", careersUrl: "https://www.zenniz.com/careers", tracked: false },
  { key: "sportai", name: "SportAI", canonicals: ["sportai"], sectors: ["sports_motorsport", "ai"], country: "NO", careersUrl: "https://sportai.com/about-us", tracked: false },
  { key: "mindler", name: "Mindler", canonicals: ["mindler"], sectors: ["health"], country: "SE", careersUrl: "https://mindler.teamtailor.com/jobs", tracked: false },
  { key: "swegreen", name: "Swegreen", canonicals: ["swegreen"], sectors: ["food_agri"], country: "SE", careersUrl: "https://www.swegreen.com/", tracked: false },
  { key: "gronska", name: "Grönska", canonicals: ["gronska", "grönska", "grönska stadsodling"], sectors: ["food_agri"], country: "SE", careersUrl: "https://www.gronska.se/", tracked: false },
  { key: "blueair", name: "Blueair", canonicals: ["blueair"], sectors: ["climate_energy", "health"], country: "SE", careersUrl: "https://www.blueair.com/", tracked: false },
  { key: "camfil", name: "Camfil", canonicals: ["camfil"], sectors: ["climate_energy", "health"], country: "SE", careersUrl: "https://www.camfil.com/", tracked: false },
  { key: "senseair", name: "Senseair", canonicals: ["senseair"], sectors: ["climate_energy"], country: "SE", careersUrl: "https://senseair.com/career/", tracked: false },
  { key: "outpost24", name: "Outpost24", canonicals: ["outpost24"], sectors: ["security"], country: "SE", careersUrl: "https://outpost24.com/", tracked: false },
  { key: "withsecure", name: "WithSecure", canonicals: ["withsecure"], sectors: ["security"], country: "FI", careersUrl: "https://www.withsecure.com/", tracked: false },
  { key: "einride", name: "Einride", canonicals: ["einride"], sectors: ["robotics", "climate_energy"], country: "SE", careersUrl: "https://careers.einride.tech", tracked: false },
  { key: "koenigsegg", name: "Koenigsegg", canonicals: ["koenigsegg"], sectors: ["sports_motorsport"], country: "SE", careersUrl: "https://www.koenigsegg.com/careers", tracked: false },
  { key: "cyan_racing", name: "Cyan Racing", canonicals: ["cyan racing"], sectors: ["sports_motorsport"], country: "SE", careersUrl: "https://www.cyanracing.com/", tracked: false },
  { key: "mercedes_f1", name: "Mercedes-AMG F1", canonicals: ["mercedes amg f1", "mercedes amg petronas"], sectors: ["sports_motorsport"], country: "XX", careersUrl: "https://www.mercedesamgf1.com/careers", tracked: false },
  { key: "red_bull_racing", name: "Red Bull Racing", canonicals: ["red bull racing", "red bull powertrains"], sectors: ["sports_motorsport"], country: "XX", careersUrl: "https://careers.redbullracing.com/", tracked: false },
  { key: "mclaren", name: "McLaren", canonicals: ["mclaren", "mclaren racing"], sectors: ["sports_motorsport"], country: "XX", careersUrl: "https://careers.mclaren.com/", tracked: false },
  { key: "williams_f1", name: "Williams Racing", canonicals: ["williams racing", "williams grand prix engineering"], sectors: ["sports_motorsport"], country: "XX", careersUrl: "https://careers.williamsf1.com/", tracked: false },
  { key: "aston_martin_f1", name: "Aston Martin F1", canonicals: ["aston martin f1", "aston martin aramco"], sectors: ["sports_motorsport"], country: "XX", careersUrl: "https://www.astonmartinf1.com/en-GB/careers", tracked: false },
  { key: "haas_f1", name: "Haas F1", canonicals: ["haas f1"], sectors: ["sports_motorsport"], country: "XX", careersUrl: "https://www.haasf1team.com/work-with-us", tracked: false },
  { key: "racing_bulls", name: "Racing Bulls", canonicals: ["racing bulls", "visa cash app rb"], sectors: ["sports_motorsport"], country: "XX", careersUrl: "https://www.visacashapprb.com/int-en/careers", tracked: false },
  { key: "ohlins", name: "Öhlins Racing", canonicals: ["ohlins", "öhlins racing"], sectors: ["sports_motorsport"], country: "SE", careersUrl: "https://www.ohlins.com/", tracked: false },
  { key: "sectra", name: "Sectra", canonicals: ["sectra"], sectors: ["health"], country: "SE", careersUrl: "https://www.sectra.com/", tracked: false },
  { key: "yazen", name: "Yazen Health", canonicals: ["yazen", "yazen health"], sectors: ["health"], country: "SE", careersUrl: "https://www.yazen.com/", tracked: false },
  { key: "candela", name: "Candela", canonicals: ["candela"], sectors: ["climate_energy"], country: "SE", careersUrl: "https://candela.com/careers/", tracked: false },
  { key: "heart_aerospace", name: "Heart Aerospace", canonicals: ["heart aerospace"], sectors: ["climate_energy", "space_quantum"], country: "SE", careersUrl: "https://www.heartaerospace.com/careers", tracked: false },
  { key: "exeger", name: "Exeger", canonicals: ["exeger"], sectors: ["climate_energy"], country: "SE", careersUrl: "https://www.exeger.com/join-us/job-openings/", tracked: false },
  { key: "greenely", name: "Greenely", canonicals: ["greenely"], sectors: ["climate_energy"], country: "SE", careersUrl: "https://greenely.teamtailor.com/jobs", tracked: true },
  { key: "depict", name: "Depict.ai", canonicals: ["depict", "depict ai"], sectors: ["ai"], country: "SE", careersUrl: "https://www.depict.ai/", tracked: false },
  { key: "mavenoid", name: "Mavenoid", canonicals: ["mavenoid"], sectors: ["ai"], country: "SE", careersUrl: "https://www.mavenoid.com/en/careers", tracked: false },
  { key: "epidemic_sound", name: "Epidemic Sound", canonicals: ["epidemic sound"], sectors: ["product"], country: "SE", careersUrl: "https://www.epidemicsound.com/careers/", tracked: false },
  { key: "electricity_maps", name: "Electricity Maps", canonicals: ["electricity maps"], sectors: ["climate_energy"], country: "DK", careersUrl: "https://www.electricitymaps.com/company", tracked: false },
  { key: "universal_robots", name: "Universal Robots", canonicals: ["universal robots"], sectors: ["robotics"], country: "DK", careersUrl: "https://jobs.teradyne.com/Universal-Robots/", tracked: true },
  { key: "spirii", name: "Spirii", canonicals: ["spirii"], sectors: ["climate_energy"], country: "DK", careersUrl: "https://www.spirii.com/en", tracked: false },
  { key: "airthings", name: "Airthings", canonicals: ["airthings"], sectors: ["climate_energy", "health"], country: "NO", careersUrl: "https://www.airthings.com/company/careers", tracked: false },
  { key: "kahoot", name: "Kahoot!", canonicals: ["kahoot"], sectors: ["product"], country: "NO", careersUrl: "https://kahoot.com/", tracked: false },
  { key: "otovo", name: "Otovo", canonicals: ["otovo"], sectors: ["climate_energy"], country: "NO", careersUrl: "https://otovo.recruitee.com", tracked: true },
  { key: "aiven", name: "Aiven", canonicals: ["aiven"], sectors: ["product"], country: "FI", careersUrl: "https://aiven.io/careers", tracked: false },
  { key: "varjo", name: "Varjo", canonicals: ["varjo"], sectors: ["product"], country: "FI", careersUrl: "https://varjo.com/", tracked: false },
  { key: "futurice", name: "Futurice", canonicals: ["futurice"], sectors: ["product"], country: "FI", careersUrl: "https://www.futurice.com/careers", tracked: false },
  { key: "kempower", name: "Kempower", canonicals: ["kempower"], sectors: ["climate_energy"], country: "FI", careersUrl: "https://kempower.com/careers", tracked: false },
  { key: "solar_foods", name: "Solar Foods", canonicals: ["solar foods"], sectors: ["climate_energy"], country: "FI", careersUrl: "https://solarfoods.com/careers/", tracked: false },
  { key: "enifer", name: "Enifer", canonicals: ["enifer"], sectors: ["climate_energy"], country: "FI", careersUrl: "https://enifer.com/", tracked: false },
  { key: "steady_energy", name: "Steady Energy", canonicals: ["steady energy"], sectors: ["climate_energy"], country: "FI", careersUrl: "https://www.steadyenergy.com/", tracked: false },
  { key: "wartsila", name: "Wärtsilä", canonicals: ["wartsila", "wärtsilä"], sectors: ["climate_energy"], country: "FI", careersUrl: "https://www.wartsila.com/careers", tracked: false },
  { key: "suunto", name: "Suunto", canonicals: ["suunto"], sectors: ["sports_motorsport"], country: "FI", careersUrl: "https://www.suunto.com/careers", tracked: false },
  { key: "polar", name: "Polar", canonicals: ["polar"], sectors: ["sports_motorsport", "health"], country: "FI", careersUrl: "https://www.polar.com/", tracked: false },
  { key: "onex", name: "1X Technologies", canonicals: ["1x technologies", "onex"], sectors: ["robotics", "ai"], country: "XX", careersUrl: "https://www.1x.tech/careers", tracked: false },
  { key: "semiqon", name: "SemiQon", canonicals: ["semiqon"], sectors: ["space_quantum"], country: "FI", careersUrl: "https://semiqon.jobs.personio.de/", tracked: true },
];

const BY_CANONICAL = new Map<string, TargetCompany>();
for (const company of TARGET_COMPANIES) {
  for (const canonical of company.canonicals) BY_CANONICAL.set(canonical, company);
}

/**
 * The target company behind a job row, or null. Matches the whole company key, or a longer
 * legal name that starts with it ("naturalcycles nordic" is Natural Cycles).
 */
export function targetCompanyFor(row: { company_canonical?: unknown; employer_name?: unknown }): TargetCompany | null {
  const key = normalizeCompanyKey(String(row.company_canonical || row.employer_name || ""));
  if (!key) return null;
  const words = key.split(" ");
  for (let length = words.length; length > 0; length -= 1) {
    const match = BY_CANONICAL.get(words.slice(0, length).join(" "));
    if (match) return match;
  }
  return null;
}

/**
 * Domains read from a job's title, so ads from employers we don't track still get a topic.
 * Whole words only (\p{L} boundaries); Swedish stems allow compounds ("energibolag").
 * Titles only: list queries don't load descriptions (egress budget).
 */
const TITLE_SECTOR_TERMS: [Sector, string[]][] = [
  ["climate_energy", [
    "climate", "klimat\\p{L}*", "cleantech", "emissions?", "utsläpp\\p{L}*", "carbon", "koldioxid\\p{L}*", "renewables?",
    "förnybar\\p{L}*", "solar", "sol(?:energi|cell|panel)\\p{L}*", "wind (?:power|energy)", "vindkraft\\p{L}*", "batter(?:y|ies)",
    "batteri\\p{L}*", "energy", "energi\\p{L}*", "power grid", "smart grid", "elnät\\p{L}*", "heat pumps?", "värmepump\\p{L}*",
    "district heating", "fjärrvärme\\p{L}*", "hydrogen", "vätgas\\p{L}*", "ev charging", "electrification", "elektrifiering\\p{L}*",
    "pollution", "air quality", "luftkvalitet\\p{L}*", "sustainability", "hållbarhet\\p{L}*", "recycling", "återvinning\\p{L}*",
  ]],
  ["food_agri", [
    "food", "foodtech", "livsmedel\\p{L}*", "agriculture", "agritech", "agtech", "farming", "jordbruk\\p{L}*", "lantbruk\\p{L}*",
    "odling\\p{L}*", "hydroponic\\p{L}*", "vertical farm\\p{L}*", "aquaculture", "vattenbruk", "food waste", "matsvinn",
  ]],
  ["health", [
    "health", "healthcare", "healthtech", "hälsa", "hälso\\p{L}*", "sjukvård\\p{L}*", "vård\\p{L}*", "medical", "medicinsk\\p{L}*",
    "medtech", "clinical", "klinisk\\p{L}*", "patients?", "mental health", "psykisk\\p{L}*", "therapy", "terapi\\p{L}*",
  ]],
  ["sports_motorsport", [
    "sports?", "idrott\\p{L}*", "tennis", "padel", "golf", "football", "fotboll\\p{L}*", "motorsport\\p{L}*", "formula (?:1|one|e)",
    "f1", "racing", "athletes?", "fitness",
  ]],
  ["security", [
    "security", "cybersecurity", "cyber", "\\p{L}*säkerhet\\p{L}*", "infosec", "appsec", "devsecops", "penetration test\\p{L}*",
    "pentest\\p{L}*", "red team\\p{L}*", "threat", "soc analyst", "ai safety",
  ]],
];

const TITLE_SECTOR_PATTERNS: [Sector, RegExp][] = TITLE_SECTOR_TERMS.map(([sector, terms]) => [
  sector,
  new RegExp(`(?<![\\p{L}\\p{N}])(?:${terms.join("|")})(?![\\p{L}\\p{N}])`, "iu"),
]);

type SectorRow = { company_canonical?: unknown; employer_name?: unknown; headline?: unknown; headline_en?: unknown };

/** The job's topics: its employer's sectors first, then any read from the title. */
export function jobSectors(row: SectorRow): Sector[] {
  const sectors: Sector[] = [...(targetCompanyFor(row)?.sectors ?? [])];
  const title = `${String(row.headline ?? "")} ${String(row.headline_en ?? "")}`;
  for (const [sector, pattern] of TITLE_SECTOR_PATTERNS) {
    if (!sectors.includes(sector) && pattern.test(title)) sectors.push(sector);
  }
  return sectors;
}

export function sectorLabel(sector: Sector): string {
  return SECTORS.find((item) => item.key === sector)?.label ?? sector;
}

const COUNTRY_ORDER: Record<CountryCode, number> = { SE: 0, DK: 1, NO: 2, FI: 3, XX: 4 };

/** Companies without a feed, Sweden first, then by name. */
export function handCheckCompanies(): TargetCompany[] {
  return TARGET_COMPANIES.filter((company) => !company.tracked).sort(
    (a, b) => COUNTRY_ORDER[a.country] - COUNTRY_ORDER[b.country] || a.name.localeCompare(b.name),
  );
}

/** Explore's company filter: only target companies, and optionally only some sectors. */
export type CompanyScope = { mine: boolean; sectors: Sector[] };

export const EMPTY_SCOPE: CompanyScope = { mine: false, sectors: [] };

const SCOPE_KEY = "swejobs.explore.companies.v1";
const SECTOR_KEYS = new Set<string>(SECTORS.map((sector) => sector.key));

/**
 * "My companies" keeps only target companies. A topic keeps ads whose employer or title is in
 * that domain, so it also finds JobTech ads from employers we don't track.
 */
export function passesCompanyScope(row: SectorRow, scope: CompanyScope): boolean {
  if (!scope.mine && !scope.sectors.length) return true;
  if (scope.mine && !targetCompanyFor(row)) return false;
  return !scope.sectors.length || jobSectors(row).some((sector) => scope.sectors.includes(sector));
}

export function loadCompanyScope(storage: KV): CompanyScope {
  try {
    const parsed = JSON.parse(storage.getItem(SCOPE_KEY) ?? "null") as { mine?: unknown; sectors?: unknown } | null;
    if (parsed && typeof parsed === "object") {
      const sectors = Array.isArray(parsed.sectors)
        ? parsed.sectors.filter((value): value is Sector => typeof value === "string" && SECTOR_KEYS.has(value))
        : [];
      return { mine: parsed.mine === true, sectors };
    }
  } catch {
    // fall through to the default
  }
  return { ...EMPTY_SCOPE, sectors: [] };
}

export function saveCompanyScope(storage: KV, scope: CompanyScope): void {
  storage.setItem(SCOPE_KEY, JSON.stringify(scope));
}
