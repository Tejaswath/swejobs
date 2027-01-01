from __future__ import annotations

from datetime import UTC, datetime
import html
import re
from dataclasses import dataclass
from typing import Any

from .ad_facts import normalize_ad_text
from .target_profile import TargetProfile


ROLE_PATTERNS: dict[str, tuple[str, ...]] = {
    "full_stack": (
        r"\bfull[- ]?stack\b",
        r"\bfullstack\b",
        r"\bfullstackutvecklare\b",
    ),
    "software_engineering": (
        r"\bsoftware engineer\b",
        r"\bsoftware developer\b",
        r"\bapplication engineer\b",
        r"\bapplication developer\b",
        r"\bapplikationsutvecklare\b",
        r"\bsystemutvecklare\b",
        r"\bmjukvaruutvecklare\b",
        r"\bembedded\b",
        r"\bembeddedutvecklare\b",
        r"\bfirmware\b",
        r"\binbyggda? (?:system|mjukvar\w*)\b",
        r"\b(?:java|python|c#|c\+\+|golang|go|rust|php|kotlin|scala|ruby|dotnet|node|webb?|app)-?utvecklare\b",
        r"\.net-?utvecklare\b",
        r"\butvecklare inom (?:embedded|mjukvara|java|\.net|c\+\+|c#|python|webb?|backend|frontend|inbyggda)\b",
    ),
    "backend": (
        r"\bbackend\b",
        r"\bback-end\b",
        r"\bbackendutvecklare\b",
        r"\bjava\b",
        r"\bpython\b",
        r"\bnode\b",
        r"\bapi\b",
        r"\bmicroservice",
        r"\bserver-side\b",
    ),
    "frontend": (
        r"\bfrontend\b",
        r"\bfront-end\b",
        r"\bfrontendutvecklare\b",
        r"\bfront end developer\b",
        r"\breact\b",
        r"\bvue\b",
        r"\bangular\b",
        r"\btypescript\b",
    ),
    "mobile": (
        r"\bandroid\b",
        r"\bios\b",
        r"\bkotlin\b",
        r"\bswift\b",
        r"\bmobile engineer\b",
        r"\bmobile developer\b",
        r"\breact native\b",
    ),
    "security": (
        r"\bsecurity engineer\b",
        r"\bcyber\b",
        r"\binformation security\b",
        r"\bsystems[äa]kerhet\w*\b",
        r"\biam\b",
        r"\bappsec\b",
        r"\bdevsecops\b",
    ),
    "ai_ml": (
        r"\bmachine learning\b",
        r"\bml engineer\b",
        r"\bai engineer\b",
        r"\bartificial intelligence\b",
        r"\bmlops\b",
        r"\bllm\b",
        r"\bcomputer vision\b",
        r"\bdeep learning\b",
        r"\bnlp\b",
        r"\bdata scientists?\b",
        r"\bmaskininlärning\w*",
        r"\bdatorseende\b",
        r"\bai-ingenjör\w*",
        r"\bforward[- ]deployed\b",
        r"\bapplied ai\b",
        r"\bai (?:developer|utvecklare)\b",
        r"\bai-utvecklare\b",
        r"\bagent(?:ic)? engineer\b",
    ),
    "data_engineering": (
        r"\bdata engineer\b",
        r"\bdata platform\b",
        r"\banalytics engineer\b",
        r"\betl\b",
        r"\bspark\b",
        r"\bdbt\b",
        r"\bdata warehouse\b",
        r"\bbig data\b",
    ),
    "devops_platform": (
        r"\bdevops\b",
        r"\bsre\b",
        r"\bplatform engineer\b",
        r"\bcloud engineer\b",
        r"\bsite reliability\b",
        r"\bkubernetes\b",
        r"\bterraform\b",
    ),
    "qa_test": (
        r"\bqa\b",
        r"\btest engineer\b",
        r"\btestledare\b",
        r"\bautomation test\b",
        r"\btest automation\b",
        r"\btestautomatis\w*",
        r"\btestare\b",
        r"\bsdet\b",
        r"\bquality assurance\b",
        # Swedish occupation labels are compounds: Systemtestare/Funktionstestare, Mjukvarutestare.
        r"\b(?:system|funktions|mjukvaru|programvaru|spel|app)testare\b",
        r"\btestutvecklare\b",
        r"\btestingenjör\w*",
        r"\bsystem testers?\b",
        r"\bverification engineers?\b",
        r"\btest (?:&|and|och) verification\b",
        r"\bverifieringsingenjör\w*",
    ),
}

SOFTWARE_GENERIC_FALLBACK_PATTERNS: tuple[str, ...] = (
    r"\bsoftware engineer\b",
    r"\bsoftware developer\b",
    r"\bsoftware (?:engineering|development) (?:intern|trainee|graduate)",
    r"\bapplication engineer\b",
    r"\bsystemutvecklare\b",
    r"\bmjukvaruutvecklare\b",
)

GENERIC_ENGINEERING_TITLE_PATTERNS: tuple[str, ...] = (
    r"\bengineer\b",
    r"\bdeveloper\b",
    r"\butvecklare\b",
    # University titles on Varbi: they count only when the ad text shows software or AI work.
    r"\bforskningsingenj[oö]r\w*",
    r"\bprogrammerare\b",
)

CLINICAL_DBT_TITLE_PATTERNS: tuple[str, ...] = (
    r"\bdbt[- ]?behandlare\b",
    r"\bdialektisk beteendeterapi\b",
)

AMBIGUOUS_ENGINEERING_TITLE_PATTERNS: tuple[str, ...] = (
    r"\b(?<!test )automation(?:\s+\w+){0,2}\s+engineer\b",
    r"\bautomations?ingenj[oö]r\b",
    r"\bscada\b.*\b(?:engineer|integrator|integrat[oö]r|specialist|ingenj[oö]r)\b",
    r"\b(?:engineer|integrator|integrat[oö]r|specialist|ingenj[oö]r)\b.*\bscada\b",
    r"\bsystems?(?:\s+\w+){0,2}\s+engineer\b",
    r"\bsystemingenj[oö]r\b",
)

