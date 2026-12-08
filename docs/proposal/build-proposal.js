/**
 * Builds the PhotoSathi Final Year Project proposal as a Word document.
 *
 * Structure follows the module's proposal templates for web and for mobile
 * application projects, merged because PhotoSathi is both: introduction,
 * aim and objectives, outcomes and deliverables, methodology, resources
 * and budget, WBS, milestones, Gantt chart, references and appendices A
 * to J. Formatting copies the
 * author's earlier coursework report: Arial 12 pt body text, 1.5 line
 * spacing, justified, bold numbered headings at 14/13/12 pt, 9 pt italic
 * centred captions, A4 with 1-inch margins, module code in the header,
 * name and page number in the footer.
 *
 * References are managed by Word. Every source in sources.js is written
 * into the document's bibliography part, each citation in the text is a
 * Word CITATION field, and section 11 is a Word BIBLIOGRAPHY field in the
 * Harvard - Anglia style. Word's References tab therefore lists every
 * source, and Insert Citation / Update Bibliography work as normal.
 * Microsoft 365 Word hides Harvard - Anglia unless install-harvard-style.ps1
 * has been run once on the computer.
 *
 * House style for the prose: no semicolons, and no paragraph opens with a
 * vague subject such as "This", "It" or "There is". check-proposal.js
 * tests both rules on the built document.
 *
 * Usage (from a folder where the `docx` and `jszip` npm packages are installed):
 *     node build-proposal.js <output.docx>
 * Then run update-fields.ps1 so Word formats the citations and the
 * bibliography, numbers the captions, fills in the contents and figure
 * lists, and exports the PDF.
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const {
  AlignmentType, BorderStyle, Document, Footer, Header, HeadingLevel, ImageRun,
  LevelFormat, Packer, PageBreak, PageNumber, PageOrientation, Paragraph, SequentialIdentifier,
  Table, TableCell, TableOfContents, TableRow, TabStopType, TextRun,
  WidthType, VerticalAlign,
} = require("docx");
const { SOURCES } = require("./sources");

const FIG = path.join(__dirname, "figures");
const OUT = process.argv[2] || path.join(__dirname, "PhotoSathi-Proposal.docx");
const CONTENT_W = 9026; // A4 width 11906 minus two 1-inch margins, in DXA
const WIDE_W = 13958; // landscape A4 width 16838 minus two 1-inch margins
/** Word's language id for English (United Kingdom), used by citation fields. */
const LCID = 2057;
/** Marks where the body switches between portrait and landscape pages. */
const SPLIT = Symbol("split");
/** Scale portrait table column widths to fill a landscape page. */
function wide(widths) {
  const out = widths.map((w) => Math.round((w * WIDE_W) / CONTENT_W));
  out[out.length - 1] += WIDE_W - out.reduce((a, b) => a + b, 0);
  return out;
}

// ------------------------------------------------------------------ helpers

/** A citation token in the prose: {{Tag}} or {{Tag|n}} (see sources.js). */
const CITE_RE = /\{\{([A-Za-z0-9]+)(\|n)?\}\}/g;

/** Words in the main text: headings, paragraphs and list items (not tables, captions, references). */
let WORDS = 0;
let counting = true;
const count = (t) => {
  // Citations are not counted, as in the college's word-count rules.
  if (counting) WORDS += t.replace(CITE_RE, "").split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;
  return t;
};
/** Placed in the body where counting should stop (before the references). */
const stopCounting = () => { counting = false; return []; };

