/**
 * Builds the PhotoSathi Final Year Project proposal as a Word document.
 *
 * Structure follows the twelve-section roadmap from the CS6P05NI
 * "Writing a Final Year Project Proposal" lecture. Formatting copies the
 * author's earlier coursework report: Arial 12 pt body text, 1.5 line
 * spacing, justified; bold numbered headings at 14/13/12 pt; 9 pt italic
 * centred captions; A4 with 1-inch margins; module code in the header,
 * name and page number in the footer.
 *
 * Usage (from a folder where the `docx` npm package is installed):
 *     node build-proposal.js <output.docx>
 * Then open in Word and update fields (the build script's companion
 * PowerShell step does this) so the contents and figure lists fill in.
 */
const fs = require("fs");
const path = require("path");
const {
  AlignmentType, BorderStyle, Document, Footer, Header, HeadingLevel, ImageRun,
  LevelFormat, Packer, PageBreak, PageNumber, PageOrientation, Paragraph, SequentialIdentifier,
  ShadingType, Table, TableCell, TableOfContents, TableRow, TabStopType, TextRun,
  WidthType, VerticalAlign,
} = require("docx");

const FIG = path.join(__dirname, "figures");
const OUT = process.argv[2] || path.join(__dirname, "PhotoSathi-Proposal.docx");
const CONTENT_W = 9026; // A4 width 11906 minus two 1-inch margins, in DXA
const WIDE_W = 13958; // landscape A4 width 16838 minus two 1-inch margins
/** Marks where the body switches between portrait and landscape pages. */
const SPLIT = Symbol("split");
/** Scale portrait table column widths to fill a landscape page. */
function wide(widths) {
  const out = widths.map((w) => Math.round((w * WIDE_W) / CONTENT_W));
  out[out.length - 1] += WIDE_W - out.reduce((a, b) => a + b, 0);
  return out;
}

// ------------------------------------------------------------------ helpers

/** Words in the main text: headings, paragraphs and list items (not tables, captions, references). */
let WORDS = 0;
let counting = true;
const count = (t) => { if (counting) WORDS += t.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length; return t; };
/** Placed in the body where counting should stop (before the references). */
const stopCounting = () => { counting = false; return []; };

/**
 * Turn a string with **bold** and *italic* markers into TextRuns, so the
 * prose below can be written naturally.
 */
function runs(text, base = {}) {
  const out = [];
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let last = 0;
  let m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(new TextRun({ text: text.slice(last, m.index), ...base }));
    const t = m[0];
    // The marker's own style is applied after `base`, so it is never overridden.
    if (t.startsWith("**")) out.push(new TextRun({ ...base, text: t.slice(2, -2), bold: true }));
    else out.push(new TextRun({ ...base, text: t.slice(1, -1), italics: true }));
    last = m.index + t.length;
  }
  if (last < text.length) out.push(new TextRun({ text: text.slice(last), ...base }));
  return out;
}

const P = (text, opts = {}) => new Paragraph({ children: runs(count(text)), ...opts });
const H1 = (text) => new Paragraph({ text: count(text), heading: HeadingLevel.HEADING_1 });
const H2 = (text) => new Paragraph({ text: count(text), heading: HeadingLevel.HEADING_2 });
const H3 = (text) => new Paragraph({ text: count(text), heading: HeadingLevel.HEADING_3 });
const bullets = (items) =>
  items.map((t) => new Paragraph({ children: runs(count(t)), numbering: { reference: "bullets", level: 0 } }));
const numbered = (items, ref = "numbers") =>
  items.map((t) => new Paragraph({ children: runs(count(t)), numbering: { reference: ref, level: 0 } }));
const pageBreak = () => new Paragraph({ children: [new PageBreak()] });

/** A caption with a Word SEQ field, so the Table of Figures/Tables can list it. */
function caption(kind, text) {
  return new Paragraph({
    style: "Caption",
    children: [
      new TextRun(`${kind} `),
      new SequentialIdentifier(kind),
      new TextRun(` ${text}`),
    ],
  });
}

/** An image scaled to `widthPx` (96 dpi pixels), followed by its caption. */
function figure(file, pxW, pxH, widthPx, text) {
  const h = Math.round((pxH / pxW) * widthPx);
  return [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      keepNext: true,
      spacing: { before: 120, after: 60, line: 240 },
      children: [new ImageRun({ type: "png", data: fs.readFileSync(path.join(FIG, file)), transformation: { width: widthPx, height: h }, altText: { title: text, description: text, name: file } })],
    }),
    caption("Figure", text),
  ];
}

const cellBorder = { style: BorderStyle.SINGLE, size: 4, color: "808080" };
const borders = { top: cellBorder, bottom: cellBorder, left: cellBorder, right: cellBorder };

/**
 * A table with a shaded header row. `widths` are DXA and must sum to the
 * table width; table text is 10 pt with single spacing so it stays compact.
 */