GRAD_PROGRAM_PATTERNS: tuple[str, ...] = (
    r"\bgraduate\b",
    r"\bnew grad\b",
    r"\bearly career\b",
    r"\byoung talent\b",
    r"\bnyexaminerad\b",
    r"\bnyutexaminerad\w*\b",
    r"\brecent graduates?\b",
    r"\bentry level\b",
)

TRAINEE_PROGRAM_PATTERNS: tuple[str, ...] = (
    r"\btrainee\b",
    r"\btraineeprogram\b",
    r"\btrainee program\b",
    r"\bacademy program\b",
    r"\bfuture talent\b",
)

JUNIOR_PATTERNS: tuple[str, ...] = (
    r"\bjunior\b",
    r"\bjuniora?\b",
    r"\bentry[- ]?level\b",
    r"\bassociate\b",
    r"\bnyexaminerad\b",
    r"\bnyutexaminerad\w*\b",
    r"\bintern\b",
    r"\bnew grad\b",
    r"\bfirst job\b",
    r"\bförsta jobb\w*\b",
)

# Jobs only for people still enrolled at a university. The owner has graduated, so these are hidden.
STUDENT_ONLY_TITLE_PATTERNS: tuple[str, ...] = (
    r"\bstudent assistants?\b",
    r"\bworking students?\b",
    r"\bwerkstudent\w*",
    r"\bstudent jobs?\b",
    r"\bstudentmedarbetare\b",
    r"\bstudentjobb\w*",
    r"\bstudentassistent\w*",
    r"\b(?:final|penultimate)[- ]year\b",
)
STUDENT_ONLY_TEXT_PATTERNS: tuple[str, ...] = (
    r"\bmust be (?:a )?(?:currently )?(?:enrolled|registered)\b",
    r"\bcurrently enrolled (?:in|at)\b",
    r"\bmust (?:still )?be (?:a )?student\b",
    r"\bduring (?:your|the) studies\b",
    r"\bvid sidan av (?:dina )?studier\w*",
)
GRADUATES_WELCOME_PATTERNS: tuple[str, ...] = (
    r"\brecent(?:ly)? graduat\w*",
    r"\bnyexaminerad\w*",
    r"\bnyutexaminerad\w*",
    r"\bgraduated within\b",
)
INTERNSHIP_TITLE_PATTERNS: tuple[str, ...] = (
    r"\bintern\b",
    r"\binterns\b",
    r"\binternships?\b",
    r"\bpraktik\w*",
    r"\bsommarjobb\w*",
    r"\bsummer (?:job|worker)s?\b",
)

# "No experience needed" in the ad text: years_required_min becomes 0.
NO_EXPERIENCE_PATTERNS: tuple[str, ...] = (
    r"\bno (?:prior |previous |professional )?(?:work )?experience (?:is )?(?:required|needed|necessary)\b",
    r"\bno experience required\b",
    r"\bingen (?:tidigare )?(?:arbetslivs)?erfarenhet (?:krävs|behövs|är nödvändig)\b",
    r"\berfarenhet (?:är )?inte (?:ett )?krav\b",
)

MID_PATTERNS: tuple[str, ...] = (
    r"\bmid[- ]level\b",
    r"\bintermediate\b",
)

# Seniority words in the TITLE. Words like "lead", "expert" and "erfarna" also appear in junior ads' text
# ("learn from experienced engineers"; "erfarenhet av Java" just means "experience with Java").
SENIOR_PATTERNS: tuple[str, ...] = (
    r"\bsenior\b",
    r"\bsr\.?\b",
    r"\blead\b",
    r"\bprincipal\b",
    r"\bstaff engineer\b",
    r"\bstaff (?:[\w-]+ ){1,2}(?:engineer|developer|scientist)\b",
    r"\barchitect\b",
    r"\bexperienced\b",
    r"\bexpert\b",
    r"\bseasoned\b",
    r"\bmanager\b",
    r"\bhead of\b",
    r"\bchief\b",
    r"\berfaren\b",
    r"\berfarna\b",
    r"\berfaret\b",
    r"\bflerårig\b",
    r"\bfleråriga\b",
    r"\bflerarig\b",
    r"\bflerariga\b",
    r"\bgedigen erfarenhet\b",
)

# Seniority in the ad TEXT: only explicit asks for a senior person or long experience.
SENIOR_TEXT_PATTERNS: tuple[str, ...] = (
    r"\b(?:a|an|as|som) senior\b",
    r"\bsenior (?:software |backend |frontend |full[- ]?stack |data |cloud )?(?:engineer|developer|utvecklare|level|role|position|profile|profil)\b",
    r"\bflerårig erfarenhet\b",
    r"\bgedigen erfarenhet\b",
    r"\blång erfarenhet\b",
    r"\bextensive (?:professional )?experience\b",
    r"\bmany years of (?:professional )?experience\b",
)

CONSULTANCY_PATTERNS: tuple[str, ...] = (
    r"\bconsulting\b",
    r"\bkonsult\b",
    r"\bkonsultuppdrag\b",
    r"\brecruitment\b",
    r"\brekrytering\b",
    r"\bstaffing\b",
    r"\bbemanning\b",
    r"\binterim\b",
    r"\bfor our client\b",
    r"\bför vår kund\b",
)

STAFFING_IDENTITY_PATTERNS: tuple[str, ...] = (
    r"\brecruit(?:er|ment)?\b",
    r"\bstaffing\b",
    r"\bbemanning\b",
    r"\bconsult(?:ing|ancy)?\b",
    r"\bkonsult\b",
)

SWEDISH_REQUIRED_PATTERNS: tuple[str, ...] = (
    r"\bfluent swedish\b",
    r"\bfluent in swedish\b",
    r"\bfluency in swedish\b",
    r"\bproficien(?:cy|t) in swedish\b",
    r"\bswedish (is )?required\b",
    r"\bswedish language skills (are )?required\b",
    r"\bwritten and spoken swedish\b",
    # "fluent communication skills in Swedish", "fluent in both English and Swedish", unless the sentence calls it a plus.
    r"\b(?:fluent|fluency|excellent|strong|good)\b[^.;\n]{0,45}\bin (?:both )?(?:english (?:and|&) )?swedish\b"
    r"(?![^.;\n]{0,60}\b(?:plus|merit\w*|advantage\w*|bonus|beneficial|preferred|desirable|nice|not required)\b)",
    r"\b(?:english and swedish|swedish and english)\b[^.;\n]{0,20}\brequired\b",
    r"\bnative swedish\b",
    r"\brequired language[: ]+swedish\b",
    r"\bsvenska (i tal och skrift|krävs|är ett krav)\b",
    r"\bsvenska språkkunskaper krävs\b",
    r"\bkrav[: ]+svenska\b",
    r"\bgoda kunskaper i svenska\b",
    r"\bgod svenska i tal och skrift\b",
    r"\bflytande svenska\b",
    r"\bmåste tala svenska\b",
)