/**
 * Turn a string with **bold** and *italic* markers into TextRuns, so the
 * prose below can be written naturally. Citation tokens pass through as
 * text and are turned into Word fields after the document is packed.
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

/** Width and height of a PNG, read from its IHDR header. */
function pngSize(file) {
  const b = fs.readFileSync(path.join(FIG, file));
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

/** Box a figure must fit in, in 96 dpi pixels (text area less heading and caption). */
const PORTRAIT_BOX = { maxW: 600, maxH: 780 };
const LANDSCAPE_BOX = { maxW: 920, maxH: 505 };

/**
 * An image scaled to fit `box` without changing its shape, followed by
 * its caption, so every diagram stays whole on one page.
 */
function figure(file, text, box = PORTRAIT_BOX) {
  const { w, h: ph } = pngSize(file);
  const scale = Math.min(box.maxW / w, box.maxH / ph);
  const widthPx = Math.round(w * scale);
  const h = Math.round(ph * scale);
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
 * A plain table: thin grey borders, a bold header row and no shading, as
 * the owner asked for a simple look. A table is never split across pages. `widths` are DXA and must sum to the
 * table width. Table text is 10 pt with single spacing so it stays compact.
 */
function table(headers, rows, widths, title) {
  // Every paragraph except those in the last row is kept with the next one,
  // so Word moves the whole table to the next page instead of splitting it.
  const mk = (cells, header, last) => {
    return new TableRow({
      tableHeader: header,
      cantSplit: true,
      children: cells.map((c, i) => {
        return new TableCell({
          borders,
          width: { size: widths[i], type: WidthType.DXA },
          margins: { top: 60, bottom: 60, left: 100, right: 100 },
          verticalAlign: VerticalAlign.CENTER,
          children: String(c).split("\n").map((line) =>
            new Paragraph({
              alignment: AlignmentType.JUSTIFIED,
              keepNext: !last,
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
      rows: [mk(headers, true, false), ...rows.map((r, i) => mk(r, false, i === rows.length - 1))],
    }),
    new Paragraph({ spacing: { after: 120 }, children: [] }),
  ];
}

// ------------------------------------------------------------------ cover

const centre = (text, size = 24, bold = false, after = 120) =>
  new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { after, line: 276 },
    children: runs(text, { size, bold }),
  });

// The cover page is left out for now at the owner's request. It is kept
// here so it can be added back to the first section when it is needed.
// Supervisor names are from the signed meeting logbook (meetings 1 to 3).
// eslint-disable-next-line no-unused-vars
const cover = [
  new Paragraph({ spacing: { before: 1000 }, children: [] }),
  centre("CS6P05NI Final Year Project", 28, true, 120),
  centre("Project Proposal", 28, true, 500),
  centre("PhotoSathi: A Web and Mobile Marketplace for Finding, Booking and Reviewing Photographers and Creative Professionals in Nepal", 32, true, 700),
  centre("Academic Year 2026/2027, Autumn Semester 2026", 26, true, 600),
  centre("Student Name: Naveen Subedi"),
  centre("London Met ID: 24046947"),
  centre("College ID: NP01CP4A240245"),
  centre("Group: Computing"),
  centre("Internal Supervisor: Sanjeep Lama"),
  centre("External Supervisor: Shristi Shakya"),
  centre("Assignment Due Date: [Due date]"),
  centre("Assignment Submission Date: [Submission date]"),
  centre("Word Count: [WORDCOUNT]", 24, false, 700),
  centre(
    "I confirm that I understand my coursework needs to be submitted online via MySecondTeacher under the relevant module page before the deadline in order for my assignment to be accepted and marked. I am fully aware that late submissions will be treated as non-submission and a mark of zero will be awarded.",
    20, false, 0,
  ),
];

const frontMatter = [
  new Paragraph({ style: "TOCTitle", text: "Table of Contents" }),
  new TableOfContents("Table of Contents", { hyperlink: true, headingStyleRange: "1-3" }),
  pageBreak(),
  new Paragraph({ style: "TOCTitle", text: "Table of Figures" }),
  new TableOfContents("Table of Figures", { hyperlink: true, captionLabelIncludingNumbers: "Figure" }),
  new Paragraph({ spacing: { before: 360 }, style: "TOCTitle", text: "Table of Tables" }),
  new TableOfContents("Table of Tables", { hyperlink: true, captionLabelIncludingNumbers: "Table" }),
];

// ------------------------------------------------------------------ appendix diagrams

/** Activity diagrams built by docs/diagrams/build.mjs: [file, title]. */
const ACTIVITY_DIAGRAMS = [
  ["01-sign-up.png", "Sign-up and account set-up"],
  ["02-booking-request.png", "Client sends a booking request"],
  ["03-creator-response.png", "Creator answers a booking request"],
  ["04-delivery-review.png", "Delivery, completion and review"],
  ["05-payment-record.png", "Payment record"],
  ["06-deliverables.png", "Deliverables checklist"],
  ["07-studio-hire.png", "Studio hires a freelancer"],
  ["08-project-team.png", "Project team and group chat"],
  ["09-chat.png", "One-to-one chat"],
];

/** User journeys built by docs/diagrams/build.mjs: [file, title]. */
const JOURNEY_DIAGRAMS = [
  ["12-client-journey.png", "Potential client journey"],
  ["13-studio-journey.png", "Studio journey"],
  ["14-freelancer-journey.png", "Freelancer journey"],
  ["15-content-creator-journey.png", "Content creator and influencer journey"],
];

/** Screens of the working prototype (docs/proposal/screenshots.mjs): [file, title, box]. */
const PHONE_BOX = { maxW: 290, maxH: 620 };
const SCREENS = [
  ["ui-home-desktop.png", "Home page with plain-language search (desktop)", PORTRAIT_BOX],
  ["ui-search-desktop.png", "Search with filters for date, shoot type, district and service (desktop)", PORTRAIT_BOX],
  ["ui-profile-desktop.png", "Creator profile with packages, booking and compare actions (desktop)", PORTRAIT_BOX],
  ["ui-available-desktop.png", "Who is free on a chosen date (desktop)", PORTRAIT_BOX],
  ["ui-influencers-desktop.png", "Influencers page with self-reported followers (desktop)", PORTRAIT_BOX],
  ["ui-login-desktop.png", "Log in with email or Google (desktop)", PORTRAIT_BOX],
  ["ui-home-phone.png", "Home page at phone size", PHONE_BOX],
  ["ui-search-phone.png", "Search at phone size", PHONE_BOX],
  ["ui-profile-phone.png", "Creator profile at phone size", PHONE_BOX],
];

/**
 * A run of numbered sub-headings, each with one figure on its own page.
 * `first` is set when the run starts straight after an appendix heading,
 * so the first figure gets a shorter box to share the page.
 */
function figurePages(letter, startAt, items, captionOf, box = PORTRAIT_BOX) {
  return items.flatMap(([file, name, own], i) => [
    ...(i === 0 ? [] : [pageBreak()]),
    H3(`${letter}.${startAt + i} ${name}`),
    ...figure(file, captionOf(name), i === 0 ? { maxW: (own || box).maxW, maxH: Math.min((own || box).maxH, 700) } : own || box),
  ]);
}

/** Lower-case the first letter, for captions built from titles. */
const lc = (s) => s.charAt(0).toLowerCase() + s.slice(1);

/** Monospace lines (the repository tree), left-aligned like code. */
const code = (text) => text.split("\n").map((line) => new Paragraph({
  alignment: AlignmentType.LEFT,
  spacing: { before: 0, after: 0, line: 240 },
  children: [new TextRun({ text: line || " ", font: "Consolas", size: 18 })],
}));

// ------------------------------------------------------------------ body

const body = [
  // 1 -----------------------------------------------------------------
  H1("1. Introduction"),
  H2("1.1 Background of the Project and the Web and Mobile Domain"),
  P("PhotoSathi (\"photo companion\") is a web and mobile marketplace where people in Nepal find, compare, book and review photographers, videographers, studios, editors, drone pilots and influencers. Clients search by shoot type, district, NPR budget and date, chat with creators and send booking requests. Price, dates, delivery, payments and deliverables are recorded against each booking, and only the client of a completed booking can review it. One Django REST API serves a Next.js website and a React Native app for Android and iOS."),
  P("**Industry and trends.** Online marketplaces are two-sided platforms that become more useful to each side as the other grows {{Rochet03}}, and freelance marketplaces have grown steadily worldwide {{Kassi18}}. Most of them, however, sell work delivered online, while a photographer must be at a place on a fixed day. Current web applications separate the interface from a shared REST API that many clients can use {{Fielding02}}, and frameworks such as Next.js render pages on the server so they load fast and can be found by search engines {{Riva22}}. On mobile, cross-platform frameworks let one code base serve Android and iOS {{BiornHansen18}}, and React Native does this with native components {{Eisenman17}}."),
  P("**Target platforms.** PhotoSathi targets desktop and phone browsers through the website, and Android and iOS through one cross-platform app."),
  P("**Market context.** Wedding dates in Nepal follow astrology, and only 11 of the 27 *nakshatras* suit a wedding, so many couples marry on the same few days of *Mangsir* {{Budhathoki20}}. Creators are likely to face the same peaks, which the survey will measure. In October 2026 Nepal had about 14.9 million internet users, and Facebook could reach about 15.0 million people against 5.10 million for Instagram {{Kemp26}}. DataReportal warns that these are estimates of reach, not exact counts. Since April 2025 the Electronic Commerce Act has required even individual sellers on Facebook, Instagram, TikTok and WhatsApp to register, yet only 950 businesses had registered by the July deadline {{KPost25}}. Most selling through social media therefore remains informal."),

  H2("1.2 Problem Statement"),
  P("Hiring a creative professional in Nepal is scattered, informal and based on trust that cannot be checked. Prices hide behind \"DM for price\", no calendar shows who is free, and price, dates and advance are agreed in private chats. Social media is also where most online fraud is reported. In 2024/25 the Nepal Police Cyber Bureau registered 18,926 cybercrime cases, 7,723 of them financial scams, and Facebook and Messenger were linked to 9,829 incidents {{Ray25}}. These figures cover all online crime, but they show the risk of paying an advance to a stranger found through a post."),
  P("Three illustrative cases show the difficulties users face, and the survey will test them:"),
  ...bullets([
    "**A client planning a wedding.** Sita messages twelve photographers for a *Mangsir* date. Five reply \"DM for price\", three are booked and two raise their quote for a second day. She pays an advance through eSewa, and the photos arrive late and fewer than expected, with no record of what was agreed.",
    "**A studio on a peak date.** Ramesh has three weddings on one day and staff for two. He hires a freelancer by phone, they later disagree about travel costs, and he has no record of crew pay.",
    "**A business hiring an influencer.** A clothing brand pays an account with 40,000 followers and gets almost no orders. Fake followers are created to inflate an account's numbers {{Cresci15}}, and nothing helps a small business check them.",
  ]),
  P("**Why a solution is needed.** Reputation systems let strangers trade online {{Resnick02}}, trust affects whether people buy {{Gefen03}}, and reviews change sales and bookings {{Chevalier06}} {{AndersonM12}}. Reviews are also manipulated when anyone may post them {{Mayzlin14}}. A hiring platform for Nepal therefore needs recorded agreements and reviews that only real customers can write."),

  H2("1.3 Existing Solutions"),
  P("The solutions in Table 1 were reviewed in November 2026 by using each one's public website and app. Facebook and Instagram give free reach but no prices, dates, booking record or checked reviews. Fiverr and Upwork record orders and reviews, but they suit remote work, charge commission and do not use NPR or Nepal's districts. Xito Events, a Nepali start-up, lists studios and venues but stops at the enquiry. Appendix I summarises the analysis."),
  ...table(
    ["Feature", "Facebook / Instagram", "Fiverr / Upwork", "Xito Events", "PhotoSathi"],
    [
      ["Search by shoot type and district", "No", "Partly (category only)", "Yes", "Yes"],
      ["Prices shown before contact", "Rarely", "Yes (in USD)", "Partly", "Yes (in NPR)"],
      ["Who is free on a date", "No", "No", "No", "Yes"],
      ["Recorded booking and agreed price", "No", "Yes", "No", "Yes"],
      ["Reviews only from completed bookings", "No", "Yes", "Not seen", "Yes"],
      ["Payments recorded and confirmed", "No", "Held by the platform", "No", "Recorded, not held"],
      ["Studio hires freelance crew", "No", "No", "No", "Yes"],
      ["Influencer follower checks", "No", "No", "No", "Yes (admin check)"],
      ["Bikram Sambat dates and NPR", "No", "No", "Partly", "Yes"],
      ["Website and mobile app", "Yes", "Yes", "Website", "Yes"],
    ],
    [2526, 1600, 1700, 1500, 1700],
    "Feature analysis of existing solutions (author's review, November 2026)",
  ),

  H2("1.4 Research Gap"),
  P("No reviewed solution covers the whole journey of hiring a creative professional for an event in Nepal. Social media stops at the first message, global marketplaces serve remote work, and the local directory stops at the enquiry. PhotoSathi fills the gap in five ways:"),
  ...bullets([
    "**Availability first:** clients ask who is free on their date, and the server refuses double-bookings.",
    "**Verified trust:** only clients of completed bookings can review, and follower counts stay self-reported until an administrator checks them.",
    "**One record per booking:** request, counter-offer, agreed price, delivery link, payments and deliverables, confirmed by both sides.",
    "**Built for Nepal:** NPR prices, Bikram Sambat dates, all 77 districts and Nepali-script search.",
    "**Studios and teams without commission:** studios hire crew through the same flow, and payments are recorded, not processed.",
  ]),

  H2("1.5 Proposed Solution Overview"),
  P("PhotoSathi is one marketplace with a website and an Android and iOS app, all thin clients of one Django REST API that holds every rule. Its main features are search and comparison, the booking flow with availability, real-time and group chat, delivery and payment records, verified reviews, studio teams and freelancer hiring, a CRM with quotes and invoices, and an administration area. A working prototype was accepted by the supervisor on 23 November 2026 (Appendix A shows its screens). Clients gain prices, availability and a recorded agreement before they pay, creators and studios gain qualified enquiries and no double-bookings, businesses gain checked influencer audiences, and administrators gain one record of every booking and review."),

  // 2 -----------------------------------------------------------------
  H1("2. Aim and Objectives"),
  H2("2.1 Project Aim"),
  P("To design, develop and evaluate a web and mobile marketplace that lets clients in Nepal find, compare, book and review creative professionals, with every booking recorded and every review linked to a completed booking. The primary user objective is to book a suitable, available creator in one place, faster than through social media. The primary business objective is that creators and studios receive better enquiries and keep reliable records of bookings, payments and crew."),
  H2("2.2 Project Objectives"),
  P("Table 2 lists the SMART objectives. The functional objectives F1 to F10 cover accounts and roles, profiles and portfolios, search and comparison, booking with availability, chat, delivery and payment records, reviews, studios and crew hiring, the CRM, and administration. The non-functional objectives set targets for performance, usability (SUS of at least 68), accessibility (WCAG AA), security, reliability, compatibility and maintainability. Appendix H specifies both with acceptance checks."),
  ...table(
    ["No.", "Objective", "Measure of success", "Deadline"],
    [
      ["O1", "Confirm the problem with primary research", "30 clients and 30 creators surveyed, 3 to 5 interviews, H1 to H7 analysed", "10 Jan 2027"],
      ["O2", "Review the literature on marketplaces, trust and agile methods", "At least 8 academic sources critically reviewed", "8 Jan 2027"],
      ["O3", "Model the system", "UML, ER and architecture diagrams cover every flow", "4 Dec 2026"],
      ["O4", "Build the MVP on one API for web and mobile", "Every functional objective in Appendix H works on the website and the app", "7 Mar 2027"],
      ["O5", "Enforce trust rules on the server", "Booking and review rules covered by automated tests", "31 Jan 2027"],
      ["O6", "Test and secure the system", "Over 300 tests pass in CI, no open high-risk security issue", "31 Mar 2027"],
      ["O7", "Evaluate usability with real users", "5 to 8 users, 80% task success, mean SUS of at least 68", "26 Mar 2027"],
      ["O8", "Deploy the system", "Live over HTTPS, app test builds installed by testers", "11 Apr 2027"],
    ],
    [700, 2800, 3926, 1600],
    "SMART objectives",
  ),

  // 3 -----------------------------------------------------------------
  H1("3. Expected Outcomes and Deliverables"),
  H2("3.1 Expected Outcomes"),
  P("Clients should spend less time finding a creator, know prices and availability before the first message and keep a record of what was agreed. Creators and studios should receive fewer wasted enquiries, avoid double-bookings and know what each job earned after crew costs. Reviews tied to completed bookings address the manipulation described by Mayzlin, Dover and Chevalier {{Mayzlin14|n}}."),
  H2("3.2 Functional Deliverables"),
  P("The functional deliverables are the features F1 to F10 (Appendix H), plus notifications, the influencer listing with its 5,000-follower rule, and a rules-based assistant that turns a plain-language request into search filters."),
  H2("3.3 Technical Deliverables"),
  ...table(
    ["Deliverable", "Description"],
    [
      ["Source code", "Back end, website and app in one private GitHub repository"],
      ["APIs and back-end services", "REST API, WebSocket chat, scheduled jobs and email (Appendix D)"],
      ["Database design", "PostgreSQL schema of 33 models (Appendix C)"],
      ["Website", "Next.js website for desktop and phone browsers"],
      ["Mobile app", "React Native app built with Expo, delivered as Android and iOS test builds"],
      ["Deployment", "Docker Compose, Nginx with HTTPS, database backups"],
      ["Test suite", "API, rule and attack tests run on every push"],
    ],
    [2400, 6626],
    "Technical deliverables",
  ),
  H2("3.4 Documentation Deliverables"),
  P("The documentation deliverables are a user manual with screenshots, a developer guide for running, testing and deploying the system, API documentation for every endpoint (summarised in Appendix D), and a technical specification of requirements, architecture and data model (summarised in Appendix H)."),

  // 4 -----------------------------------------------------------------
  H1("4. Methodology"),
  H2("4.1 Development Methodology"),
  P("Waterfall completes each phase before the next and suits stable requirements {{Sommerville16}}, while agile methods deliver working software in short iterations and expect change {{Pressman20}}. PhotoSathi's requirements will change after the survey and each supervisor meeting, so an agile method fits better. Extreme Programming relies on pair programming {{Beck04}}, and Kanban has no fixed iterations to review {{Anderson10}}. **Scrum** was chosen because each sprint ends with a working increment that can be shown {{Rubin12}}."),
  P("Scrum is adapted for a single developer. Requirements are written as user stories {{Cohn04}} in a Trello product backlog and ranked with MoSCoW priorities {{Clegg94}}. Each sprint starts with sprint planning and ends with a demonstration at the weekly supervisor meeting, which acts as the sprint review. Lessons go into a dated decision log, which serves as the retrospective."),
  P("Table 4 shows the sprint plan by feature and how far development has come. Sprints 1 and 2 were short and fast because the core design was already clear. Sprints 3 to 5 react to security review, survey results and real-device testing."),
  ...table(
    ["Sprint", "Dates", "Features in the increment", "Status"],
    [
      ["Sprint 1", "28 Oct to 1 Nov 2026", "Accounts and Google sign-in, profiles and portfolios, search and compare, booking flow, chat, reviews, studios and freelancer hiring, payments, deliverables, availability calendar, first mobile app", "Done"],
      ["Sprint 2", "2 to 23 Nov 2026", "Influencers and businesses, multi-day bookings and Who's free, notifications, Bikram Sambat dates, rules-based assistant, business manager, CRM with quotes and invoices", "Done"],
      ["Sprint 3", "24 Nov to 20 Dec 2026", "Assistant evaluation, attack tests and security fixes, keyboard and screen-reader accessibility", "In progress"],
      ["Sprint 4", "13 Jan to 7 Feb 2027", "Changes from the survey, mobile app tested and fixed on real Android and iOS phones", "Planned"],
      ["Sprint 5", "8 Feb to 7 Mar 2027", "Features agreed with the supervisor, end-to-end tests, performance tuning, feature freeze", "Planned"],
    ],
    [1200, 2000, 4626, 1200],
    "Sprint plan and development progress",
  ),
  P("**Research and evaluation.** A mixed-methods design is used {{Saunders19}}. Questionnaires for clients and creators test hypotheses H1 to H7 (Appendix J), and interviews with 3 to 5 creators add depth. Usability tests with 5 to 8 participants follow the model of Nielsen and Landauer {{Nielsen93|n}}, in which a small group finds most problems. Participants complete the System Usability Scale {{Brooke96}}, scored against benchmarks that place the average at 68 {{Bangor08}} {{Lewis18}}. Security is tested with the methods of Stuttard and Pinto {{Stuttard11|n}}, and defects are found early by testing inside every sprint {{Myers11}}."),

  H2("4.2 Web and Mobile Development Framework and Stack"),
  P("The back end uses Python with Django and Django REST Framework, because Django includes an admin area, authentication and a database layer, with Django Channels and Redis for live chat and PostgreSQL 16 for data and full-text search. Both clients use TypeScript: Next.js and React for the website {{Riva22}} and React Native with Expo for the app {{Eisenman17}}. Docker, Nginx and GitHub Actions give the same environment in development and production. Appendix H compares each choice with its alternatives."),
  P("**Target browsers and platforms.** The website targets the latest Chrome, Edge, Firefox and Safari, with layouts tested from 360 px wide. The app targets Android and iOS and is tested on a real Android phone and a borrowed iPhone. The stack was chosen because one API with two thin clients means each rule is written once, cross-platform code cuts three platforms to two code bases, and every part is free and widely documented."),

  // 5 -----------------------------------------------------------------
  H1("5. Resource Requirements"),
  H2("5.1 Software Resources"),
  ...table(
    ["Category", "Resource", "Use"],
    [
      ["Development tools", "Visual Studio Code, Git and GitHub, Docker Desktop", "Coding, version control and running the whole system locally"],
      ["Testing frameworks and tools", "Django test runner, GitHub Actions, ESLint, TypeScript checks, contrast checker", "Automated API and rule tests on every push, code checks, accessibility checks"],
      ["Security testing", "Attack tests in the test suite and a manual security review", "Finding injection, access-control and session weaknesses"],
      ["Design tools", "Figma (free plan), and the diagram scripts in docs/diagrams", "Wireframes and mockups, and UML, WBS and Gantt diagrams kept in version control"],
      ["Back-end services", "Free cloud tier or college server, Google sign-in, Gmail SMTP", "Hosting for testers, sign-in with Google, verification and password-reset emails"],
      ["Project and research tools", "Trello, Google Forms, Microsoft Word", "Sprint board, surveys, and reports with Word's reference manager"],
    ],
    [2000, 3500, 3526],
    "Software resources",
  ),
  H2("5.2 Hardware Resources"),
  ...table(
    ["Resource", "Use"],
    [
      ["Personal laptop able to run Docker", "Development, running the full system locally, and writing reports"],
      ["Android phone", "Testing the mobile app on a real Android device"],
      ["Borrowed iPhone", "Testing the mobile app on a real iOS device"],
      ["Android emulator and phone-size browser view", "Quick checks of screen sizes between real-device tests"],
      ["Linux server (free cloud tier or college server)", "Hosting the API and website so that testers can reach them"],
    ],
    [3600, 5426],
    "Hardware resources",
  ),
  H2("5.3 Budget Estimation"),
  P("Every resource is free, open source or already owned. Software licences, hosting, devices, third-party APIs and app store fees all cost NPR 0, because testers install the app through Expo instead of a store. Appendix G breaks the budget down item by item."),

  SPLIT, // sections 6 to 8 go on landscape pages so the charts can be read
  // 6 -----------------------------------------------------------------
  H1("6. Work Breakdown Structure"),
  ...figure("11-wbs.png", "Work Breakdown Structure of PhotoSathi, organised by Scrum phases", LANDSCAPE_BOX),
  P("The Work Breakdown Structure (Figure 1) splits the project into packages small enough to plan and track {{PMI21}}. Level 1 is the whole project. Level 2 follows Scrum: initiation and product backlog, Sprint 0 design, development sprints, testing, release, documentation and Scrum management. Development and testing share a dashed frame because they repeat in every sprint. The Gantt chart in Section 8 gives the dates of every package."),

  // 7 -----------------------------------------------------------------
  H1("7. Milestones Listing"),
  P("Table 7 lists the development milestones and how far each one has come. Project week 1 starts on Monday 26 October 2026.", { keepNext: true }),
  ...table(
    ["No.", "Milestone", "Week", "Date", "Status"],
    [
      ["M1", "Core marketplace working on the API, website and mobile app: search, booking, chat, reviews", "Week 1", "1 Nov 2026", "Done"],
      ["M2", "Studio, influencer, business manager and CRM features complete, prototype accepted by the supervisor", "Week 5", "23 Nov 2026", "Done"],
      ["M3", "Security hardening, attack tests in CI and assistant evaluation complete", "Week 8", "20 Dec 2026", "In progress"],
      ["M4", "Product backlog updated from survey results", "Week 12", "12 Jan 2027", "Planned"],
      ["M5", "Mobile app working on real Android and iOS phones", "Week 15", "7 Feb 2027", "Planned"],
      ["M6", "Feature freeze: agreed features and end-to-end tests complete (alpha)", "Week 19", "7 Mar 2027", "Planned"],
      ["M7", "Beta release to test users, usability testing complete", "Week 22", "26 Mar 2027", "Planned"],
      ["M8", "Production deployment and app test builds released", "Week 24", "11 Apr 2027", "Planned"],
      ["M9", "Version 1.0: bugs from monitoring fixed", "Week 27", "30 Apr 2027", "Planned"],
    ],
    wide([700, 4626, 1000, 1500, 1200]),
    "Development milestones",
  ),

  // 8 -----------------------------------------------------------------
  H1("8. Project Gantt Chart"),
  P("Figures 2 and 3 show every activity of the Work Breakdown Structure on one timeline, with its dates, length and the people it needs.", { keepNext: true }),
  ...figure("16-gantt-part1.png", "Gantt chart, part 1: initiation, design and development sprints", { maxW: 920, maxH: 450 }),
  // No page break: part 1 fills its page, so part 2 starts a new page by itself.
  ...figure("16-gantt-part2.png", "Gantt chart, part 2: testing, release, documentation, Scrum management and milestones", { maxW: 920, maxH: 400 }),
  P("The Who column is the resource allocation: the developer works full time, supervisors join planning and reviews, respondents join the survey and test users join usability testing. Blue arrows show finish-to-start dependencies, for example Sprint 4 cannot start until the backlog is updated from the survey. The critical path, outlined in red, runs from the survey through Sprints 4 and 5 to user testing and the final report, so slow survey responses would delay everything after them (risk R2, Appendix F). Solid bars show work done by 7 December 2026."),

  SPLIT,
  // 9 -----------------------------------------------------------------
  ...stopCounting(),
  H1("9. Bibliography and References"),
  // Replaced after packing by Word's BIBLIOGRAPHY field (see bibliography()).
  new Paragraph({ style: "Bibliography", children: [new TextRun("{{BIBLIOGRAPHY}}")] }),

  // 10 ----------------------------------------------------------------
  H1("10. Appendices"),
  H2("Appendix A: Preliminary UI/UX Mockups and Wireframes"),
  P("The screens below are from the working prototype, captured from the development system with demo data. They show the website at desktop size and at phone size. The mobile app uses the same layouts and the same API. The banner at the top of each screen marks the content as demo data. The five planes of user experience described by Garrett {{Garrett11|n}}, from strategy and scope to structure, skeleton and surface, will be used to review these screens with the survey results before Sprint 3."),
  ...figurePages("A", 1, SCREENS, (name) => `Prototype screen: ${lc(name)}`),
  pageBreak(),
  H2("Appendix B: System Architecture Diagrams"),
  H3("B.1 System Architecture"),
  ...figure("17-architecture.png", "System architecture of PhotoSathi", { maxW: 600, maxH: 660 }),
  P("The website and the mobile app reach the system through Nginx over HTTPS. Page requests go to the Next.js server and API and WebSocket requests go to the Django API, which holds every rule. PostgreSQL stores the data, Redis carries live chat messages between server processes, and portfolio photos are stored as WebP files. Finished photos and videos stay on the creator's own cloud drive and only the link is stored."),
  pageBreak(),
  H3("B.2 Use Case Diagram"),
  ...figure("10-use-case.png", "Use case diagram of PhotoSathi", { maxW: 600, maxH: 640 }),
  P("Generalization keeps the diagram readable. Registered User inherits from Visitor, and Client, Creator and Admin inherit from Registered User, so login and chat are drawn once. Studio and Influencer inherit every creator use case, and Login with Email and Login with Google are the two kinds of Login."),
  pageBreak(),
  ...figurePages("B", 3, ACTIVITY_DIAGRAMS, (name) => `Activity diagram: ${lc(name)}`),
  pageBreak(),
  ...figurePages("B", 3 + ACTIVITY_DIAGRAMS.length, JOURNEY_DIAGRAMS, (name) => `User journey: ${lc(name)}`),

  SPLIT, // the ER diagrams need a landscape page
  H2("Appendix C: Database Schema (ER Diagrams)"),
  ...figure("18-er-core.png", "ER diagram of the core marketplace (crow's foot notation)", { maxW: 920, maxH: 500 }),
  // No page break here: the core diagram fills its page, so the next figure
  // starts a new page by itself (a break would leave a blank page).
  ...figure("19-er-business.png", "ER diagram of the studio back office", { maxW: 920, maxH: 390 }),
  P("The schema follows the normalisation and relationship rules of Hoffer, Ramesh and Topi {{Hoffer19|n}}. The core marketplace (Figure 28) centres on the user, the creator profile and the booking. A booking links a client to a creator, may point to a package, and may point to another booking when a studio hires crew for its own client job. Payments, deliverables and one review hang off each booking. The studio back office (Figure 29) keeps a studio's clients, jobs, staff assignments, tasks, money and quotes or invoices. The full schema has 33 models across nine Django apps."),

  SPLIT,
  H2("Appendix D: API Specification and Endpoint Documentation"),
  P("Every endpoint is under /api/v1/ and returns JSON. The website signs in with secure cookies and the mobile app uses JSON Web Tokens. Permissions are checked on the server for every request. The tables below group the main endpoints by area. Owner means the results are limited to the signed-in user's own records."),
  ...table(
    ["Method", "Endpoint", "Purpose", "Access"],
    [
      ["POST", "auth/register/, auth/login/, auth/google/, auth/logout/", "Sign up, log in with email or Google, log out", "Public"],
      ["POST", "auth/token/, auth/token/refresh/", "JSON Web Tokens for the mobile app", "Public"],
      ["GET, PATCH", "auth/me/", "Read or update the signed-in account", "Signed in"],
      ["POST", "auth/verify-email/, auth/password-reset/", "Verify an email address, reset a password", "Public"],
      ["GET", "creators/, creators/<id>/", "Search and list creators, view one profile", "Public"],
      ["GET, PATCH", "creators/me/ and me/packages, albums, photos, videos", "Manage own profile and portfolio", "Creator, owner"],
      ["GET", "creators/<id>/availability/", "Busy days of a creator", "Public"],
      ["GET, POST, DELETE", "favourites/", "Save and unsave creators", "Signed in, owner"],
    ],
    [1300, 3400, 2826, 1500],
    "API endpoints: accounts and creators",
  ),
  ...table(
    ["Method", "Endpoint", "Purpose", "Access"],
    [
      ["GET, POST", "bookings/", "List own bookings, send a booking request", "Signed in, hiring roles to create"],
      ["POST", "bookings/<id>/accept, decline, counter, cancel, deliver, complete/", "Move a booking through its state machine", "Party to the booking"],
      ["GET, POST", "bookings/<id>/payments/, bookings/<id>/deliverables/", "Record payments and deliverables", "Party to the booking"],
      ["POST", "payments/<id>/confirm/", "The other side confirms a payment", "Party to the booking"],
      ["POST", "bookings/<id>/review/, reviews/<id>/reply/", "Review a completed booking, reply as the creator", "Client, creator"],
      ["GET", "creators/<id>/reviews/", "Reviews of a creator", "Public"],
      ["GET, POST", "quotes/", "Ask several creators for a price", "Hiring roles"],
      ["GET", "insights/", "Booking and income statistics, CSV export", "Signed in"],
    ],
    [1300, 3400, 2826, 1500],
    "API endpoints: bookings, payments and reviews",
  ),
  ...table(
    ["Method", "Endpoint", "Purpose", "Access"],
    [
      ["GET, POST", "conversations/, conversations/<id>/messages/", "Open a chat, load and send messages", "Participant"],
      ["WebSocket", "ws/chat/<id>/, ws/projects/<id>/", "Live one-to-one and project group chat", "Participant, signed token"],
      ["GET, POST", "projects/, projects/<id>/messages/", "Team projects and their group chat", "Owner or crew"],
      ["POST", "reports/", "Report a creator, review or booking", "Signed in"],
      ["GET, POST", "notifications/, notifications/read/", "Notification bell", "Signed in"],
      ["GET, POST", "ai/search/, ai/for-you/, ai/team/", "Rules-based assistant: plain-language search, suggestions, team matching", "Public or signed in"],
      ["CRUD", "business/jobs, clients, tasks, money, stock, documents", "Studio back office", "Creator, owner"],
      ["GET", "business/documents/<id>/pdf/", "Quote or invoice as PDF", "Creator, owner"],
    ],
    [1300, 3400, 2826, 1500],
    "API endpoints: chat, projects, assistant and business",
  ),

  H2("Appendix E: Preliminary Code Repository Structure"),
  P("The repository holds the three parts of the system and their documentation. The tree below shows the main folders."),
  ...code(`photo-app/
├── backend/                Django API (Python 3.12)
│   ├── config/             settings, URLs, ASGI routing, health check
│   ├── accounts/           users, roles, JWT and cookie sign-in, admin OTP
│   ├── creators/           profiles, portfolios, packages, studio teams
│   ├── bookings/           bookings, quotes, payments, deliverables
│   ├── reviews/            ratings and replies
│   ├── chat/               one-to-one chat and WebSocket consumer
│   ├── projects/           team projects and group chat
│   ├── business/           studio CRM, money, stock, quotes and invoices
│   ├── moderation/         reports
│   ├── notifications/      notification bell
│   ├── assistant/          rules-based search and suggestions
│   ├── evals/              assistant evaluation data
│   └── redteam/            security attack tests
├── web/                    Next.js website (TypeScript)
│   ├── src/app/            pages: creators, bookings, business ...
│   ├── src/components/     shared interface components
│   └── src/lib/            API client and helpers
├── mobile/                 React Native app with Expo (TypeScript)
│   ├── src/app/            screens and tab navigation
│   ├── src/components/     shared interface components
│   └── src/lib/            API, sign-in and theme helpers
├── deploy/nginx.conf       production reverse proxy
├── docs/                   diagrams, proposal, AI and security reports
├── scripts/backup-db.sh    database backup
├── docker-compose.yml      development stack
└── docker-compose.prod.yml production stack`),

  H2("Appendix F: Risk Assessment and Mitigation Strategies"),
  P("Table 11 lists the main risks, how likely they are, how much harm they would cause, and the mitigation for each. Likelihood and impact are rated low, medium or high, and any risk rated high on either scale is reviewed at every supervisor meeting."),
  ...table(
    ["ID", "Risk", "Likelihood", "Impact", "Mitigation strategy"],
    [
      ["R1", "Scope creep: new features delay testing and reports", "High", "High", "Features are ranked with MoSCoW priorities {{Clegg94}}. Every new feature is agreed with the supervisor first, and features are frozen at M6."],
      ["R2", "Too few survey responses", "Medium", "High", "Share the survey through photographer Facebook groups, studios and the college, and extend the window if needed. Interviews add depth."],
      ["R3", "Mobile app fails on real phones", "Medium", "Medium", "Test on an Android phone early in Sprint 3 and borrow an iPhone. The website covers every feature."],
      ["R4", "Security breach or personal data leak", "Low", "High", "Hashed passwords, rate limits, role checks, attack tests kept in CI, and location data removed from photos"],
      ["R5", "Fake reviews or inflated follower counts", "Medium", "Medium", "Reviews only after a completed booking. Follower numbers labelled self-reported until an admin checks them."],
      ["R6", "A free external service changes (Google sign-in, email)", "Low", "Medium", "Each service is set in configuration, and the system still works without it."],
      ["R7", "Laptop failure or data loss", "Low", "High", "Code pushed to GitHub daily, with regular database backups"],
      ["R8", "Deadlines from other modules clash with sprints", "Medium", "High", "Sprints with buffer weeks. The Gantt chart is reviewed weekly with the supervisor."],
    ],
    [600, 2300, 1100, 1000, 4026],
    "Risk register",
  ),
  P("**Constraints.** The project has one academic year with fixed deadlines, no budget, and a single developer who is also the researcher and tester. PhotoSathi will not hold or move money, because a live payment gateway needs business approval outside the project's control. Instagram and TikTok do not let other websites read follower counts without a reviewed developer app, so these numbers are self-reported and checked by an administrator. Survey and interview participants must give informed consent, answers will be anonymous, and the college's ethics process must be completed before data is collected."),

  H2("Appendix G: Detailed Budget Breakdown"),
  ...table(
    ["Item", "Type", "Cost to the project (NPR)", "Note"],
    [
      ["Python, Django, Django REST Framework, Channels", "Software", "0", "Open source"],
      ["Node.js, Next.js, React, React Native, Expo", "Software", "0", "Open source"],
      ["PostgreSQL, Redis, Nginx, Docker", "Software", "0", "Open source, Docker Desktop free for personal use"],
      ["Visual Studio Code, Git, GitHub (private repository)", "Software", "0", "Free"],
      ["GitHub Actions", "Service", "0", "Free minutes for private repositories"],
      ["Trello, Google Forms, Figma", "Software", "0", "Free plans"],
      ["Microsoft Word", "Software", "0", "College licence"],
      ["Hosting for testers", "Service", "0", "Free cloud tier or college server"],
      ["Google sign-in, Gmail SMTP", "Service", "0", "Within free limits"],
      ["Laptop", "Hardware", "0", "Already owned"],
      ["Android phone", "Hardware", "0", "Already owned"],
      ["iPhone for testing", "Hardware", "0", "Borrowed"],
      ["Google Play and Apple App Store accounts", "Service", "0", "Not needed: no store release. Google charges a one-time US$25 and Apple US$99 a year if the app is published later."],
      ["Domain name", "Service", "0", "Not needed: testers use the server address"],
      ["**Total**", "", "**0**", ""],
    ],
    [3400, 1200, 1600, 2826],
    "Detailed budget breakdown",
  ),

  H2("Appendix H: Technical Specifications and Requirements"),
  P("Table 13 gives the functional requirements and Table 14 the non-functional requirements, each with the check that shows it is met. Table 15 explains the choice of each technology, and Table 16 gives the technical specification."),
  ...table(
    ["ID", "The system shall let", "Acceptance check"],
    [
      ["F1", "users register and log in with email or Google, with roles for client, creator, studio and admin", "Email must be verified before booking. Wrong role is refused by the API."],
      ["F2", "creators manage a profile, portfolio albums, packages in NPR and busy days", "Photos are compressed to WebP on the server. Location data is removed."],
      ["F3", "anyone search and filter creators, and compare two side by side", "Filters for shoot type, district, budget, rating, service and free date return correct results"],
      ["F4", "clients send booking requests, and creators accept, decline or counter-offer", "A booking on a busy day is refused. Every status change follows the state machine."],
      ["F5", "clients and creators chat in real time, and teams chat in a project group", "Messages arrive live over WebSocket and are stored. Blocked users cannot message."],
      ["F6", "both sides record deliveries, deliverables and payments", "A payment counts only after the other side confirms it"],
      ["F7", "clients review completed bookings, and creators reply", "A review needs a completed booking and a reason of at least 30 characters"],
      ["F8", "studios manage a team and hire freelancers for a client job", "The freelancer does not see the client. The client does not see crew costs."],
      ["F9", "creators and studios use a CRM with quotes, invoices and insights", "Quotes and invoices export as PDF. Exported CSV files cannot run formulas."],
      ["F10", "administrators verify creators, check followers and handle reports", "Only admin accounts reach the admin area, which needs a one-time code"],
    ],
    [600, 4200, 4226],
    "Functional objectives",
  ),
  ...table(
    ["Quality", "Objective", "Target and how it is measured"],
    [
      ["Performance", "Search and profile pages respond quickly on the demo data", "API search responds in under 500 ms at the 95th percentile. Public pages are rendered on the server."],
      ["Usability", "New users can complete the main tasks without help", "Task success of at least 80% and a mean SUS score of at least 68 in usability tests"],
      ["Accessibility", "Text and controls are readable and reachable for everyone", "Every colour pair passes WCAG AA contrast, checked by a script. Visible focus and 40 px touch targets."],
      ["Security", "Accounts and personal data are protected", "Hashed passwords, rate limits, role checks on every endpoint, and attack tests kept in continuous integration"],
      ["Reliability", "Rules hold whichever client is used", "All rules live in the API, and more than 300 automated tests run on every push"],
      ["Compatibility", "The system works where users are", "Latest Chrome, Edge, Firefox and Safari, phone screens from 360 px wide, and Android and iOS through one app"],
      ["Maintainability", "The code can be understood and extended", "Every file, class and function documented, and every design decision recorded with its date and reason"],
    ],
    [1700, 3200, 4126],
    "Non-functional objectives",
  ),
  ...table(
    ["Layer", "Choice", "Why it was selected", "Alternatives considered"],
    [
      ["Back-end API", "Django 5.2 and Django REST Framework", "Built-in admin, authentication and ORM. One API keeps every rule in one place for web and mobile.", "Node.js with Express (more to build by hand), Laravel"],
      ["Real-time chat", "Django Channels and Redis", "WebSockets inside the same Django project and permissions", "Firebase (data held by a third party)"],
      ["Database", "PostgreSQL 16", "Relational data for bookings and payments, with built-in full-text search and date arrays", "MySQL, MongoDB (weaker for related records)"],
      ["Website", "Next.js 15, React 19, Tailwind CSS 4", "Server rendering for fast pages that search engines can index", "Plain React (no server rendering), Angular"],
      ["Mobile app", "React Native with Expo", "One code base for Android and iOS with native components", "Flutter (Dart, a second language), separate Swift and Kotlin apps"],
      ["Deployment", "Docker, Nginx, GitHub Actions", "The same environment in development and production, HTTPS, and tests on every push", "Manual server set-up"],
    ],
    [1500, 2100, 3126, 2300],
    "Technology stack and rationale",
  ),

  ...table(
    ["Item", "Specification"],
    [
      ["Back end", "Python 3.12, Django 5.2, Django REST Framework 3.18, Django Channels 4, Uvicorn (ASGI)"],
      ["Database and cache", "PostgreSQL 16 with full-text search, Redis 7 as the channel layer"],
      ["Website", "Next.js 15, React 19, TypeScript 5, Tailwind CSS 4"],
      ["Mobile app", "Expo SDK 58, React Native 0.88, TypeScript, expo-router"],
      ["Authentication", "Email and password or Google sign-in, secure cookies on the web, JSON Web Tokens in the app, one-time codes for the admin area"],
      ["Media", "Photos converted to WebP on the server, location data removed, finished work delivered as cloud-drive links"],
      ["Deployment", "Docker Compose, Nginx 1.27 with HTTPS, GitHub Actions running tests on every push, scheduled database backups"],
      ["Localisation", "NPR currency, Bikram Sambat and AD dates, all 77 districts of Nepal, Nepali-script search"],
    ],
    [2400, 6626],
    "Technical specification",
  ),

  H2("Appendix I: Competitive Analysis Summary"),
  ...table(
    ["Solution", "Strengths", "Weaknesses for this market", "What PhotoSathi takes from it"],
    [
      ["Facebook and Instagram", "Free, huge reach, where clients already look", "No prices, dates, booking record or checked reviews. Most reported online fraud happens here {{Ray25}}.", "Social links on profiles, so creators keep their audience"],
      ["Fiverr and Upwork", "Packages, recorded orders, reviews from completed orders", "Built for remote work, foreign currency, commission on every order", "Fixed packages and reviews tied to completed work"],
      ["Xito Events", "Local, lists studios and venues", "Stops at the enquiry. No booking flow or recorded agreement.", "Shows local demand, so PhotoSathi focuses on what happens after the enquiry"],
      ["Studio wedding sites", "Clear package lists", "One business only, no comparison", "Package and price display"],
    ],
    [1700, 2300, 2726, 2300],
    "Competitive analysis summary",
  ),

  H2("Appendix J: Survey Hypotheses and Draft Questions"),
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

// ------------------------------------------------------------------ Word citations

const BIB_NS = "http://schemas.openxmlformats.org/officeDocument/2006/bibliography";
const xmlEsc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const guid = () => `{${crypto.randomUUID().toUpperCase()}}`;
const byTag = new Map(SOURCES.map((s) => [s.tag, s]));

/** One <b:Source> for Word's source manager. */
function sourceXml(s) {
  const el = (name, v) => (v ? `<b:${name}>${xmlEsc(v)}</b:${name}>` : "");
  const people = (list) => `<b:NameList>${list.map((p) => `<b:Person>${el("Last", p.last)}${el("First", p.first)}${el("Middle", p.middle)}</b:Person>`).join("")}</b:NameList>`;
  const author = s.corporate ? `<b:Author><b:Corporate>${xmlEsc(s.corporate)}</b:Corporate></b:Author>` : `<b:Author>${people(s.authors)}</b:Author>`;
  const editor = s.editors ? `<b:Editor>${people(s.editors)}</b:Editor>` : "";
  const [ya, ma, da] = s.accessed || [];
  return `<b:Source><b:Tag>${s.tag}</b:Tag><b:SourceType>${s.type}</b:SourceType><b:Guid>${guid()}</b:Guid>`
    + `<b:Author>${author}${editor}</b:Author>`
    + el("Title", s.title) + el("BookTitle", s.bookTitle) + el("JournalName", s.journal)
    + el("InternetSiteTitle", s.site) + el("PeriodicalTitle", s.periodical) + el("ConferenceName", s.conference)
    // An undated source has no Year at all, so Word prints "n.d." itself.
    + el("Year", s.year === "n.d." ? "" : s.year) + el("Month", s.month) + el("Day", s.day)
    + el("Volume", s.volume) + el("Issue", s.issue) + el("Pages", s.pages) + el("Edition", s.edition)
    + el("City", s.city) + el("Publisher", s.publisher) + el("ThesisType", s.thesisType)
    + el("URL", s.url) + el("YearAccessed", ya) + el("MonthAccessed", ma) + el("DayAccessed", da)
    + `<b:LCID>${LCID}</b:LCID></b:Source>`;
}

let sdtId = 900000;
/** A Word citation field: a content control holding CITATION Tag. */
function citationXml(tag, suppressAuthor, rPr) {
  const s = byTag.get(tag);
  if (!s) throw new Error(`Unknown source tag ${tag}`);
  const shown = suppressAuthor ? `(${s.year})` : `(${s.cite}, ${s.year})`;
  const r = (inner) => `<w:r>${rPr}${inner}</w:r>`;
  return `<w:sdt><w:sdtPr><w:id w:val="${sdtId++}"/><w:citation/></w:sdtPr><w:sdtContent>`
    + r(`<w:fldChar w:fldCharType="begin"/>`)
    + r(`<w:instrText xml:space="preserve"> CITATION ${tag} ${suppressAuthor ? "\\n " : ""}\\l ${LCID} </w:instrText>`)
    + r(`<w:fldChar w:fldCharType="separate"/>`)
    + r(`<w:t xml:space="preserve">${xmlEsc(shown)}</w:t>`)
    + r(`<w:fldChar w:fldCharType="end"/>`)
    + `</w:sdtContent></w:sdt>`;
}

/** Replace every citation token inside a run with a citation field, splitting the run. */
function citeFields(xml) {
  return xml.replace(/<w:r>(<w:rPr>(?:(?!<\/w:rPr>).)*<\/w:rPr>)?<w:t(?: xml:space="preserve")?>([^<]*\{\{[A-Za-z0-9|]+\}\}[^<]*)<\/w:t><\/w:r>/g, (all, rPr = "", text) => {
    const run = (t) => (t ? `<w:r>${rPr}<w:t xml:space="preserve">${t}</w:t></w:r>` : "");
    let out = "";
    let last = 0;
    for (const m of text.matchAll(CITE_RE)) {
      // A space before a citation stays in the text run, as Word would keep it.
      out += run(text.slice(last, m.index));
      out += citationXml(m[1], Boolean(m[2]), rPr);
      last = m.index + m[0].length;
    }
    return out + run(text.slice(last));
  });
}

/** Reference-list entry text (with *italic* markers) as runs. */
function refRuns(text) {
  return text.split(/(\*[^*]+\*)/).filter(Boolean).map((t) => t.startsWith("*")
    ? `<w:r><w:rPr><w:i/></w:rPr><w:t xml:space="preserve">${xmlEsc(t.slice(1, -1))}</w:t></w:r>`
    : `<w:r><w:t xml:space="preserve">${xmlEsc(t)}</w:t></w:r>`).join("");
}

/**
 * Section 11 as Word's own bibliography: a BIBLIOGRAPHY field inside a
 * bibliography content control. The entries shown before Word refreshes
 * the field are the cited sources' `ref` text, sorted.
 */
function bibliography(cited) {
  const entries = SOURCES.filter((s) => cited.has(s.tag)).sort((a, b) => a.ref.localeCompare(b.ref));
  const pPr = `<w:pPr><w:pStyle w:val="Bibliography"/></w:pPr>`;
  const paras = entries.map((s, i) => {
    const begin = i === 0 ? `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> BIBLIOGRAPHY \\l ${LCID} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>` : "";
    const end = i === entries.length - 1 ? `<w:r><w:fldChar w:fldCharType="end"/></w:r>` : "";
    return `<w:p>${pPr}${begin}${refRuns(s.ref)}${end}</w:p>`;
  }).join("");
  return `<w:sdt><w:sdtPr><w:id w:val="${sdtId++}"/><w:docPartObj><w:docPartGallery w:val="Bibliographies"/><w:docPartUnique/></w:docPartObj></w:sdtPr><w:sdtContent>`
    + `<w:sdt><w:sdtPr><w:id w:val="${sdtId++}"/><w:bibliography/></w:sdtPr><w:sdtContent>${paras}</w:sdtContent></w:sdt>`
    + `</w:sdtContent></w:sdt>`;
}

/** Add the sources to the package as Word's bibliography custom XML part. */
function addSources(zip, ctypes, docRels) {
  const sources = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<b:Sources SelectedStyle="\\HarvardAngliaKeyed.xsl" StyleName="Harvard - Anglia" Version="2008" xmlns:b="${BIB_NS}" xmlns="${BIB_NS}">${SOURCES.map(sourceXml).join("")}</b:Sources>`;
  zip.file("customXml/item1.xml", sources);
  zip.file("customXml/itemProps1.xml", `<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n<ds:datastoreItem ds:itemID="${guid()}" xmlns:ds="http://schemas.openxmlformats.org/officeDocument/2006/customXml"><ds:schemaRefs><ds:schemaRef ds:uri="${BIB_NS}"/></ds:schemaRefs></ds:datastoreItem>`);
  zip.file("customXml/_rels/item1.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXmlProps" Target="itemProps1.xml"/></Relationships>`);
  const rels = docRels.replace("</Relationships>", `<Relationship Id="rIdBibSources" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXml" Target="../customXml/item1.xml"/></Relationships>`);
  let types = ctypes;
  if (!/Extension="xml"/.test(types)) types = types.replace("<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\">", "$&<Default Extension=\"xml\" ContentType=\"application/xml\"/>");
  types = types.replace("</Types>", `<Override PartName="/customXml/itemProps1.xml" ContentType="application/vnd.openxmlformats-officedocument.customXmlProperties+xml"/></Types>`);
  return { rels, types };
}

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

// Split the body at the SPLIT markers. Parts alternate portrait and landscape.
const parts = [[]];
for (const el of body) {
  if (el === SPLIT) parts.push([]);
  else parts[parts.length - 1].push(el);
}

const doc = new Document({
  creator: "Naveen Subedi",
  title: "PhotoSathi Project Proposal",
  description: "CS6P05NI Final Year Project proposal",
  styles: {
    default: { document: { run: { font: "Arial", size: 24 } } },
    paragraphStyles: [
      { id: "Normal", name: "Normal", run: { font: "Arial", size: 24 }, paragraph: { spacing: { after: 160, line: 360 }, alignment: AlignmentType.JUSTIFIED } },
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: "Arial", size: 28, bold: true, color: "000000" }, paragraph: { pageBreakBefore: true, spacing: { before: 0, after: 80 }, alignment: AlignmentType.LEFT, keepNext: true, keepLines: true, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: "Arial", size: 26, bold: true, color: "000000" }, paragraph: { spacing: { before: 160, after: 80 }, alignment: AlignmentType.LEFT, keepNext: true, keepLines: true, outlineLevel: 1 } },
      { id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: "Arial", size: 24, bold: true, color: "000000" }, paragraph: { spacing: { before: 160, after: 80 }, alignment: AlignmentType.LEFT, keepNext: true, keepLines: true, outlineLevel: 2 } },
      { id: "Caption", name: "caption", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: "Arial", size: 18, italics: true, color: "000000" }, paragraph: { spacing: { before: 60, after: 200, line: 240 }, alignment: AlignmentType.CENTER, keepNext: true } },
      { id: "TOCTitle", name: "TOC Title", basedOn: "Normal", next: "Normal", run: { font: "Arial", size: 28, bold: true }, paragraph: { spacing: { before: 0, after: 200 }, alignment: AlignmentType.LEFT } },
      { id: "Bibliography", name: "Bibliography", basedOn: "Normal", next: "Normal", paragraph: { alignment: AlignmentType.JUSTIFIED, indent: { left: 720, hanging: 720 }, spacing: { after: 160, line: 360 } } },
    ],
  },
  numbering: {
    config: [
      { reference: "bullets", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 }, spacing: { after: 60 } } } }] },
      { reference: "numbers", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 720, hanging: 360 }, spacing: { after: 60 } } } }] },
    ],
  },
  sections: [
    { properties: { page: PAGE }, children: frontMatter },
    // Body sections alternate portrait and landscape at each SPLIT marker.
    ...parts.map((children, i) => {
      const land = i % 2 === 1;
      const page = land ? { ...PAGE, size: { ...PAGE.size, orientation: PageOrientation.LANDSCAPE } } : PAGE;
      return {
        properties: { page: i === 0 ? { ...page, pageNumbers: { start: 1 } } : page },
        headers: { default: makeHeader(land ? WIDE_W : CONTENT_W) },
        footers: { default: makeFooter(land ? WIDE_W : CONTENT_W) },
        children,
      };
    }),
  ],
});