function table(headers, rows, widths, title) {
  const mk = (cells, header) => {
    // A row with text only in its first cell is a group heading (e.g. "Hardware").
    const group = !header && cells.slice(1).every((c) => c === "");
    const fill = header ? "D9E2F3" : group ? "F2F2F2" : null;
    return new TableRow({
      tableHeader: header,
      cantSplit: true,
      children: cells.map((c, i) => {
        return new TableCell({
          borders,
          width: { size: widths[i], type: WidthType.DXA },
          shading: fill ? { fill, type: ShadingType.CLEAR, color: "auto" } : undefined,
          margins: { top: 60, bottom: 60, left: 100, right: 100 },
          verticalAlign: VerticalAlign.CENTER,
          children: String(c).split("\n").map((line) =>
            new Paragraph({
              alignment: AlignmentType.LEFT,
              spacing: { before: 0, after: 0, line: 240 },
              children: runs(line, { size: 20, bold: header || undefined }),
            })),
        });
      }),
    });
  };
  return [
    caption("Table", title),
    new Table({
      width: { size: widths.reduce((a, b) => a + b, 0), type: WidthType.DXA },
      columnWidths: widths,
      rows: [mk(headers, true), ...rows.map((r) => mk(r, false))],
    }),
    new Paragraph({ spacing: { after: 120 }, children: [] }),
  ];
}

/** A reference-list entry: hanging indent, left-aligned. */
const ref = (text) =>
  new Paragraph({
    style: "Bibliography",
    children: runs(text),
  });

// ------------------------------------------------------------------ cover

const centre = (text, size = 24, bold = false, after = 120) =>
  new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { after, line: 276 },
    children: runs(text, { size, bold }),
  });

const cover = [
  new Paragraph({ spacing: { before: 1400 }, children: [] }),
  centre("CS6P05NI Final Year Project", 28, true, 120),
  centre("Project Proposal", 28, true, 600),
  centre("PhotoSathi: A Web and Mobile Marketplace for Finding, Booking and Reviewing Photographers and Creative Professionals in Nepal", 32, true, 900),
  centre("2026 Autumn", 28, true, 700),
  centre("Student Name: Naveen Subedi"),
  centre("London Met ID: 24046947"),
  centre("College ID: NP01CP4A240245"),
  centre("Group: Computing"),
  centre("Supervisor: [Supervisor name]"),
  centre("Assignment Due Date: [Due date]"),
  centre("Assignment Submission Date: [Submission date]"),
  centre("Word Count: [WORDCOUNT]", 24, false, 900),
  centre(
    "I confirm that I understand my coursework needs to be submitted online via MySecondTeacher under the relevant module page before the deadline in order for my assignment to be accepted and marked. I am fully aware that late submissions will be treated as non-submission and a marks of zero will be awarded.",
    20, false, 0,
  ),
];

const frontMatter = [
  pageBreak(),
  new Paragraph({ style: "TOCTitle", text: "Table of Contents" }),
  new TableOfContents("Table of Contents", { hyperlink: true, headingStyleRange: "1-3" }),
  pageBreak(),
  new Paragraph({ style: "TOCTitle", text: "Table of Figures" }),
  new TableOfContents("Table of Figures", { hyperlink: true, captionLabelIncludingNumbers: "Figure" }),
  new Paragraph({ spacing: { before: 360 }, style: "TOCTitle", text: "Table of Tables" }),
  new TableOfContents("Table of Tables", { hyperlink: true, captionLabelIncludingNumbers: "Table" }),
];

// ------------------------------------------------------------------ body