_AND_ENGLISH = r"(?:both )?(?:english (?:and|&) )?"
_IS_THE_LANGUAGE = r"\bswedish\b(?=\s*(?:$|[.,;:()\n]|and\b|&|both\b|language\b|in\b|is\b|required\b|skills\b))"
# Checked one by one: the same words often stand in a "nice to have" list or end in "is a plus".
_SWEDISH_SKILL = re.compile(
    rf"\b(?:good|advanced|excellent|strong|full|fluent|professional) (?:command|knowledge) of {_AND_ENGLISH}{_IS_THE_LANGUAGE}"
    rf"|\bproficien(?:cy|t) in {_AND_ENGLISH}{_IS_THE_LANGUAGE}"
    r"|\b(?:english (?:and|&) swedish|swedish (?:and|&) english)\b[^.;\n]{0,20}\b(?:proficien|fluen)"
    rf"|\bat least (?:moderate|intermediate|conversational|basic|good)\b[^.;\n]{{0,20}}\b(?:in|of) {_AND_ENGLISH}{_IS_THE_LANGUAGE}"
    r"|\bswedish is (?:the|our) (?:primary |main )?(?:working|corporate|company) language\b"
    r"|\bswedish,? (?:both )?(?:written and spoken|spoken and written)\b",
    re.IGNORECASE,
)
_ONLY_A_PLUS = re.compile(
    r"\b(?:plus|merit\w*|advantage\w*|bonus|beneficial|preferred|desir\w+|nice to have|not required|swedish or)\b", re.IGNORECASE
)
_PLUS_HEADING = re.compile(
    r"(?:^|\n)[^\w\n]*(?:bonus|merit\w*|nice[ -]to[ -]have|preferred|desirable|plus)\b"
    r"|\b(?:it is|it['\u2019]s|its)(?: also)?(?: considered)?(?: an?)?(?: big| strong)? (?:plus|merit\w*|bonus|advantage)\b(?= if)",
    re.IGNORECASE,
)
_NEXT_HEADING = re.compile(r"\b(?:requirements?|qualifications|must[ -]haves?|you must|language skills)\b", re.IGNORECASE)


def _ad_lines(text: str) -> str:
    """The ad as plain text with its lines kept, so a list still has its heading above it."""
    broken = re.sub(r"(?i)<br\s*/?>|</?(?:p|div|li|ul|ol|h[1-6]|tr|section)\b[^>]*>", "\n", html.unescape(text or ""))
    return "\n".join(normalize_ad_text(line) for line in broken.splitlines())


def requires_swedish(text: str) -> bool:
    if _matches(SWEDISH_REQUIRED_PATTERNS, text) > 0:
        return True
    for found in _SWEDISH_SKILL.finditer(text):
        start = max(text.rfind(mark, 0, found.start()) for mark in ".;\n") + 1
        end = min((at for mark in ".;\n" if (at := text.find(mark, found.end())) >= 0), default=len(text))
        if _ONLY_A_PLUS.search(text[start:end]):
            continue
        above = text[max(0, start - 600) : start]
        headings = list(_PLUS_HEADING.finditer(above))
        if headings and not _NEXT_HEADING.search(above[headings[-1].end() :]):
            continue
        return True
    return False


# Visa signals from the ad itself (src/lib/visaTier.ts turns them into the Sponsors / Likely / No badge).
VISA_SPONSOR_PATTERNS: tuple[str, ...] = (
    r"\bvisa sponsorship (?:is )?(?:available|provided|offered|possible)\b",
    r"\b(?:we|will|can) (?:offer|provide|support|sponsor) (?:a )?(?:visa|work permit)",
    r"\b(?:visa|work permit) (?:support|assistance|sponsorship) (?:is )?(?:available|provided|included|offered)\b",
    r"\bhelp (?:you )?with (?:your |the )?(?:visa|work permit)",
    r"\bsupport (?:you )?with (?:your |the )?(?:visa|work permit)",
    r"\bwe sponsor (?:visas|work permits)\b",
    r"\bhjälper (?:dig )?med (?:ditt )?arbetstillstånd\b",
)
VISA_RELOCATION_PATTERNS: tuple[str, ...] = (
    r"\brelocation (?:support|package|assistance|bonus|budget)\b",
    r"\brelocation (?:is )?(?:offered|provided|available|covered)\b",
    r"\bhelp (?:you )?(?:with )?relocat",
    r"\bwe (?:offer|provide|support) relocation\b",
    r"\brelokeringsstöd\b",
)
VISA_NO_PATTERNS: tuple[str, ...] = (
    r"\bno visa sponsorship\b",
    r"\b(?:unable|not able|cannot|can't|can not) (?:to )?(?:offer |provide )?(?:visa |work permit )?sponsor",
    r"\b(?:visa )?sponsorship (?:is )?not (?:available|provided|offered|possible)\b",
    r"\bdo(?:es)? not (?:offer|provide) (?:visa |work permit )?sponsorship\b",
    r"\b(?:are not|aren't) (?:able to )?sponsor",
    r"\bwithout (?:the need for )?(?:visa |work permit )?sponsorship\b",
    r"\bmust (?:already )?have (?:the )?(?:legal )?right to work\b",
)


