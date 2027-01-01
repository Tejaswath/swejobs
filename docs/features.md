# What SweJobs can do

The full list. The short version is in the [README](../README.md).

## Find roles

| Feature | What it does |
| --- | --- |
| **Explore** | Every open role in one list, with four views: **For you** (ranked by your CV, likes and history), **Graduate** (graduate programmes and roles with no experience needed), **Startups** and **Elsewhere** (roles abroad). Filter by country, city, remote, posting age and topic (AI, climate, robotics, health and more). |
| **Safeguards** | Four switches, all on by default: hide roles that need Swedish, citizenship or a clearance, roles that ask for 3+ years, and consultancy roles. Roles that *might* need Swedish stay visible with a "Check" note, so nothing is hidden on a guess. |
| **Facts read from the ad** | Deadlines, years of experience, visa sponsorship and Swedish requirements are read from the ad text itself, not only the board's fields. When the ad's deadline is earlier than the one the board lists, SweJobs uses the ad's date and tells you. |
| **Today** | Your daily page: roles closing this week, saved roles you still need to decide on, people to follow up with, and new matches since your last visit. Counts down to a date you set yourself. |
| **Saved searches** | Save a search and get daily or weekly in-app alerts when new roles match it. |
| **Employers who hired juniors** | Every employer that advertised junior software roles in English on Platsbanken in the last year, whether or not they have an ad out now, ranked by your CV. Each has people to look for on LinkedIn and a short message that names the role they advertised. Today suggests three until you have written five a week. |
| **Consultancies** | The large Swedish consultancies (AFRY, Knowit, Sopra Steria and more) with their open junior roles, graduate programmes and open applications in one place. |
| **Startups** | Fresh roles from Hacker News ("Who is hiring?" and YC "is hiring" posts) and a list of YC startups, with founder contacts and outreach you can draft in bulk. |
| **Other job boards** | A hand-picked list of boards across Sweden, Denmark, Norway, Finland and English-friendly Europe, for the roles SweJobs can't read. |

## Apply

| Feature | What it does |
| --- | --- |
| **Apply on the employer's site** | Every role links to the original posting. When you come back, SweJobs asks whether you applied and adds it to your pipeline. |
| **Apply by email** | For ads that take applications by email, SweJobs writes a short application with the ad's reference number in the subject and puts it in your Gmail drafts with your CV attached. It never sends anything for you. |
| **Fit check** | Upload up to 10 CVs (PDF). Each role shows which of its skills your CV covers and which are missing. |
| **Profile** | Your name, links and a short "about" paragraph, reused in applications, cover letters and intro emails. |
| **Chrome extension** | Save a role from any careers site into your pipeline in one click (it reads Greenhouse, Lever, Ashby, Workday, Teamtailor and LinkedIn pages, and most others), then fill the application form from your profile and attach your CV. See [extension/README.md](../extension/README.md). |
| **AI connector (optional)** | A local [MCP](https://modelcontextprotocol.io) server for the AI assistant you already use. **Prepare with AI** copies a one-line prompt; the assistant then tailors your LaTeX CV, writes a cover letter and drafts the email. Runs on your own PC; your CV never leaves it. See [connector/README.md](../connector/README.md). |

## Follow up

| Feature | What it does |
| --- | --- |
| **Pipeline** | Every application on a board or a list: saved, applied, interviewing, offer, closed. Each applied role gets a follow-up date two weeks later, and your response rate appears once you have enough history. |
| **People** | Recruiters and hiring managers you have contacted, with the role they belong to, when you wrote and when to nudge them. Mark a reply in one click. |
| **Startup outreach** | Founders move from Queued to Drafted, Sent and Replied. Drafts are written from your template and land in your own Gmail. |

## Your data

- **Export** your saved roles and applications as CSV at any time.
- Your applications, CVs and contacts are private to you, enforced by row-level security in the database.
- Read the full [privacy policy](https://swejobs.vercel.app/privacy).