const body = [
  // 1 -----------------------------------------------------------------
  H1("1. Introduction"),
  H2("1.1 Context of the Project"),
  P("Photography and videography are part of almost every important event in Nepal. Weddings, *Bratabandha* and *Pasni* ceremonies, graduations and festivals are all photographed and filmed, and businesses now also need product photos and short videos for social media. In January 2025 Nepal had about 16.5 million internet users and 14.3 million active social media user identities, equal to 48.1% of the population (Kemp, 2025). Because so many people are online, most photographers, videographers and studios advertise on Facebook and Instagram, and most clients find them there or through friends and relatives."),
  P("Social media gives creators reach, but it was not designed for hiring. Prices are usually hidden behind \"DM for price\", there is no shared calendar showing who is free on a date, and the price, dates and advance payment are agreed inside private chats that are hard to check later. Anyone can post a comment or a review, so a client cannot tell whether praise came from a real customer. Research on online marketplaces shows that a reliable reputation system is what allows strangers to trust each other enough to do business (Resnick and Zeckhauser, 2002), that trust strongly affects whether people buy online (Gefen, Karahanna and Straub, 2003), and that reviews change sales and revenue (Chevalier and Mayzlin, 2006; Luca, 2016). The same research also warns that reviews can be faked when anyone is allowed to write them (Mayzlin, Dover and Chevalier, 2014)."),
  P("Global platforms such as Fiverr (Fiverr, n.d.) and Upwork solved many of these problems for remote digital work by adding profiles, fixed-price packages and ratings. They are built for work that is delivered online, however, not for a photographer who has to be at a wedding in Pokhara on a fixed day. They do not use Nepali Bikram Sambat dates, NPR prices or Nepal's districts. A Nepali start-up, Xito Events, has recently started listing photography studios and venues (Xito Events, n.d.), which shows that there is demand in this market, but its public site focuses on discovery and enquiries rather than on the booking itself."),

  H2("1.2 Client Information"),
  P("This project does not have a single external client. It is a product for a clearly defined two-sided market: the people who hire creative professionals and the professionals themselves. The supervisor acts as the main stakeholder, and the requirements will be checked with the intended users through a survey and interviews (Section 5.3). The target users are summarised in Table 1."),
  ...table(
    ["User group", "Main needs"],
    [
      ["Clients (couples, families, individuals)", "Find creators by shoot type, place, budget and date; compare them; book with a clear agreement; trust the reviews"],
      ["Freelance creators (photographers, videographers, editors, drone pilots)", "A professional profile and portfolio, fixed packages in NPR, a calendar, and a record of bookings and payments"],
      ["Photo studios", "A business profile with a team, a way to hire freelancers for large jobs, and a view of money owed and job profit"],
      ["Businesses and influencers", "Businesses hire influencers and content creators with checked audiences; influencers get paid work"],
      ["Administrators", "Verify creators, handle reports, manage shoot categories and remove abusive accounts"],
    ],
    [3400, 5626],
    "Target users of PhotoSathi",
  ),

  H2("1.3 Purpose and Scope"),
  P("The purpose of the project is to design, build and evaluate a platform that makes hiring a creative professional in Nepal structured, recorded and trustworthy, from the first search to the final review."),
  P("**In scope:**"),
  ...bullets([
    "A website (Next.js) and a mobile app (React Native with Expo) for clients, creators, studios and influencers, both using one Django REST API.",
    "Accounts with roles, creator profiles and portfolios, packages and rates in NPR, search and filters, and comparison of two creators.",
    "A complete booking flow (request, accept, decline or counter-offer, confirm, deliver, complete), real-time chat, an availability calendar and verified reviews.",
    "Payment records confirmed by both sides, a deliverables checklist, studio teams and freelancer hiring, team projects, and business insights.",
    "An administration area, automated testing, and a usability evaluation with real users.",
  ]),
  P("**Out of scope:** moving real money through the platform (payments are recorded, not processed), face-recognition photo finding, storing finished photos and videos on PhotoSathi's own servers, venues and decorators, and a large-scale public launch."),

  H2("1.4 Problem Scenario"),
  P("Consider a typical, illustrative case. Sita is planning her wedding in Pokhara during the busy *Mangsir* season. She searches Instagram, asks relatives and joins two Facebook groups. She messages twelve photographers; five reply with \"DM for price\", three are already booked on her date, and two quote prices that change once she asks about a second day. She chooses one based on comments under his posts, pays an advance through eSewa and agrees the rest in chat. After the wedding the photos arrive weeks late and fewer than promised, and nothing she can show anyone records what was agreed. The photographer, meanwhile, spent hours answering enquiries from people who never booked. Table 2 shows where each step fails."),
  ...table(
    ["Step", "What happens today", "Effect"],
    [
      ["Finding", "Scrolling social media, asking relatives, joining groups", "No single place to compare creators by type, place or budget"],
      ["Pricing", "\"DM for price\"; prices change from person to person", "Clients contact many creators for one quote; creators answer people who never book"],
      ["Availability", "Ask each creator whether they are free", "Days lost in back-and-forth during the wedding season"],
      ["Trust", "Reviews are self-selected posts and comments", "No way to know whether a review came from a real customer"],
      ["Agreement", "Price, dates and advance agreed in chat", "Disputes about what was promised; late or missing delivery"],
      ["Studios", "Freelancers hired informally by phone", "No record of who worked which job or what they are owed"],
    ],
    [1500, 3600, 3926],
    "Problems in the current hiring process",
  ),
  P("In one sentence: hiring creative professionals in Nepal is scattered, informal and based on trust that cannot be checked, which costs clients time and certainty and costs creators work."),

  H2("1.5 Proposed Project as the Solution"),
  P("**PhotoSathi** (\"photo companion\") is a web and mobile marketplace where clients in Nepal can find, compare, message and hire photographers, videographers, studios, editors and influencers by shoot type, NPR rate and date, and can trust them because every review comes from a real, completed booking. Its main features answer the problems in Table 2:"),
  ...bullets([
    "**Finding and pricing:** search and filters by shoot type, district, budget, rating, service and \"free on\" date, with packages priced in NPR and a side-by-side comparison of two creators.",
    "**Availability:** creators mark busy days, and the system refuses a booking on a day that is already taken, so double-booking cannot happen.",
    "**Agreement:** every booking follows one recorded flow from request to completion, and delivery of the finished work is recorded as a Google Drive, Dropbox or OneDrive link.",
    "**Trust:** a review (1 to 5 stars and a written reason of at least 30 characters) can only be written by the client of a completed booking.",
    "**Studios and money:** studios list their team, hire freelancers through the same booking flow, and record payments that the other side confirms.",
    "**Made for Nepal:** Bikram Sambat dates beside AD dates, NPR prices and all 77 districts.",
  ]),
  P("PhotoSathi is positioned differently from its nearest competitor. Xito Events helps a visitor discover a studio and send an enquiry; PhotoSathi concentrates on what happens next: choosing with confidence, booking with a clear agreement, and trusting the reviews. It also covers work that event-focused platforms leave out, such as product shoots, editors, drone pilots and influencers hired by businesses. Unlike Fiverr and Upwork, it does not take a commission or hold payments, so the project needs no payment licence and the platform can stay free for the first users it has to attract."),
  P("Technically, one Django REST API holds every business rule, and the website and mobile app are thin clients of it, following the REST architectural style (Fielding, 2000). This means rules such as \"only the client of a completed booking may review it\" are written and tested once. A working prototype of the core system was built during the proposal stage and accepted by the supervisor on 23 November 2026. The rest of the project therefore concentrates on validating the problem with real users, refining the system from that evidence, testing it on real devices, evaluating its usability and deploying it. The use case diagram is in Appendix A."),

  // 2 -----------------------------------------------------------------
  H1("2. Aims and Objectives"),
  H2("2.1 Aim"),
  P("To design, develop and evaluate a web and mobile marketplace that lets clients in Nepal find, compare, book and review photographers, videographers, studios and other creative professionals, with every booking recorded and every review linked to a completed booking."),
  H2("2.2 Objectives"),
  P("The aim is broken into the SMART objectives in Table 3: each is specific, has a measure of success, is achievable with the available skills and tools, is realistic within the academic year, and has a deadline."),
  ...table(
    ["No.", "Objective", "Measure of success", "Deadline"],
    [
      ["O1", "Confirm the problem with primary research", "Survey of at least 30 clients and 30 creators, plus 3 to 5 interviews; hypotheses H1 to H7 (Appendix D) analysed", "10 Jan 2027"],
      ["O2", "Review the literature on online marketplaces, trust, reviews and agile development", "At least 8 academic and industry sources critically reviewed in the interim report", "8 Jan 2027"],
      ["O3", "Model the system", "Use case, activity, database and booking state diagrams cover every MVP flow", "4 Dec 2026"],
      ["O4", "Build the MVP on one API for web and mobile", "All ten MVP features work on the website and the app; changes from the survey added", "31 Jan 2027"],
      ["O5", "Enforce trust rules on the server", "Booking state machine and review rules covered by automated tests; no review possible without a completed booking", "31 Jan 2027"],
      ["O6", "Test and secure the system", "More than 300 automated tests pass in continuous integration; no open high-risk issue against the OWASP Top 10", "31 Mar 2027"],
      ["O7", "Evaluate usability with real users", "5 to 8 participants; task success of at least 80% and a SUS score of at least 68", "26 Mar 2027"],
      ["O8", "Deploy the system", "Running on a server with Docker and HTTPS, reachable by testers", "11 Apr 2027"],
      ["O9", "Report and defend the work", "Final report submitted and viva passed", "30 Apr / 14 May 2027"],
    ],
    [700, 2800, 3926, 1600],
    "SMART objectives",
  ),

  // 3 -----------------------------------------------------------------
  H1("3. Expected Outcomes and Deliverables"),
  H2("3.1 Expected Outcomes"),
  ...bullets([
    "**For clients:** less time spent finding a suitable creator, prices known before the first message, and a written record of what was agreed.",
    "**For creators and studios:** fewer enquiries from people who never book, a calendar that prevents double-booking, and records of bookings, payments and crew.",
    "**For trust in the market:** reviews that can only come from real, completed bookings, which reduces the fake-review problem described by Mayzlin, Dover and Chevalier (2014).",
    "**Academic outcomes:** evidence about how people in Nepal currently hire creative professionals, and a measured evaluation of whether a structured booking platform improves on social media.",
  ]),
  H2("3.2 Deliverables"),
  P("**Features.** The software will include: sign-up and login with email or Google and roles (client, creator, studio, admin); creator profiles with portfolio albums, packages in NPR and server-compressed photos; search, filters and comparison; real-time one-to-one and project group chat; the booking flow with counter-offers, multi-day bookings and an availability calendar; delivery links, a deliverables checklist and payment records; verified reviews with replies; studio teams and freelancer hiring; influencer profiles with the 5,000-follower rule; business insights and a simple CRM; notifications; and an administration area."),
  P("**Project outputs** are listed in Table 4."),
  ...table(
    ["Type", "Output"],
    [
      ["Software", "Website, Android and iOS app, Django REST API, all source code in a private GitHub repository"],
      ["Design", "Use case, activity, database and state diagrams; Work Breakdown Structure; Gantt chart"],
      ["Research", "Survey questionnaires and results, interview notes, literature review"],
      ["Testing", "Automated test suite, security test report, usability test results and SUS scores"],
      ["Documentation", "Proposal, interim report, final report, developer guide and user guide"],
      ["Management", "Trello board, decision log, at least 10 signed supervisor meeting logs"],
    ],
    [1800, 7226],
    "Project outputs",
  ),

  // 4 -----------------------------------------------------------------
  H1("4. Risks and Constraints"),
  H2("4.1 Risks"),
  P("Table 5 lists the main risks, how likely they are, how much harm they would cause, and the contingency plan for each. Likelihood and impact are rated on a three-point scale (low, medium, high), and any risk rated high on either scale is reviewed at every supervisor meeting."),
  ...table(
    ["ID", "Risk", "Likelihood", "Impact", "Contingency plan"],
    [
      ["R1", "Scope creep: new features delay testing and reports", "High", "High", "MoSCoW priorities (Clegg and Barker, 1994); every new feature agreed with the supervisor first; feature freeze before the final phase"],
      ["R2", "Too few survey responses", "Medium", "High", "Share through photographer Facebook groups, studios and the college; extend the window; interviews add depth"],
      ["R3", "Mobile app fails on real phones", "Medium", "Medium", "Test on an Android phone early in Sprint 3; borrow an iPhone; the website covers every feature"],
      ["R4", "Security breach or personal data leak", "Low", "High", "OWASP Top 10 checks, hashed passwords, rate limits, attack tests kept in CI, location data removed from photos"],
      ["R5", "Fake reviews or inflated follower counts", "Medium", "Medium", "Reviews only after a completed booking; follower numbers labelled self-reported until an admin checks them"],
      ["R6", "A free external service changes (Google sign-in, email, video embeds)", "Low", "Medium", "Each service set in configuration; the system still works without it"],
      ["R7", "Laptop failure or data loss", "Low", "High", "Code pushed to GitHub daily; regular database backups"],
      ["R8", "Deadlines from other modules clash with sprints", "Medium", "High", "Two-week sprints with buffer weeks; the Gantt chart reviewed weekly with the supervisor"],
    ],
    [600, 2300, 1100, 1000, 4026],
    "Risk register",
  ),
  H2("4.2 Constraints"),
  ...bullets([
    "**Time:** one academic year with fixed deadlines for the proposal, interim report, final report and viva.",
    "**Budget:** no paid infrastructure; only free tools and free tiers are used.",
    "**People:** a single developer, who is also the researcher and tester.",
    "**Legal and financial:** PhotoSathi will not hold or move money, because a live payment gateway needs business approval outside the project's control; payments are recorded and confirmed by both sides instead.",
    "**Platform limits:** Instagram and TikTok do not let other websites read follower counts without a reviewed developer app, so these numbers are self-reported and checked by an administrator.",
    "**Ethics:** survey and interview participants must give informed consent, answers will be anonymous, and the college's ethics process must be completed before data is collected.",
  ]),

  // 5 -----------------------------------------------------------------
  H1("5. Methodology"),
  H2("5.1 Software Development Life Cycle"),
  P("Two broad families of software development life cycle were considered. Plan-driven models such as Waterfall complete each phase (requirements, design, implementation, testing) before the next begins; they suit projects whose requirements are stable and well understood (Sommerville, 2016). Agile models deliver working software in short iterations and expect requirements to change (Pressman and Maxim, 2020). PhotoSathi's requirements are expected to change after the survey and after each supervisor meeting, and the module asks for regular, visible progress. An agile approach is therefore more suitable."),
  P("The project follows **Scrum** (Schwaber and Sutherland, 2020), adapted for a single developer. Work is kept in a product backlog on Trello and delivered in two-week sprints. Each sprint starts with sprint planning, in which the highest-priority backlog items are chosen, and ends with a working increment that is demonstrated at the weekly supervisor meeting, which acts as the sprint review. Lessons and design choices are written into a dated decision log in the repository, which serves as the retrospective record and as evidence for the reports."),
  P("Two other agile methods were considered. Extreme Programming relies on practices such as pair programming that need more than one developer (Beck and Andres, 2004). Kanban manages a continuous flow of work without fixed iterations (Anderson, 2010), which gives fewer natural checkpoints for weekly supervision and for the college's progress logs. Scrum's fixed sprints, each ending with something that can be shown, match the module's need for regular and visible progress most closely."),
  H2("5.2 Development Phases"),
  P("The work moves through the seven phases shown in the Work Breakdown Structure (Section 7):"),
  ...numbered([
    "**Product backlog:** analyse business needs, collect requirements, study competitors and estimate cost and time.",
    "**Sprint backlog:** plan sprints, prioritise user stories and schedule tasks.",
    "**System design:** model use cases, activities, the database, the booking state machine, the API and the user interface.",
    "**Development:** build each module in sprints, with every change committed to Git using clear commit messages.",
    "**Testing:** unit and API tests run automatically on every push through GitHub Actions; security tests; usability tests with users.",
    "**Deployment:** containerise with Docker, serve through Nginx with HTTPS, and go live for testers.",
    "**Maintenance:** fix bugs, monitor performance and apply security updates.",
  ]),
  P("Inside each sprint the same small cycle repeats: plan, design, build, test and review."),
  H2("5.3 Research Methodology"),
  P("The research uses a mixed-methods design (Saunders, Lewis and Thornhill, 2019). **Questionnaires** for clients and creators, built in Google Forms with mostly closed questions, measure how people find creators, how many they contact, whether prices are known and how far reviews are trusted (hypotheses H1 to H7, Appendix D). **Semi-structured interviews** with 3 to 5 creators or studio owners add detail that a survey cannot capture. To evaluate the finished system, **usability tests** will ask 5 to 8 participants to complete set tasks, such as finding a wedding photographer who is free on a date and booking them; Nielsen (2000) shows that about five users find most usability problems. Task success, time and errors will be recorded, and each participant will complete the System Usability Scale, whose average score is 68 (Brooke, 1996)."),

  // 6 -----------------------------------------------------------------
  H1("6. Resource Requirements"),
  P("The resources in Table 6 are needed to complete the project. All software is free or open source, in line with the zero-budget constraint."),
  ...table(
    ["Resource", "Justification"],
    [
      ["**Hardware**", ""],
      ["Personal laptop able to run Docker", "Development, running the whole system locally, and writing reports"],
      ["Android phone; borrowed iPhone", "Testing the mobile app on real devices for both platforms"],
      ["Linux server (free tier or college server)", "Deploying the system so that testers can reach it"],
      ["**Software**", ""],
      ["Python, Django and Django REST Framework", "Backend API with a built-in admin, authentication and database layer (Django Software Foundation, 2025)"],
      ["PostgreSQL 16 and Redis", "Relational data for bookings with built-in full-text search; Redis carries real-time chat messages"],
      ["Next.js, React, TypeScript and Tailwind CSS", "A fast website whose public pages can be indexed by search engines"],
      ["React Native and Expo", "One code base for both Android and iOS apps"],
      ["Docker, Nginx, Git, GitHub and GitHub Actions", "The same environment in development and production; version control; automatic tests on every push"],
      ["Visual Studio Code, Trello, Google Forms, Microsoft Word", "Coding, sprint management, surveys and report writing"],
      ["**Services and people**", ""],
      ["Google sign-in and Gmail (free)", "Sign-in with Google and sending verification and password-reset emails"],
      ["Supervisor", "Weekly guidance, approval of scope and signed meeting logs"],
      ["Survey respondents and 5 to 8 test users", "Evidence for the problem and for the usability evaluation"],
    ],
    [3600, 5426],
    "Resource requirements",
  ),

  SPLIT, // sections 7 to 9 go on landscape pages so the charts can be read
  // 7 -----------------------------------------------------------------
  H1("7. Work Breakdown Structure"),
  ...figure("11-wbs.png", 2620, 1646, 780, "Work Breakdown Structure of PhotoSathi"),
  P("The Work Breakdown Structure (Figure 1) divides the project into seven phases and 40 work packages, so that each piece of work is small enough to plan, estimate and track (Project Management Institute, 2021). The development phase lists the modules of the system. Table 7 gives the duration of each phase."),
  ...table(
    ["Phase", "Main activities", "Dates", "Duration"],
    [
      ["1. Product Backlog", "Needs analysis, competitor study, survey and interviews, literature review", "28 Oct 2026 to 10 Jan 2027", "10 weeks (part-time)"],
      ["2. Sprint Backlog", "Sprint planning, story priorities, Trello set-up, timeline", "28 Oct to 2 Nov 2026, then each sprint", "1 week, then ongoing"],
      ["3. System Design", "Database, API and UI design; UML diagrams", "28 Oct to 4 Dec 2026", "5 weeks (part-time)"],
      ["4. Development", "Sprints 1 to 5", "28 Oct 2026 to 7 Mar 2027", "about 13 weeks of sprints"],
      ["5. Testing", "Automated and security tests (ongoing); usability tests", "28 Oct 2026 to 31 Mar 2027", "ongoing; 3 weeks of user testing"],
      ["6. Deployment", "Server set-up, data migration, go-live", "29 Mar to 11 Apr 2027", "2 weeks"],
      ["7. Maintenance", "Bug fixes, performance monitoring, security updates", "12 to 30 Apr 2027", "3 weeks"],
    ],
    wide([1700, 3526, 2200, 1600]),
    "Phase durations",
  ),
  P("Because the project runs alongside other modules, phases overlap: research, design and development were carried out in parallel during the first month, and testing continues throughout the project instead of being left to the end. Testing early and often reduces the risk that defects are found too late to fix (Sommerville, 2016)."),

  // 8 -----------------------------------------------------------------
  H1("8. Milestones"),
  P("Table 8 lists the major checkpoints. Each one produces evidence that can be shown to the supervisor.", { keepNext: true }),
  ...table(
    ["No.", "Milestone", "Date", "Evidence"],
    [
      ["M1", "Core prototype complete and proposal accepted by supervisor", "23 Nov 2026", "Working website and app; supervisor approval"],
      ["M2", "Design diagrams complete", "4 Dec 2026", "Use case, activity and WBS diagrams"],
      ["M3", "Proposal submitted", "11 Dec 2026", "This document"],
      ["M4", "Survey and interviews complete", "10 Jan 2027", "Response data and analysis"],
      ["M5", "Interim report submitted", "15 Jan 2027", "Interim report with literature review"],
      ["M6", "Feature freeze after Sprint 5", "7 Mar 2027", "Tagged release in GitHub"],
      ["M7", "Usability evaluation complete", "26 Mar 2027", "Task results and SUS scores"],
      ["M8", "System deployed", "11 Apr 2027", "Live address for testers"],
      ["M9", "Final report submitted", "30 Apr 2027", "Final report"],
      ["M10", "Viva", "14 May 2027", "Live demonstration"],
    ],
    wide([700, 3826, 1500, 3000]),
    "Project milestones",
  ),

  // 9 -----------------------------------------------------------------
  H1("9. Gantt Chart"),
  P("The Gantt chart in Figure 2 shows the order and length of each task and where the milestones fall. Testing runs alongside development for the whole project, while report writing is placed around the college deadlines. The critical path runs through the survey, the survey-led changes in Sprint 3, the usability evaluation and the final report: a delay in collecting survey responses would push back every later task, which is why risk R2 has its own contingency plan. Buffer time is left between the feature freeze and the final report deadline."),
  ...figure("16-gantt.png", 3112, 1716, 700, "Gantt chart of PhotoSathi"),

  SPLIT,
  // 10 ----------------------------------------------------------------
  H1("10. Conclusion"),
  P("Hiring a photographer, videographer or studio in Nepal still depends on social media, word of mouth and trust that cannot be checked. PhotoSathi proposes a marketplace built for this market: creators are found and compared by shoot type, place, NPR price and date; every booking follows one recorded flow; and reviews can only come from completed bookings. The project will be developed with Scrum in two-week sprints, guided by a survey and interviews with real users, protected by a clear risk plan, and judged against SMART objectives, including automated tests, a security review and a usability evaluation with the System Usability Scale. A working prototype already exists, so the remaining work concentrates on evidence: proving the problem, refining the solution, and showing that it helps the people it is built for."),

  // 11 ----------------------------------------------------------------
  ...stopCounting(),
  pageBreak(),
  H1("11. References"),
  ref("Anderson, D.J., 2010. *Kanban: successful evolutionary change for your technology business*. Sequim, WA: Blue Hole Press."),
  ref("Beck, K. and Andres, C., 2004. *Extreme programming explained: embrace change*. 2nd ed. Boston, MA: Addison-Wesley."),
  ref("Brooke, J., 1996. SUS: a 'quick and dirty' usability scale. In: P.W. Jordan, B. Thomas, B.A. Weerdmeester and I.L. McClelland, eds. *Usability evaluation in industry*. London: Taylor & Francis. pp.189-194."),
  ref("Chevalier, J.A. and Mayzlin, D., 2006. The effect of word of mouth on sales: online book reviews. *Journal of Marketing Research*, 43(3), pp.345-354."),
  ref("Clegg, D. and Barker, R., 1994. *Case method fast-track: a RAD approach*. Wokingham: Addison-Wesley."),
  ref("Django Software Foundation, 2025. *Django documentation*. [online] Available at: <https://docs.djangoproject.com/> [Accessed 1 December 2026]."),
  ref("Fielding, R.T., 2000. *Architectural styles and the design of network-based software architectures*. Ph.D. University of California, Irvine."),
  ref("Fiverr, n.d. *Fiverr*. [online] Available at: <https://www.fiverr.com/> [Accessed 22 November 2026]."),
  ref("Gefen, D., Karahanna, E. and Straub, D.W., 2003. Trust and TAM in online shopping: an integrated model. *MIS Quarterly*, 27(1), pp.51-90."),
  ref("Kemp, S., 2025. *Digital 2025: Nepal*. [online] DataReportal. Available at: <https://datareportal.com/reports/digital-2025-nepal> [Accessed 1 December 2026]."),
  ref("Luca, M., 2016. *Reviews, reputation, and revenue: the case of Yelp.com*. Harvard Business School NOM Unit Working Paper No. 12-016. Boston, MA: Harvard Business School."),
  ref("Mayzlin, D., Dover, Y. and Chevalier, J., 2014. Promotional reviews: an empirical investigation of online review manipulation. *American Economic Review*, 104(8), pp.2421-2455."),
  ref("Nielsen, J., 2000. *Why you only need to test with 5 users*. [online] Nielsen Norman Group. Available at: <https://www.nngroup.com/articles/why-you-only-need-to-test-with-5-users/> [Accessed 1 December 2026]."),
  ref("OWASP Foundation, 2021. *OWASP Top 10:2021*. [online] Available at: <https://owasp.org/Top10/> [Accessed 1 December 2026]."),
  ref("Pressman, R.S. and Maxim, B.R., 2020. *Software engineering: a practitioner's approach*. 9th ed. New York: McGraw-Hill Education."),
  ref("Project Management Institute, 2021. *A guide to the project management body of knowledge (PMBOK guide)*. 7th ed. Newtown Square, PA: Project Management Institute."),
  ref("Resnick, P. and Zeckhauser, R., 2002. Trust among strangers in internet transactions: empirical analysis of eBay's reputation system. In: M.R. Baye, ed. *The economics of the internet and e-commerce*. Advances in Applied Microeconomics, 11. Amsterdam: Elsevier. pp.127-157."),
  ref("Saunders, M., Lewis, P. and Thornhill, A., 2019. *Research methods for business students*. 8th ed. Harlow: Pearson."),
  ref("Schwaber, K. and Sutherland, J., 2020. *The Scrum guide*. [online] Available at: <https://scrumguides.org/scrum-guide.html> [Accessed 1 December 2026]."),
  ref("Sommerville, I., 2016. *Software engineering*. 10th ed. Harlow: Pearson."),
  ref("Xito Events, n.d. *Xito Events*. [online] Available at: <https://xitoevent.com/> [Accessed 22 November 2026]."),

  // 12 ----------------------------------------------------------------
  pageBreak(),
  H1("12. Appendix"),
  H2("Appendix A: Use Case Diagram"),
  ...figure("10-use-case.png", 3800, 2800, 600, "Use case diagram of PhotoSathi"),
  pageBreak(),
  H2("Appendix B: Activity Diagram of a Booking Request"),
  ...figure("02-booking-request.png", 1320, 2270, 430, "Activity diagram of a client sending a booking request"),
  pageBreak(),
  H2("Appendix C: Activity Diagram of a Potential Client's Journey"),
  ...figure("12-client-journey.png", 1320, 3062, 330, "Activity diagram of a potential client's journey"),
  pageBreak(),
  H2("Appendix D: Survey Hypotheses and Draft Questions"),
  ...table(
    ["Hypothesis", "Draft question", "Analysis"],
    [
      ["H1: Most clients find creators through social media or word of mouth", "How did you find the last photographer or videographer you hired?", "Percentage per channel (bar chart)"],
      ["H2: Clients contact several creators before booking", "How many creators did you contact before booking one?", "Mean and median"],
      ["H3: Prices are not known in advance", "Did you know the price before you first messaged the creator?", "Percentage yes / no"],
      ["H4: Online reviews of creators are not trusted", "How much do you trust reviews of photographers on social media? (1 to 5)", "Mean score and distribution"],
      ["H5: Informal agreements cause problems", "Have you ever had a late, missing or different delivery from what was agreed?", "Percentage yes"],
      ["H6: Creators lose time to enquiries that never book (creator survey)", "About how many enquiries and how many bookings do you get in a month?", "Enquiry-to-booking rate"],
      ["H7: People want one platform for this", "How likely would you be to use one website or app to find, book and review creators? (1 to 5)", "Percentage scoring 4 or 5"],
    ],
    [3000, 3826, 2200],
    "Survey hypotheses and draft questions",
  ),
];