CITIZENSHIP_REQUIRED_PATTERNS: tuple[str, ...] = (
    r"\bswedish citizenship\b",
    r"\beu citizenship\b",
    r"\bcitizenship is required\b",
    r"\bonly candidates with (?:swedish|eu) citizenship\b",
    r"\bmust be (?:a )?swedish citizen\b",
    r"\bmust have (?:a )?valid work permit\b",
    r"\bwork permit (?:in sweden )?required\b",
    r"\bmust be eligible to work in sweden without sponsorship\b",
    r"\bmust be authorized to work in sweden without sponsorship\b",
    r"\bno visa sponsorship\b",
    r"\bvisa sponsorship (?:is )?not (?:available|provided)\b",
    r"\bwithout visa sponsorship\b",
    r"\bunable to sponsor\b",
    r"\bno sponsorship\b",
    r"\bsvenskt medborgarskap\b",
    r"\bsvensk medborgare\b",
)

SECURITY_CLEARANCE_REQUIRED_PATTERNS: tuple[str, ...] = (
    r"\bsecurity clearance\b",
    r"\bsecurity vetting\b",
    r"\bsäkerhetsklassad\b",
    r"\bsäkerhetsprövning\b",
    r"\bsäkerhetsprövad\w*",
    r"\bsäkerhetsprövas\b",
    # Saab's standard line: "godkänns enligt ... bestämmelser för säkerhetsskydd", "krav på säkerhetsklassinplacering".
    r"\bbestämmelser för säkerhetsskydd\b",
    r"\bsäkerhetsklassinplacering\b",
    r"\bsäkerhetsklass\s*[123]\b",
    r"\bregisterkontroll\w*",
)

# Universities' standard line: "Det kan förekomma att en anställning ... är placerad i säkerhetsklass. Om så är
# fallet för just denna anställning görs en säkerhetsprövning ...". It says *some* posts may be classified, so the
# paragraph is removed before the clearance check. A post that really is classified says so elsewhere.
CONDITIONAL_CLEARANCE_BOILERPLATE = re.compile(
    r"det kan förekomma att en anställning[^.]{0,120}säkerhetsklass\.(?:[^.]{0,250}säkerhetspröv[^.]{0,200}\.){0,3}",
)

# "Only for candidates in Finland: A security clearance will be performed ...": one sentence in an ad that lists
# several countries. It says nothing about the job in Sweden, so it is dropped before the clearance check.
OTHER_COUNTRY_CLEARANCE = re.compile(
    r"\bonly for (?:candidates|applicants|positions|roles) in (?!(?:sweden|stockholm|gothenburg|malm))[\w ,/]{3,60}:"
    r"\s*[^.:]{0,60}security (?:clearance|vetting)[^.]{0,200}\.",
    re.IGNORECASE,
)

# Defence work without explicit clearance text: kept, but tagged "check:clearance" (may need clearance).
DEFENCE_EMPLOYER_PATTERNS: tuple[str, ...] = (
    r"\bsaab\b",
    r"\bfmv\b",
    r"\bförsvarets materielverk\b",
    r"\bfoi\b",
    r"\btotalförsvarets forskningsinstitut\b",
    r"\bförsvarsmakten\b",
    r"\bförsvarets radioanstalt\b",
    r"\bhelsing\b",
    r"\bbae systems\b",
    r"\bkongsberg\b",
    r"\bnammo\b",
    r"\bpatria\b",
    r"\bmbda\b",
    r"\brheinmetall\b",
    r"\bhensoldt\b",
)
DEFENCE_TITLE_PATTERNS: tuple[str, ...] = (
    r"försvar\w*",
    r"(?<!cyber )\bdefen[cs]e\b",
)
DEFENCE_TEXT_PATTERNS: tuple[str, ...] = (
    r"\bförsvarsindustri\w*",
    r"\bförsvarsbransch\w*",
    r"\bförsvarssegment\w*",
    r"\bförsvars- och säkerhetsföretag\w*",
    r"\bdefen[cs]e (?:industry|sector|company|companies|contractors?|ai|technology|and security)\b",
)

# Solutions roles that build things (not sales), and associate product roles in tech (owner, 2026-12-10).
SOLUTIONS_TITLE_PATTERNS: tuple[str, ...] = (
    r"\bsolutions? engineer",
    r"\bsolutions? (?:architect|developer)\b",
    r"\bimplementation engineer\b",
    r"\bintegrations? engineer\b",
    r"\bdeployment engineer\b",
    r"\bcustomer engineer\b",
)
SALES_ORIENTED_PATTERNS: tuple[str, ...] = (
    r"\bquotas?\b",
    r"\bon[- ]target earnings\b",
    r"\bote\b",
    r"(?<!european )\bcommissions?\b",
    r"\bclos(?:e|ing) deals?\b",
    r"\b(?:sales|revenue) targets?\b",
)
PRODUCT_ENTRY_TITLE_PATTERNS: tuple[str, ...] = (
    r"\b(?:associate|junior|graduate|entry[- ]level|rotational)\s+(?:technical\s+)?product\s+(?:manager|owner)s?\b",
    r"\bproduct\s+(?:manager|owner)s?\b.{0,40}\b(?:graduate|associate|trainee|junior|programme|program)\b",
    r"\bproduct management (?:intern|graduate|trainee|programme|program)\b",
)
PRODUCT_TECH_PATTERNS: tuple[str, ...] = (
    r"\b(?:software|saas|platforms?|apis?|apps?|engineers?|engineering|developers?|data|ai|machine learning|cloud|tech|digital)\b",
)
# The words that keep product managers out of the feed; an associate product role in tech sets them aside.
PRODUCT_EXCLUSION_TERMS = {"product manager", "product owner", "manager"}

# Titles that aren't jobs at all, and pay that isn't a salary.
JUNK_TITLE_PATTERNS: tuple[str, ...] = (
    r"^(?:https?://|www\.)\S+$",
    r"^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|io|ai|se|net|org|dev|co|app|xyz|tech|so|gg)(?:/\S*)?$",
)
COMMISSION_ONLY_PATTERNS: tuple[str, ...] = (r"\bcommission[- ]only\b",)
# Swedish compound titles for technicians (Windowstekniker, Drifttekniker): not building roles.
TECHNICIAN_TITLE_PATTERNS: tuple[str, ...] = (r"\w+tekniker\b",)