const words = WORDS;
Packer.toBuffer(doc).then((buf) => {
  // The word count, citation fields, bibliography and source list can only
  // be added once the document XML exists.
  const JSZip = require("jszip");
  return JSZip.loadAsync(buf).then(async (zip) => {
    let xml = await zip.file("word/document.xml").async("string");
    const cited = new Set([...xml.matchAll(CITE_RE)].map((m) => m[1]).filter((t) => t !== "BIBLIOGRAPHY"));
    const unused = SOURCES.filter((s) => !cited.has(s.tag)).map((s) => s.tag);
    if (unused.length) console.warn("sources never cited (left out of the bibliography):", unused.join(", "));
    // Swap the placeholder paragraph for the bibliography field first, so
    // its token is not read as a citation.
    const at = xml.indexOf("{{BIBLIOGRAPHY}}");
    const start = Math.max(xml.lastIndexOf("<w:p>", at), xml.lastIndexOf("<w:p ", at));
    const end = xml.indexOf("</w:p>", at) + "</w:p>".length;
    xml = xml.slice(0, start) + bibliography(cited) + xml.slice(end);
    xml = citeFields(xml.replace("[WORDCOUNT]", String(words)));
    if (/\{\{/.test(xml)) throw new Error("a citation token was not converted (split across runs?)");
    zip.file("word/document.xml", xml);
    const { rels, types } = addSources(
      zip,
      await zip.file("[Content_Types].xml").async("string"),
      await zip.file("word/_rels/document.xml.rels").async("string"),
    );
    zip.file("word/_rels/document.xml.rels", rels);
    zip.file("[Content_Types].xml", types);
    const out = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
    fs.writeFileSync(OUT, out);
    console.log(`wrote ${OUT} (${words} words in main text, ${cited.size} sources cited)`);
  });
});