// ------------------------------------------------------------------ document

/** Header and footer, with the right tab stop at the page's text width. */
const makeHeader = (width) => new Header({
  children: [new Paragraph({
    tabStops: [{ type: TabStopType.RIGHT, position: width }],
    spacing: { line: 240, after: 0 },
    children: [new TextRun({ text: "CS6P05NI", size: 20 }), new TextRun({ text: "\tFinal Year Project", size: 20 })],
  })],
});
const makeFooter = (width) => new Footer({
  children: [new Paragraph({
    tabStops: [{ type: TabStopType.RIGHT, position: width }],
    spacing: { line: 240, after: 0 },
    children: [new TextRun({ text: "Naveen Subedi", size: 20 }), new TextRun({ children: ["\t", PageNumber.CURRENT], size: 20 })],
  })],
});

const PAGE = {
  size: { width: 11906, height: 16838 },
  margin: { top: 1440, right: 1440, bottom: 1440, left: 1440, header: 720, footer: 720 },
};

// Split the body at the SPLIT markers into portrait / landscape / portrait.
const parts = [[]];
for (const el of body) {
  if (el === SPLIT) parts.push([]);
  else parts[parts.length - 1].push(el);
}

const doc = new Document({
  creator: "Naveen Subedi",
  title: "PhotoSathi Project Proposal",
  description: "CS6P05NI Final Year Project proposal",
  features: { updateFields: true },
  styles: {
    default: { document: { run: { font: "Arial", size: 24 } } },
    paragraphStyles: [
      { id: "Normal", name: "Normal", run: { font: "Arial", size: 24 }, paragraph: { spacing: { after: 160, line: 360 }, alignment: AlignmentType.JUSTIFIED } },
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: "Arial", size: 28, bold: true, color: "000000" }, paragraph: { spacing: { before: 360, after: 80 }, alignment: AlignmentType.LEFT, keepNext: true, keepLines: true, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: "Arial", size: 26, bold: true, color: "000000" }, paragraph: { spacing: { before: 160, after: 80 }, alignment: AlignmentType.LEFT, keepNext: true, keepLines: true, outlineLevel: 1 } },
      { id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: "Arial", size: 24, bold: true, color: "000000" }, paragraph: { spacing: { before: 160, after: 80 }, alignment: AlignmentType.LEFT, keepNext: true, keepLines: true, outlineLevel: 2 } },
      { id: "Caption", name: "caption", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: "Arial", size: 18, italics: true, color: "000000" }, paragraph: { spacing: { before: 60, after: 200, line: 240 }, alignment: AlignmentType.CENTER, keepNext: true } },
      { id: "TOCTitle", name: "TOC Title", basedOn: "Normal", next: "Normal", run: { font: "Arial", size: 28, bold: true }, paragraph: { spacing: { before: 0, after: 200 }, alignment: AlignmentType.LEFT } },
      { id: "Bibliography", name: "Bibliography", basedOn: "Normal", next: "Normal", paragraph: { alignment: AlignmentType.LEFT, indent: { left: 720, hanging: 720 }, spacing: { after: 160, line: 360 } } },
    ],
  },
  numbering: {
    config: [
      { reference: "bullets", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 }, spacing: { after: 60 } } } }] },
      { reference: "numbers", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 }, spacing: { after: 60 } } } }] },
    ],
  },
  sections: [
    { properties: { page: PAGE }, children: [...cover, ...frontMatter] },
    { properties: { page: { ...PAGE, pageNumbers: { start: 1 } } }, headers: { default: makeHeader(CONTENT_W) }, footers: { default: makeFooter(CONTENT_W) }, children: parts[0] },
    { properties: { page: { ...PAGE, size: { ...PAGE.size, orientation: PageOrientation.LANDSCAPE } } }, headers: { default: makeHeader(WIDE_W) }, footers: { default: makeFooter(WIDE_W) }, children: parts[1] },
    { properties: { page: PAGE }, headers: { default: makeHeader(CONTENT_W) }, footers: { default: makeFooter(CONTENT_W) }, children: parts[2] },
  ],
});

const words = WORDS;
Packer.toBuffer(doc).then((buf) => {
  // The cover shows the word count; it is only known once the body exists.
  const JSZip = require("jszip");
  return JSZip.loadAsync(buf).then(async (zip) => {
    const xml = await zip.file("word/document.xml").async("string");
    zip.file("word/document.xml", xml.replace("[WORDCOUNT]", String(words)));
    const out = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
    fs.writeFileSync(OUT, out);
    console.log(`wrote ${OUT} (${words} words in main text)`);
  });
});