# Short words that each language uses all the time and the others don't. Languages the owner can't
# apply in hide the ad; Swedish keeps it, tagged "lang:sv".
_LANGUAGE_WORDS: dict[str, frozenset[str]] = {
    "en": frozenset("the and with you your we our will are of to this that from have be who an as at for is in".split()),
    "sv": frozenset("och att är för som med vi du på av det ett till har inom våra vår dig kommer erfarenhet hos oss eller inte samt kan".split()),
    "fi": frozenset("ja että sekä olet meillä työ kanssa osaamista kokemusta haemme sinulla meidän joka tai kuin myös hyvä".split()),
    "no": frozenset("og ikke deg jobbe stillingen blir våre jeg ønsker søker".split()),
    "da": frozenset("og ikke af vores jeg ønsker søger".split()),
    "de": frozenset("und der die das mit für wir sie ist eine bei auf zu dich uns unser nicht auch".split()),
}
_SWEDISH_TITLE = re.compile(r"utvecklare\b|ingenjör|mjukvar|\binom\b|\btill\b|\bsöker\b|\binbyggda\b|\boch\b", re.IGNORECASE)
_FINNISH_TITLE = re.compile(r"kehittäjä|ohjelmisto|insinööri|\bkokenut\b|asiantuntija", re.IGNORECASE)
HIDDEN_AD_LANGUAGES = {"fi", "no", "da", "de"}

YEARS_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"(\d{1,2})\s*\+?\s*(?:years|year)\s*(?:of)?\s*(?:experience|exp)\b", re.IGNORECASE),
    re.compile(r"(\d{1,2})\s*-\s*(\d{1,2})\s*(?:years|year)\s*(?:of)?\s*(?:experience|exp)\b", re.IGNORECASE),
    # "6–10 years of relevant SAP domain experience": any dash, and up to four words before "experience".
    re.compile(r"(\d{1,2})\s*(?:[-–—]|to)\s*(\d{1,2})\s*\+?\s*years?\s+of\s+(?:[\w/&.-]+\s+){0,4}?experience\b", re.IGNORECASE),
    re.compile(r"(\d{1,2})\s*\+?\s*years?\s+of\s+(?:[\w/&.-]+\s+){1,4}?experience\b", re.IGNORECASE),
    re.compile(r"min(?:imum)?\.?\s*(\d{1,2})\s*(?:years|year)\b", re.IGNORECASE),
    re.compile(r"(\d{1,2})\s*\+?\s*års?\s+(?:erfarenhet|arbetslivserfarenhet)", re.IGNORECASE),
    re.compile(r"minst\s+(\d{1,2})\s*år", re.IGNORECASE),
    re.compile(r"(?:at least|more than|over)\s+(\d{1,2})\s*(?:years|year)\b", re.IGNORECASE),
    re.compile(r"(?:minimum|minst)\s+(\d{1,2})\s*års?\s+erfarenhet", re.IGNORECASE),
)

LANGUAGE_BUCKET_SV = {"sv"}

ROLE_TIE_BREAK_PRIORITY: list[str] = [
    "mobile",
    "backend",
    "frontend",
    "full_stack",
    "software_engineering",
    "security",
    "ai_ml",
    "data_engineering",
    "devops_platform",
    "qa_test",
]

ROLE_TIE_BREAK_INDEX = {name: i for i, name in enumerate(ROLE_TIE_BREAK_PRIORITY)}

TIER_WEIGHT_KEY = {
    "A": "main_company_tier_a_weight",
    "B": "main_company_tier_b_weight",
    "C": "main_company_tier_c_weight",
}

CS_SIGNAL_FAMILIES: tuple[str, ...] = (
    "full_stack",
    "software_engineering",
    "backend",
    "frontend",
    "mobile",
    "security",
    "ai_ml",
    "data_engineering",
    "devops_platform",
    "qa_test",
)


@dataclass(frozen=True)
class ClassificationResult:
    role_family: str
    role_family_confidence: float
    relevance_score: int
    reason_codes: list[str]
    is_target_role: bool
    is_noise: bool
    company_canonical: str
    company_tier: str
    career_stage: str
    career_stage_confidence: float
    is_grad_program: bool
    years_required_min: int | None
    swedish_required: bool
    consultancy_flag: bool
    citizenship_required: bool
    security_clearance_required: bool


def _matches(patterns: tuple[str, ...], text: str) -> int:
    return sum(1 for p in patterns if re.search(p, text, flags=re.IGNORECASE))


def _plain_text(value: str) -> str:
    # Some feeds store escaped HTML (&lt;div&gt;): unescape, drop tags, unescape what was inside.
    return html.unescape(re.sub(r"<[^>]+>", " ", html.unescape(value)))


def ad_language(headline: str, description: str) -> str:
    """The language an ad is written in: en, sv, fi, no, da or de. Ads with little text go by the title."""
    words = re.findall(r"[a-zà-ÿ]+", _plain_text(f"{headline} {description}").lower())
    counts = {lang: sum(1 for word in words if word in vocab) for lang, vocab in _LANGUAGE_WORDS.items()}
    if sum(counts.values()) >= 4:
        local = max((lang for lang in counts if lang != "en"), key=lambda lang: counts[lang])
        if counts[local] >= 4 and counts[local] >= 1.5 * counts["en"]:
            return local
        return "en"
    if _FINNISH_TITLE.search(headline):
        return "fi"
    if _SWEDISH_TITLE.search(headline):
        return "sv"
    return "en"


