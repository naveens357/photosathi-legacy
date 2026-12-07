/**
 * Builds the PhotoSathi Final Year Project proposal as a Word document.
 *
 * Structure follows the twelve-section roadmap from the CS6P05NI
 * "Writing a Final Year Project Proposal" lecture. Formatting copies the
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

/**
 * One appendix of diagrams: each diagram gets its own page, a numbered
 * sub-heading (B.1, B.2 ...) and a caption.
 */
function appendixDiagrams(title, letter, diagrams) {
  return diagrams.flatMap(([file, name], i) => [
    pageBreak(),
    ...(i === 0 ? [H2(title)] : []),
    H3(`${letter}.${i + 1} ${name}`),
    // The first page also holds the appendix heading, so its box is shorter.
    // Journey titles already end in "journey", so only activity diagrams get a prefix.
    ...figure(file, letter === "B" ? `Activity diagram: ${name.charAt(0).toLowerCase()}${name.slice(1)}` : name, i === 0 ? { maxW: 600, maxH: 740 } : PORTRAIT_BOX),
  ]);
}

// ------------------------------------------------------------------ body

const body = [
  // 1 -----------------------------------------------------------------
  H1("1. Introduction"),
  H2("1.1 Context of the Project"),
  P("Photography and videography are part of almost every important event in Nepal. Weddings, *Bratabandha* and *Pasni* ceremonies, graduations and festivals are photographed and filmed, and small businesses increasingly want product photos and short videos for social media as well. Much of the event work falls on a small number of dates. Wedding dates are chosen by astrology, and only 11 of the 27 *nakshatras* are considered suitable, so many couples marry on the same few days of *Mangsir*, and those who miss that month often wait until *Baishakh* {{Budhathoki20}}. In Kathmandu, finding a reception venue on those dates is already a known difficulty {{Budhathoki20}}. Photographers and videographers are likely to face the same peaks, but no published figure shows how far ahead they are booked. The survey in Section 5.3 will measure this."),
  P("Most of the search for these professionals now happens online. In October 2026 Nepal had about 14.9 million internet users, or 50.2% of the population, and Facebook's advertising tools could reach about 15.0 million people in the country, compared with 5.10 million for Instagram {{Kemp26}}. DataReportal notes that social media identities do not always match unique people and that its latest figures are not directly comparable with earlier editions, so these numbers describe the scale of use rather than an exact count. Even so, they help explain why photographers, videographers and studios in Nepal commonly advertise on Facebook and Instagram, and why clients look for them there or ask friends and relatives. Hypothesis H1 in Appendix D tests how common this is."),
  P("Selling services through social media is also becoming a regulated activity. Nepal's Electronic Commerce Act came into effect in April 2025. The Act covers sales made through Facebook, Instagram, TikTok and WhatsApp, requires even individual sellers on these platforms to register with the Department of Commerce, and allows fines of up to Rs200,000 for those who do not {{KPost25}}. By the registration deadline in July 2025, only 950 e-commerce businesses across the country had registered {{KPost25}}. The low number suggests that most selling through social media in Nepal still happens informally."),
  P("Social media gives creators reach, but it was not designed for hiring. Prices are usually hidden behind \"DM for price\", no shared calendar shows who is free on a date, and the price, dates and advance payment are agreed inside private chats that are hard to check later. The same channels are where most online fraud in Nepal is reported. In the 2024/25 fiscal year the Nepal Police Cyber Bureau registered 18,926 cybercrime cases. Financial scams and fraud made up 7,723 of them (40.8%), and Facebook and Messenger were linked to 9,829 incidents, more than any other platform {{Ray25}}. These figures cover every kind of online crime, not hiring alone. They do show the risk a client takes when paying an advance to a stranger found through a post."),
  P("Research on online marketplaces explains why a structured alternative can help. Resnick and Zeckhauser {{Resnick02|n}} found that eBay's feedback system, despite its weaknesses, supported trade between strangers who would never meet. Gefen, Karahanna and Straub {{Gefen03|n}} showed that trust in an online seller affects whether people intend to buy. Reviews also change what people buy. Chevalier and Mayzlin {{Chevalier06|n}} found that better online reviews of a book raised its sales, and Luca {{Luca16|n}} found that a higher Yelp rating raised the revenue of independent restaurants. The same body of research warns that reviews can be manipulated when anyone is allowed to post them {{Mayzlin14}}. Regulators now treat this as a consumer harm. In 2024 the United States Federal Trade Commission banned the buying and selling of fake reviews and of fake signs of social media influence, such as followers created by bots {{FTC24}}."),
  P("Global platforms such as Fiverr {{Fiverr|n}} and Upwork solved many of these problems for remote digital work by adding profiles, fixed-price packages and ratings. They are built for work that is delivered online, however, not for a photographer who has to be at a wedding in Pokhara on a fixed day. They do not use Bikram Sambat dates, NPR prices or Nepal's districts. A Nepali start-up, Xito Events, has recently started listing photography studios and venues {{Xito}}, which shows demand in this market. Its public site focuses on discovery and enquiries rather than on the booking itself."),

  H2("1.2 Client Information"),
  P("PhotoSathi does not have a single external client. The product serves a clearly defined two-sided market made up of the people who hire creative professionals and the professionals themselves. The supervisors act as the main stakeholders, and the requirements will be checked with the intended users through a survey and interviews (Section 5.3). Table 1 summarises the target users."),
  ...table(
    ["User group", "Main needs"],
    [
      ["Clients (couples, families, individuals)", "Find creators by shoot type, place, budget and date, compare them, book with a clear agreement and trust the reviews"],
      ["Freelance creators (photographers, videographers, editors, drone pilots)", "A professional profile and portfolio, fixed packages in NPR, a calendar, and a record of bookings and payments"],
      ["Photo studios", "A business profile with a team, a way to hire freelancers for large jobs, and a view of money owed and job profit"],
      ["Businesses and influencers", "Businesses hire influencers and content creators whose audiences have been checked. Influencers get paid work."],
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
  P("The three cases below are illustrative. Each one combines problems described in Section 1.1, and the survey and interviews will test them against real experiences."),
  P("**A client planning a wedding.** Sita and her fiancé have a *Mangsir* wedding date chosen by the family priest, with a *mehendi* evening the day before. Many couples share the date, so she starts looking four months ahead. She searches Instagram, asks relatives and joins two Facebook groups. Of the twelve photographers she messages, five reply only with \"DM for price\", three are already booked, and two raise their quote when she mentions the second day. She chooses one because of the comments under his posts, sends an advance through eSewa and agrees the rest in Messenger. The edited photos arrive seven weeks late, and there are fewer of them than she expected. When she complains, the only record is a chat thread in which the number of photos was never written down."),
  P("**A studio on a peak date.** Ramesh runs a small studio in Lalitpur. On one *Mangsir* date he has three weddings booked but staff for only two. He phones a freelance videographer he met at an earlier event and agrees a day rate verbally. Afterwards they disagree about whether travel was included, and at the end of the season Ramesh has no clear record of what each freelancer was paid. Through the same weeks his inbox fills with enquiries from people who ask for a price and never reply."),
  P("**A business hiring an influencer.** The owner of a small clothing brand in Kathmandu wants an influencer to promote a *Dashain* collection. She picks an account with 40,000 followers, pays in advance and receives a post that brings almost no orders. Nobody checked the follower count. Bought followers are exactly the kind of fake influence that the Federal Trade Commission now prohibits in the United States {{FTC24}}, yet nothing on social media helps a small business in Nepal tell real audiences from bought ones."),
  P("Table 2 shows where each step of the current process fails."),
  ...table(
    ["Step", "What happens today", "Effect"],
    [
      ["Finding", "Scrolling social media, asking relatives, joining groups", "No single place to compare creators by type, place or budget"],
      ["Pricing", "\"DM for price\", and prices change from person to person", "Clients contact many creators for one quote. Creators answer people who never book."],
      ["Availability", "Ask each creator whether they are free", "Days lost in back-and-forth during the wedding season"],
      ["Trust", "Reviews are self-selected posts and comments, and follower counts are unchecked", "No way to know whether a review came from a real customer or an audience is real"],
      ["Agreement", "Price, dates and advance agreed in chat", "Disputes about what was promised, and late or missing delivery"],
      ["Studios", "Freelancers hired informally by phone", "No record of who worked which job or what they are owed"],
    ],
    [1500, 3600, 3926],
    "Problems in the current hiring process",
  ),
  P("In short, hiring creative professionals in Nepal is scattered, informal and based on trust that cannot be checked. Clients lose time and certainty, and creators lose work."),

  H2("1.5 Proposed Project as the Solution"),
  P("**PhotoSathi** (\"photo companion\") is a web and mobile marketplace where clients in Nepal can find, compare, message and hire photographers, videographers, studios, editors and influencers by shoot type, NPR rate and date. Clients can trust what they see because every review comes from a real, completed booking. The main features answer the problems in Table 2:"),
  ...bullets([
    "**Finding and pricing:** search and filters by shoot type, district, budget, rating, service and \"free on\" date, with packages priced in NPR and a side-by-side comparison of two creators.",
    "**Availability:** creators mark busy days, and the system refuses a booking on a day that is already taken, so double-booking cannot happen.",
    "**Agreement:** every booking follows one recorded flow from request to completion, and delivery of the finished work is recorded as a Google Drive, Dropbox or OneDrive link.",
    "**Trust:** a review (1 to 5 stars and a written reason of at least 30 characters) can only be written by the client of a completed booking. Influencer follower counts are labelled as self-reported until an administrator checks them, and an influencer is listed only with at least 5,000 followers.",
    "**Studios and money:** studios list their team, hire freelancers through the same booking flow, and record payments that the other side confirms.",
    "**Made for Nepal:** Bikram Sambat dates beside AD dates, NPR prices and all 77 districts.",
  ]),
  P("PhotoSathi is positioned differently from its nearest competitor. Xito Events helps a visitor discover a studio and send an enquiry. PhotoSathi concentrates on what happens next, which is choosing with confidence, booking with a clear agreement and trusting the reviews. The platform also covers work that event-focused sites leave out, such as product shoots, editors, drone pilots and influencers hired by businesses. Unlike Fiverr and Upwork, PhotoSathi does not take a commission or hold payments, so the project needs no payment licence and the platform can stay free for the first users it has to attract."),
  P("Technically, one Django REST API holds every business rule, and the website and mobile app are thin clients of it, following the REST architectural style {{Fielding00}}. Rules such as \"only the client of a completed booking may review it\" are therefore written and tested once. A working prototype of the core system was built during the proposal stage and accepted by the supervisor on 23 November 2026. The rest of the project concentrates on validating the problem with real users, refining the system from that evidence, testing it on real devices, evaluating its usability and deploying it. The use case diagram is in Appendix A, an activity diagram for each main flow is in Appendix B, and the journey of each kind of user is in Appendix C."),

  // 2 -----------------------------------------------------------------
  H1("2. Aims and Objectives"),
  H2("2.1 Aim"),
  P("To design, develop and evaluate a web and mobile marketplace that lets clients in Nepal find, compare, book and review photographers, videographers, studios and other creative professionals, with every booking recorded and every review linked to a completed booking."),
  H2("2.2 Objectives"),
  P("The aim is broken into the SMART objectives in Table 3. Each objective is specific, has a measure of success, is achievable with the available skills and tools, is realistic within the academic year, and has a deadline."),
  ...table(
    ["No.", "Objective", "Measure of success", "Deadline"],
    [
      ["O1", "Confirm the problem with primary research", "Survey of at least 30 clients and 30 creators, plus 3 to 5 interviews, with hypotheses H1 to H7 (Appendix D) analysed", "10 Jan 2027"],
      ["O2", "Review the literature on online marketplaces, trust, reviews and agile development", "At least 8 academic and industry sources critically reviewed in the interim report", "8 Jan 2027"],
      ["O3", "Model the system", "Use case, activity, database and booking state diagrams cover every MVP flow", "4 Dec 2026"],
      ["O4", "Build the MVP on one API for web and mobile", "All ten MVP features work on the website and the app, and changes from the survey are added", "31 Jan 2027"],
      ["O5", "Enforce trust rules on the server", "Booking state machine and review rules covered by automated tests, with no review possible without a completed booking", "31 Jan 2027"],
      ["O6", "Test and secure the system", "More than 300 automated tests pass in continuous integration, with no open high-risk issue against the OWASP Top 10 {{OWASP21}}", "31 Mar 2027"],
      ["O7", "Evaluate usability with real users", "5 to 8 participants, task success of at least 80% and a SUS score of at least 68", "26 Mar 2027"],
      ["O8", "Deploy the system", "Running on a server with Docker and HTTPS, reachable by testers", "11 Apr 2027"],
      ["O9", "Report and defend the work", "Final report submitted and viva passed", "30 Apr and 14 May 2027"],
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
    "**For trust in the market:** reviews that can only come from real, completed bookings, which addresses the review manipulation described by Mayzlin, Dover and Chevalier {{Mayzlin14|n}}.",
    "**Academic outcomes:** evidence about how people in Nepal currently hire creative professionals, and a measured evaluation of whether a structured booking platform improves on social media.",
  ]),
  H2("3.2 Deliverables"),
  P("**Features.** The software will include sign-up and login with email or Google, with roles for clients, creators, studios and administrators. Creators get profiles with portfolio albums, packages in NPR and photos compressed on the server. Clients get search, filters and comparison. Everyone gets real-time one-to-one chat and group chat for projects. The booking flow supports counter-offers, multi-day bookings and an availability calendar. After the shoot come delivery links, a deliverables checklist and payment records, followed by verified reviews with replies. Studios get teams and freelancer hiring, influencers get profiles with the 5,000-follower rule, and businesses get insights and a simple CRM. Notifications and an administration area complete the system."),
  P("**Project outputs** are listed in Table 4."),
  ...table(
    ["Type", "Output"],
    [
      ["Software", "Website, Android and iOS app, Django REST API, all source code in a private GitHub repository"],
      ["Design", "Use case, activity, database and state diagrams, Work Breakdown Structure, Gantt chart"],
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
      ["R1", "Scope creep: new features delay testing and reports", "High", "High", "Features are ranked with MoSCoW priorities {{Clegg94}}. Every new feature is agreed with the supervisor first, and features are frozen before the final phase."],
      ["R2", "Too few survey responses", "Medium", "High", "Share the survey through photographer Facebook groups, studios and the college, and extend the window if needed. Interviews add depth."],
      ["R3", "Mobile app fails on real phones", "Medium", "Medium", "Test on an Android phone early in Sprint 3 and borrow an iPhone. The website covers every feature."],
      ["R4", "Security breach or personal data leak", "Low", "High", "OWASP Top 10 checks, hashed passwords, rate limits, attack tests kept in CI, and location data removed from photos"],
      ["R5", "Fake reviews or inflated follower counts", "Medium", "Medium", "Reviews only after a completed booking. Follower numbers labelled self-reported until an admin checks them."],
      ["R6", "A free external service changes (Google sign-in, email, video embeds)", "Low", "Medium", "Each service is set in configuration, and the system still works without it."],
      ["R7", "Laptop failure or data loss", "Low", "High", "Code pushed to GitHub daily, with regular database backups"],
      ["R8", "Deadlines from other modules clash with sprints", "Medium", "High", "Two-week sprints with buffer weeks. The Gantt chart is reviewed weekly with the supervisor."],
    ],
    [600, 2300, 1100, 1000, 4026],
    "Risk register",
  ),
  H2("4.2 Constraints"),
  ...bullets([
    "**Time:** one academic year with fixed deadlines for the proposal, interim report, final report and viva.",
    "**Budget:** no paid infrastructure. Only free tools and free tiers are used.",
    "**People:** a single developer, who is also the researcher and tester.",
    "**Legal and financial:** PhotoSathi will not hold or move money, because a live payment gateway needs business approval outside the project's control. Payments are recorded and confirmed by both sides instead.",
    "**Platform limits:** Instagram and TikTok do not let other websites read follower counts without a reviewed developer app, so these numbers are self-reported and checked by an administrator.",
    "**Ethics:** survey and interview participants must give informed consent, answers will be anonymous, and the college's ethics process must be completed before data is collected.",
  ]),

  // 5 -----------------------------------------------------------------
  H1("5. Methodology"),
  H2("5.1 Considered Methodologies"),
  P("Two broad families of software development life cycle were considered. Plan-driven models such as Waterfall complete each phase (requirements, design, implementation, testing) before the next begins, and they suit projects whose requirements are stable and well understood {{Sommerville16}}. Agile models deliver working software in short iterations and expect requirements to change {{Pressman20}}. PhotoSathi's requirements are expected to change after the survey and after each supervisor meeting, and the module asks for regular, visible progress. Waterfall would also leave most testing until the end, when defects are hardest to fix. An agile approach is therefore more suitable."),
  P("Three agile methods were compared. Extreme Programming relies on practices such as pair programming that need more than one developer {{Beck04}}. Kanban manages a continuous flow of work without fixed iterations {{Anderson10}}, which gives fewer natural checkpoints for weekly supervision and for the college's meeting logs. Scrum organises work into fixed sprints, each ending with something that can be shown {{Schwaber20}}, which matches the module's need for regular and visible progress most closely."),
  H2("5.2 Chosen Methodology: Scrum"),
  P("The project follows **Scrum**, adapted for a single developer. Work is kept in a product backlog on Trello and delivered in two-week sprints. Each sprint starts with sprint planning, in which the highest-priority backlog items are chosen, and ends with a working increment that is demonstrated at the weekly supervisor meeting. That meeting acts as the sprint review. Lessons and design choices are written into a dated decision log in the repository, which serves as the retrospective record and as evidence for the reports. The benefits for this project are:"),
  ...bullets([
    "**Visible progress:** every sprint ends with working software that the supervisor can see and test.",
    "**Room for change:** survey results and supervisor feedback go into the backlog and are picked up in the next sprint, without reworking earlier phases.",
    "**Early defects:** tests run inside every sprint, so problems are found while they are still cheap to fix.",
    "**Fits a solo developer:** planning, review and retrospective stay lightweight, with the supervisor in the role of the product owner's voice.",
  ]),
  H2("5.3 Development Phases"),
  P("The work moves through the seven phases shown in the Work Breakdown Structure (Section 7):"),
  ...numbered([
    "**Product backlog:** analyse business needs, collect requirements, study competitors and estimate cost and time.",
    "**Sprint backlog:** plan sprints, prioritise user stories and schedule tasks.",
    "**System design:** model use cases, activities, the database, the booking state machine, the API and the user interface.",
    "**Development:** build each module in sprints, with every change committed to Git using clear commit messages.",
    "**Testing:** unit and API tests run automatically on every push through GitHub Actions, followed by security tests and usability tests with users.",
    "**Deployment:** containerise with Docker, serve through Nginx with HTTPS, and go live for testers.",
    "**Maintenance:** fix bugs, monitor performance and apply security updates.",
  ]),
  P("Inside each sprint the same small cycle repeats: plan, design, build, test and review."),
  H2("5.4 Research Methodology"),
  P("The research uses a mixed-methods design {{Saunders19}}. **Questionnaires** for clients and creators, built in Google Forms with mostly closed questions, measure how people find creators, how many they contact, whether prices are known and how far reviews are trusted (hypotheses H1 to H7, Appendix D). **Semi-structured interviews** with 3 to 5 creators or studio owners add detail that a survey cannot capture, such as how far ahead peak dates are booked. To evaluate the finished system, **usability tests** will ask 5 to 8 participants to complete set tasks, such as finding a wedding photographer who is free on a date and booking them. Nielsen {{Nielsen00|n}} argues that about five users find most usability problems in a design. Task success, time and errors will be recorded, and each participant will complete the System Usability Scale {{Brooke96}}. A score of 68 is used as the target because it is widely treated as the average SUS score."),

  // 6 -----------------------------------------------------------------
  H1("6. Resource Requirements"),
  P("The resources in Table 6 are needed to complete the project. All software is free or open source, in line with the zero-budget constraint."),
  ...table(
    ["Resource", "Justification"],
    [
      ["**Hardware**", ""],
      ["Personal laptop able to run Docker", "Development, running the whole system locally, and writing reports"],
      ["Android phone and a borrowed iPhone", "Testing the mobile app on real devices for both platforms"],
      ["Linux server (free tier or college server)", "Deploying the system so that testers can reach it"],
      ["**Software**", ""],
      ["Python, Django and Django REST Framework", "Backend API with a built-in admin, authentication and database layer {{Django25}}"],
      ["PostgreSQL 16 and Redis", "Relational data for bookings with built-in full-text search. Redis carries real-time chat messages."],
      ["Next.js, React, TypeScript and Tailwind CSS", "A fast website whose public pages can be indexed by search engines"],
      ["React Native and Expo", "One code base for both Android and iOS apps"],
      ["Docker, Nginx, Git, GitHub and GitHub Actions", "The same environment in development and production, version control, and automatic tests on every push"],
      ["Visual Studio Code, Trello, Google Forms, Microsoft Word", "Coding, sprint management, surveys and report writing"],
      ["**Services and people**", ""],
      ["Google sign-in and Gmail (free)", "Sign-in with Google and sending verification and password-reset emails"],
      ["Supervisors", "Weekly guidance, approval of scope and signed meeting logs"],
      ["Survey respondents and 5 to 8 test users", "Evidence for the problem and for the usability evaluation"],
    ],
    [3600, 5426],
    "Resource requirements",
  ),

  SPLIT, // sections 7 to 9 go on landscape pages so the charts can be read
  // 7 -----------------------------------------------------------------
  H1("7. Work Breakdown Structure"),
  ...figure("11-wbs.png", "Work Breakdown Structure of PhotoSathi", LANDSCAPE_BOX),
  P("The Work Breakdown Structure (Figure 1) divides the project into seven phases and 40 work packages, so that each piece of work is small enough to plan, estimate and track {{PMI21}}. The development phase lists the modules of the system. Table 7 gives the duration of each phase."),
  ...table(
    ["Phase", "Main activities", "Dates", "Duration"],
    [
      ["1. Product Backlog", "Needs analysis, competitor study, survey and interviews, literature review", "28 Oct 2026 to 10 Jan 2027", "10 weeks (part-time)"],
      ["2. Sprint Backlog", "Sprint planning, story priorities, Trello set-up, timeline", "28 Oct to 2 Nov 2026, then each sprint", "1 week, then ongoing"],
      ["3. System Design", "Database, API and UI design, UML diagrams", "28 Oct to 4 Dec 2026", "5 weeks (part-time)"],
      ["4. Development", "Sprints 1 to 5", "28 Oct 2026 to 7 Mar 2027", "About 13 weeks of sprints"],
      ["5. Testing", "Automated and security tests (ongoing), usability tests", "28 Oct 2026 to 31 Mar 2027", "Ongoing, with 3 weeks of user testing"],
      ["6. Deployment", "Server set-up, data migration, go-live", "29 Mar to 11 Apr 2027", "2 weeks"],
      ["7. Maintenance", "Bug fixes, performance monitoring, security updates", "12 to 30 Apr 2027", "3 weeks"],
    ],
    wide([1700, 3526, 2200, 1600]),
    "Phase durations",
  ),
  P("Because the project runs alongside other modules, the phases overlap. Research, design and development were carried out in parallel during the first month, and testing continues throughout the project instead of being left to the end. Testing early and often reduces the risk that defects are found too late to fix {{Sommerville16}}."),

  // 8 -----------------------------------------------------------------
  H1("8. Milestones"),
  P("Table 8 lists the major checkpoints. Each one produces evidence that can be shown to the supervisor.", { keepNext: true }),
  ...table(
    ["No.", "Milestone", "Date", "Evidence"],
    [
      ["M1", "Core prototype complete and proposal accepted by supervisor", "23 Nov 2026", "Working website and app, supervisor approval"],
      ["M2", "Design diagrams complete", "4 Dec 2026", "Use case, activity and WBS diagrams"],
      ["M3", "Proposal submitted", "11 Dec 2026", "The proposal itself"],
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
  // The chart is split by rows over two pages so its text stays readable.
  ...figure("16-gantt-part1.png", "Gantt chart of PhotoSathi, part 1: backlog, design and development", LANDSCAPE_BOX),
  pageBreak(),
  ...figure("16-gantt-part2.png", "Gantt chart of PhotoSathi, part 2: testing, deployment, maintenance, reports and milestones", { maxW: 920, maxH: 385 }),
  // Part 2 is drawn a little smaller so the explanation below fits on its page.
  P("The Gantt chart in Figures 2 and 3 breaks the seven phases into 29 tasks. For each task it gives the start date, end date and length in days, and the numbers under the months count the project weeks. The solid part of each bar shows work completed by 7 December 2026, and the pale part shows work still planned. Milestones M1 to M10 match Table 8, and the purple ticks mark the weekly supervisor meetings. Testing runs alongside development for the whole project, while report writing is placed around the college deadlines. The critical path, outlined in red, runs through the survey, the survey-led changes in Sprint 3, the usability evaluation and the final report. A delay in collecting survey responses would push back every later task, which is why risk R2 has its own contingency plan. Buffer time is left between the feature freeze and the final report deadline."),

  SPLIT,
  // 10 ----------------------------------------------------------------
  H1("10. Conclusion"),
  P("Hiring a photographer, videographer or studio in Nepal still depends on social media, word of mouth and trust that cannot be checked. Demand bunches on a few auspicious dates, prices and agreements live in private chats, and social media is also where most reported online fraud takes place. PhotoSathi proposes a marketplace built for this market. Creators are found and compared by shoot type, place, NPR price and date, every booking follows one recorded flow, and reviews can only come from completed bookings. The project will be developed with Scrum in two-week sprints, guided by a survey and interviews with real users, protected by a clear risk plan, and judged against SMART objectives that include automated tests, a security review and a usability evaluation with the System Usability Scale. A working prototype already exists, so the remaining work concentrates on evidence: proving the problem, refining the solution, and showing that it helps the people it is built for."),

  // 11 ----------------------------------------------------------------
  ...stopCounting(),
  H1("11. References"),
  // Replaced after packing by Word's BIBLIOGRAPHY field (see bibliography()).
  new Paragraph({ style: "Bibliography", children: [new TextRun("{{BIBLIOGRAPHY}}")] }),

  // 12 ----------------------------------------------------------------
  H1("12. Appendix"),
  H2("Appendix A: Use Case Diagram"),
  ...figure("10-use-case.png", "Use case diagram of PhotoSathi"),
  ...appendixDiagrams("Appendix B: Activity Diagrams", "B", ACTIVITY_DIAGRAMS),
  ...appendixDiagrams("Appendix C: User Journeys", "C", JOURNEY_DIAGRAMS),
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
    + el("InternetSiteTitle", s.site)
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
    { properties: { page: { ...PAGE, pageNumbers: { start: 1 } } }, headers: { default: makeHeader(CONTENT_W) }, footers: { default: makeFooter(CONTENT_W) }, children: parts[0] },
    { properties: { page: { ...PAGE, size: { ...PAGE.size, orientation: PageOrientation.LANDSCAPE } } }, headers: { default: makeHeader(WIDE_W) }, footers: { default: makeFooter(WIDE_W) }, children: parts[1] },
    { properties: { page: PAGE }, headers: { default: makeHeader(CONTENT_W) }, footers: { default: makeFooter(CONTENT_W) }, children: parts[2] },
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