def _freshness_days(published_at: Any) -> int | None:
    if not published_at:
        return None
    text = str(published_at).replace("Z", "+00:00")
    try:
        dt = datetime.fromisoformat(text)
    except ValueError:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=UTC)
    delta = datetime.now(UTC) - dt.astimezone(UTC)
    return max(0, int(delta.total_seconds() // 86400))


_NUMBER_WORDS = {
    "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10,
    "ett": 1, "en": 1, "två": 2, "tva": 2, "tre": 3, "fyra": 4, "fem": 5, "sex": 6, "sju": 7, "åtta": 8, "nio": 9, "tio": 10,
}
# "Five years", "four (4) years", "fem års": a number word right before years/år becomes a digit.
_NUMBER_WORD_BEFORE_YEARS = re.compile(
    r"\b(" + "|".join(sorted(_NUMBER_WORDS, key=len, reverse=True)) + r")\b(?:\s*\(\d{1,2}\))?(?=\s*\+?\s*(?:years?|års?)\b)",
    re.IGNORECASE,
)


def _digits_for_number_words(text: str) -> str:
    return _NUMBER_WORD_BEFORE_YEARS.sub(lambda match: str(_NUMBER_WORDS[match.group(1).lower()]), text)


def _extract_years_required(text: str) -> int | None:
    if _matches(NO_EXPERIENCE_PATTERNS, text) > 0:
        return 0
    text = _digits_for_number_words(text)
    years: list[int] = []
    for pattern in YEARS_PATTERNS:
        for match in pattern.finditer(text):
            for group in match.groups():
                if not group:
                    continue
                try:
                    parsed = int(group)
                except ValueError:
                    continue
                if 0 <= parsed < 40:
                    years.append(parsed)
    if not years:
        return None
    return min(years)


def _detect_career_stage(
    *,
    headline: str,
    text: str,
    years_required_min: int | None,
    grad_hits: int,
    trainee_hits: int,
) -> tuple[str, float]:
    senior_headline_hits = _matches(SENIOR_PATTERNS, headline)
    junior_headline_hits = _matches(JUNIOR_PATTERNS, headline)
    senior_text_hits = _matches(SENIOR_TEXT_PATTERNS, text)
    junior_text_hits = _matches(JUNIOR_PATTERNS, text)

    if senior_headline_hits > 0 and junior_headline_hits == 0:
        return "senior", 0.95
    if trainee_hits > 0:
        return "trainee", 0.95
    if grad_hits > 0:
        return "graduate", 0.95

    if senior_text_hits > 0 and junior_text_hits == 0:
        return "senior", 0.90
    if junior_headline_hits > 0:
        return "junior", 0.85
    # Stated years outrank "junior" in the text, which is often "you will mentor junior engineers".
    if years_required_min is not None and years_required_min >= 5:
        return "senior", 0.80
    if years_required_min is not None and years_required_min >= 3:
        return "mid", 0.75
    if junior_text_hits > 0 and senior_text_hits == 0:
        return "junior", 0.80
    if _matches(MID_PATTERNS, text) > 0:
        return "mid", 0.75
    if years_required_min is not None:
        if years_required_min >= 5:
            return "senior", 0.80
        if years_required_min >= 3:
            return "mid", 0.75
        if years_required_min >= 1:
            return "junior", 0.65
    return "unknown", 0.20


def _pick_role_family(text: str, headline: str) -> tuple[str, int, float, str]:
    # Descriptions contain broad technology words that otherwise turn unrelated
    # roles into SWE jobs. Require the title/occupation label to establish the
    # family; full text may only strengthen that established family.
    headline_hits = {family: _matches(patterns, headline) for family, patterns in ROLE_PATTERNS.items()}
    headline_max = max(headline_hits.values() or [0])
    if headline_max <= 0:
        if _matches(SOFTWARE_GENERIC_FALLBACK_PATTERNS, headline) > 0:
            return "software_engineering", 1, 0.9, "role_family_title_signal"
        if _matches(GENERIC_ENGINEERING_TITLE_PATTERNS, headline) > 0:
            # "Full stack" in ad text is too loose to name a family ("the full stack of our data center").
            full_text_hits = {family: _matches(patterns, text) for family, patterns in ROLE_PATTERNS.items() if family != "full_stack"}
            full_text_max = max(full_text_hits.values() or [0])
            if full_text_max > 0:
                candidates = [name for name, hits in full_text_hits.items() if hits == full_text_max]
                candidates.sort(key=lambda item: ROLE_TIE_BREAK_INDEX.get(item, 999))
                return candidates[0], full_text_max, 0.7, "role_family_description_confirmed"
        return "noise", 0, 0.0, "role_family_missing"

    title_candidates = [name for name, hits in headline_hits.items() if hits == headline_max]
    full_text_hits = {family: _matches(patterns, text) for family, patterns in ROLE_PATTERNS.items()}
    title_candidates.sort(key=lambda item: (-full_text_hits[item], ROLE_TIE_BREAK_INDEX.get(item, 999)))
    selected = title_candidates[0]
    return selected, max(headline_hits[selected], full_text_hits[selected]), 0.95, "role_family_title_signal"


def _has_cs_signal(text: str) -> bool:
    for family in CS_SIGNAL_FAMILIES:
        patterns = ROLE_PATTERNS.get(family, ())
        if _matches(patterns, text) > 0:
            return True
    return False


def _normalize_for_term_match(value: str) -> str:
    normalized = re.sub(r"[^a-z0-9åäö]+", " ", value.lower())
    return re.sub(r"\s+", " ", normalized).strip()


def _contains_exclusion_term(text: str, terms: list[str]) -> bool:
    normalized_text = _normalize_for_term_match(text)
    if not normalized_text:
        return False
    haystack = f" {normalized_text} "
    for term in terms:
        normalized_term = _normalize_for_term_match(term)
        if not normalized_term:
            continue
        if f" {normalized_term} " in haystack:
            return True
    return False


def _is_direct_company_source(job: dict[str, Any]) -> bool:
    if isinstance(job.get("is_direct_company_source"), bool):
        return bool(job.get("is_direct_company_source"))
    source_kind = str(job.get("source_kind") or "").strip().lower()
    if source_kind == "direct_company_ats":
        return True
    source_provider = str(job.get("source_provider") or job.get("source_name") or "").strip().lower()
    return source_provider in {"ashby", "lever", "greenhouse", "teamtailor", "smartrecruiters", "workday", "recruitee", "personio", "workable", "varbi"}


def _add_reason(reason_codes: list[str], code: str) -> None:
    if code not in reason_codes:
        reason_codes.append(code)


def classify_job(job: dict[str, Any], profile: TargetProfile) -> ClassificationResult:
    headline = str(job.get("headline") or "")
    description = str(job.get("description") or "")
    occupation_label = str(job.get("occupation_label") or "")
    employer_name = str(job.get("employer_name") or "")
    region = str(job.get("region") or "").lower()
    region_code = str(job.get("region_code") or "")
    lang = str(job.get("lang") or "").lower()
    remote_flag = bool(job.get("remote_flag"))

    # Plain text for matching: HTML ads write "without&nbsp;visa&nbsp;sponsorship", which no pattern would match.
    text = normalize_ad_text(f"{headline} {description} {occupation_label}").lower()
    reason_codes: list[str] = []

    grad_hits = _matches(GRAD_PROGRAM_PATTERNS, text)
    trainee_hits = _matches(TRAINEE_PROGRAM_PATTERNS, text)
    is_grad_program = grad_hits > 0 or trainee_hits > 0

    role_headline = f"{headline} {occupation_label}".lower()
    if _matches(CLINICAL_DBT_TITLE_PATTERNS, headline.lower()) > 0:
        role_family, role_hits, role_family_confidence, role_family_reason = (
            "noise",
            0,
            0.0,
            "role_family_clinical_dbt",
        )
    else:
        role_family, role_hits, role_family_confidence, role_family_reason = _pick_role_family(text, role_headline)
    _add_reason(reason_codes, role_family_reason)

    lowered_headline = headline.lower()
    solutions_title = _matches(SOLUTIONS_TITLE_PATTERNS, lowered_headline) > 0
    product_entry = _matches(PRODUCT_ENTRY_TITLE_PATTERNS, lowered_headline) > 0 and _matches(PRODUCT_TECH_PATTERNS, text) > 0
    kind = "solutions" if solutions_title else "product" if product_entry else None
    if kind:
        _add_reason(reason_codes, f"kind:{kind}")
        if role_family != "ai_ml":
            role_family, role_hits, role_family_confidence = "software_engineering", max(role_hits, 1), 0.9

    scoring = profile.scoring
    relevance_score = 0

    company_canonical, company_tier = profile.resolve_company(employer_name)
    years_required_min = _extract_years_required(text)
    swedish_required = _matches(SWEDISH_REQUIRED_PATTERNS, text) > 0 or requires_swedish(_ad_lines(description))
    consultancy_signal = _matches(CONSULTANCY_PATTERNS, f"{employer_name} {text}") > 0
    staffing_identity_signal = _matches(STAFFING_IDENTITY_PATTERNS, employer_name.lower()) > 0
    source_company_key = _normalize_for_term_match(str(job.get("source_company_key") or ""))
    employer_company_key = _normalize_for_term_match(employer_name)
    direct_company_source = _is_direct_company_source(job)
    source_company_mismatch = bool(source_company_key and employer_company_key and source_company_key != employer_company_key)
    if direct_company_source:
        consultancy_flag = bool(consultancy_signal and (source_company_mismatch or staffing_identity_signal))
    else:
        consultancy_flag = consultancy_signal
    citizenship_required = _matches(CITIZENSHIP_REQUIRED_PATTERNS, text) > 0
    security_clearance_required = (
        _matches(SECURITY_CLEARANCE_REQUIRED_PATTERNS, OTHER_COUNTRY_CLEARANCE.sub(" ", CONDITIONAL_CLEARANCE_BOILERPLATE.sub(" ", text))) > 0
    )
    suppression_penalty_total = 0
    stage_headline = re.sub(r"\bproduct\s+(?:manager|owner)", "product role", lowered_headline) if product_entry else lowered_headline
    career_stage, career_stage_confidence = _detect_career_stage(
        headline=stage_headline,
        text=text,
        years_required_min=years_required_min,
        grad_hits=grad_hits,
        trainee_hits=trainee_hits,
    )

    has_cs_signal = _has_cs_signal(text) or kind is not None
    grad_without_cs = is_grad_program and not has_cs_signal

    exclusion_text = f"{headline} {occupation_label}"
    exclusion_terms = profile.exclude_domains - PRODUCT_EXCLUSION_TERMS if product_entry else profile.exclude_domains
    excluded_title = _contains_exclusion_term(exclusion_text, exclusion_terms) or _matches(TECHNICIAN_TITLE_PATTERNS, headline.lower()) > 0
    junk_title = _matches(JUNK_TITLE_PATTERNS, headline.strip().lower()) > 0
    commission_only = _matches(COMMISSION_ONLY_PATTERNS, text) > 0
    sales_oriented = kind == "solutions" and _matches(SALES_ORIENTED_PATTERNS, text) > 0
    ambiguous_title = _matches(AMBIGUOUS_ENGINEERING_TITLE_PATTERNS, headline.lower()) > 0
    has_software_evidence = _contains_exclusion_term(
        headline,
        profile.software_evidence_title_terms,
    ) or _contains_exclusion_term(
        description,
        profile.software_evidence_description_terms,
    )
    ambiguous_without_software = ambiguous_title and not has_software_evidence
    graduates_welcome = _matches(GRADUATES_WELCOME_PATTERNS, text) > 0
    student_only = _matches(STUDENT_ONLY_TITLE_PATTERNS, lowered_headline) > 0 or (
        _matches(STUDENT_ONLY_TEXT_PATTERNS, text) > 0 and not graduates_welcome
    )
    if not student_only and _matches(INTERNSHIP_TITLE_PATTERNS, lowered_headline) > 0:
        _add_reason(reason_codes, "intern:check")
    has_exclusion = (
        excluded_title or grad_without_cs or ambiguous_without_software or student_only or junk_title or commission_only or sales_oriented
    )
    if has_exclusion:
        if junk_title:
            _add_reason(reason_codes, "junk_title")
        elif commission_only:
            _add_reason(reason_codes, "commission_only")
        elif sales_oriented:
            _add_reason(reason_codes, "sales_oriented")
        elif student_only:
            _add_reason(reason_codes, "student_only")
        elif ambiguous_without_software:
            _add_reason(reason_codes, "ambiguous_title_without_software_evidence")
        elif grad_without_cs:
            _add_reason(reason_codes, "non_cs_grad_program")
        else:
            _add_reason(reason_codes, "excluded_domain_hit")
        relevance_score -= scoring.get("exclusion_penalty", 60)

    if role_family != "noise":
        _add_reason(reason_codes, "title_allowlist_match")
        relevance_score += scoring.get("title_allowlist_weight", 0)
        if role_hits > 1:
            relevance_score += min(10, (role_hits - 1) * 2)

    if role_family in profile.include_role_families or role_family in profile.soft_include_role_families:
        _add_reason(reason_codes, "role_family_matched")
        relevance_score += scoring.get("role_family_weight", 0)
    if role_family in profile.soft_include_role_families:
        relevance_score += scoring.get("soft_role_family_weight", 0)

    if company_canonical and company_canonical in profile.watched_companies:
        _add_reason(reason_codes, "watched_company")
        relevance_score += scoring.get("company_watch_weight", 0)

    tier_weight_key = TIER_WEIGHT_KEY.get(company_tier)
    if tier_weight_key:
        relevance_score += scoring.get(tier_weight_key, 0)
        _add_reason(reason_codes, f"company_tier_{company_tier.lower()}")

    if profile.region_codes or profile.region_names:
        if region_code in profile.region_codes or region in profile.region_names:
            _add_reason(reason_codes, "region_matched")
            relevance_score += scoring.get("region_weight", 0)

    if lang in profile.preferred_languages:
        _add_reason(reason_codes, "language_matched")
        relevance_score += scoring.get("language_weight", 0)
    elif lang in LANGUAGE_BUCKET_SV:
        relevance_score -= 4

    if remote_flag and profile.remote_preference in {"remote_only", "remote_or_hybrid"}:
        _add_reason(reason_codes, "remote_matched")
        relevance_score += scoring.get("remote_weight", 0)

    stretch_hit = any(skill in text for skill in profile.stretch_skills)
    if stretch_hit:
        _add_reason(reason_codes, "missing_skill_stretch")
        relevance_score += scoring.get("stretch_weight", 0)

    domain_pattern = profile.domain_interest_pattern
    if role_family != "noise" and domain_pattern is not None and domain_pattern.search(text):
        _add_reason(reason_codes, "domain_interest")
        relevance_score += scoring.get("domain_interest_weight", 0)

    if is_grad_program:
        _add_reason(reason_codes, "grad_program_detected")
        if trainee_hits > 0:
            relevance_score += scoring.get("entry_trainee_weight", 0)
        else:
            relevance_score += scoring.get("entry_graduate_weight", 0)

    if career_stage == "junior":
        relevance_score += scoring.get("entry_junior_weight", 0)
        _add_reason(reason_codes, "career_stage_junior")
    elif career_stage == "senior":
        relevance_score -= scoring.get("senior_penalty", 0)
        _add_reason(reason_codes, "career_stage_senior")

    if years_required_min is not None and years_required_min >= 3:
        years_penalty = scoring.get("years_3plus_penalty", 0)
        relevance_score -= years_penalty
        suppression_penalty_total += years_penalty
        _add_reason(reason_codes, "years_required_3plus")

    if swedish_required:
        swedish_penalty = scoring.get("swedish_required_penalty", 0)
        relevance_score -= swedish_penalty
        suppression_penalty_total += swedish_penalty
        _add_reason(reason_codes, "swedish_required")

    if citizenship_required:
        citizenship_penalty = scoring.get("citizenship_required_penalty", 28)
        relevance_score -= citizenship_penalty
        suppression_penalty_total += citizenship_penalty
        _add_reason(reason_codes, "citizenship_required")

    if security_clearance_required:
        clearance_penalty = scoring.get("security_clearance_penalty", 22)
        relevance_score -= clearance_penalty
        suppression_penalty_total += clearance_penalty
        _add_reason(reason_codes, "security_clearance_required")

    if citizenship_required or security_clearance_required or _matches(VISA_NO_PATTERNS, text) > 0:
        _add_reason(reason_codes, "visa:no")
    elif _matches(VISA_SPONSOR_PATTERNS, text) > 0:
        _add_reason(reason_codes, "visa:sponsor")
    if "visa:no" not in reason_codes and _matches(VISA_RELOCATION_PATTERNS, text) > 0:
        _add_reason(reason_codes, "visa:relocation")

    # The ad's own language: one you can't apply in hides it; Swedish keeps it with a "check" tag.
    language = ad_language(headline, description)
    language_restricted = language in HIDDEN_AD_LANGUAGES
    if language_restricted or (language == "sv" and not swedish_required):
        _add_reason(reason_codes, f"lang:{language}")

    defence_signal = (
        _matches(DEFENCE_EMPLOYER_PATTERNS, employer_name.lower()) > 0
        or _matches(DEFENCE_TITLE_PATTERNS, lowered_headline) > 0
        or _matches(DEFENCE_TEXT_PATTERNS, text) > 0
    )
    if defence_signal and not security_clearance_required:
        _add_reason(reason_codes, "check:clearance")

    restricted_market_role = swedish_required or citizenship_required or security_clearance_required or language_restricted
    if restricted_market_role:
        _add_reason(reason_codes, "restricted_market")

    if consultancy_flag:
        consultancy_penalty = scoring.get("consultancy_penalty", 0)
        relevance_score -= consultancy_penalty
        suppression_penalty_total += consultancy_penalty
        _add_reason(reason_codes, "consultancy_detected")

    freshness_days = _freshness_days(job.get("published_at"))
    if freshness_days is not None and freshness_days <= 14:
        relevance_score += scoring.get("fresh_weight", 0)
        _add_reason(reason_codes, "fresh_post")

    relevance_score = max(-100, min(100, relevance_score))
    target_gate_score = max(-100, min(100, relevance_score + suppression_penalty_total))

    is_target_role = (
        role_family in profile.include_role_families
        and target_gate_score >= scoring.get("minimum_target_score", 18)
        and not has_exclusion
        and not restricted_market_role
    )

    is_noise = (
        has_exclusion
        or restricted_market_role
        or role_family == "noise"
        or target_gate_score <= scoring.get("noise_threshold", -20)
    )

    if is_noise:
        is_target_role = False
        role_family = "noise"

    return ClassificationResult(
        role_family=role_family,
        role_family_confidence=round(role_family_confidence, 3),
        relevance_score=relevance_score,
        reason_codes=list(dict.fromkeys(reason_codes)),
        is_target_role=is_target_role,
        is_noise=is_noise,
        company_canonical=company_canonical,
        company_tier=company_tier,
        career_stage=career_stage,
        career_stage_confidence=round(career_stage_confidence, 3),
        is_grad_program=is_grad_program,
        years_required_min=years_required_min,
        swedish_required=swedish_required,
        consultancy_flag=consultancy_flag,
        citizenship_required=citizenship_required,
        security_clearance_required=security_clearance_required,
    )
