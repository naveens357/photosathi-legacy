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
  H3("1.1.1 The Project and Its Features"),
  P("PhotoSathi (\"photo companion\") is a web and mobile marketplace that lets people in Nepal find, compare, book and review photographers, videographers, studios, editors, drone pilots and influencers. A client searches by shoot type, district, NPR budget and the date they need, compares two creators side by side, messages them in real time and sends a booking request. The creator accepts, declines or makes a counter-offer, and the agreed price, dates, delivery link, payments and deliverables are all recorded against that booking. Only the client of a completed booking can review it. Studios use the same flow to hire freelance crew for their own client jobs, and businesses use it to hire influencers. One Django REST API holds every rule, a Next.js website serves browsers, and a React Native app built with Expo serves Android and iOS phones."),
  H3("1.1.2 The Web and Mobile Application Industry"),
  P("Online marketplaces are two-sided platforms. They create value by bringing two groups together, here clients and creative professionals, and each side becomes more useful as the other grows {{Rochet03}}. Marketplaces for freelance work have grown into a large global industry. Kässi and Lehdonvirta {{Kassi18|n}} built the Online Labour Index to track the projects posted on the largest English-language platforms and showed steady growth in this kind of work. Most of these platforms, however, are designed for work that is delivered over the internet, such as software, writing or design. Photography and videography are different, because the creator has to be at a particular place on a particular day."),
  H3("1.1.3 Current Web Application Trends"),
  P("Modern web applications separate the user interface from a shared back end that exposes its data through an API. The REST architectural style, which describes how the web itself is built, gives such APIs a uniform, stateless interface that many different clients can use {{Fielding02}}. On the front end, frameworks such as Next.js render pages on the server so that they load quickly and can be indexed by search engines, then behave like an application once loaded {{Riva22}}. Progressive web app techniques have also narrowed the gap between websites and installed apps on phones {{BiornHansen17}}. PhotoSathi follows these trends. Its public pages are rendered on the server so that a creator's profile can be found through a search engine, and every screen reads and writes data through one REST API."),
  H3("1.1.4 Current Mobile Ecosystem Trends and Target Platforms"),
  P("Android and iOS remain the two mobile platforms that matter, and building two separate native apps doubles the work for a small team. Cross-platform frameworks address this by sharing one code base across both platforms, and Biørn-Hansen, Grønli and Ghinea {{BiornHansen18|n}} group them into approaches such as hybrid, interpreted and cross-compiled, each with its own trade-offs. React Native renders real native components from JavaScript, so one team can deliver both apps with native look and feel {{Eisenman17}}. Mobile development still brings its own problems, such as many screen sizes, unreliable networks and limited device resources {{Wasserman10}}. PhotoSathi therefore targets three platforms from two code bases: the website for desktop and phone browsers, and one React Native app for Android and iOS."),
  H3("1.1.5 Market Context in Nepal"),
  P("Photography and videography are part of almost every important event in Nepal. Weddings, *Bratabandha* and *Pasni* ceremonies, graduations and festivals are photographed and filmed, and small businesses increasingly want product photos and short videos for social media as well. Much of the event work falls on a small number of dates. Wedding dates are chosen by astrology, and only 11 of the 27 *nakshatras* are considered suitable, so many couples marry on the same few days of *Mangsir*, and those who miss that month often wait until *Baishakh* {{Budhathoki20}}. In Kathmandu, finding a reception venue on those dates is already a known difficulty {{Budhathoki20}}. Photographers and videographers are likely to face the same peaks, but no published figure shows how far ahead they are booked. The survey in Section 4.1.4 will measure this."),
  P("Most of the search for these professionals now happens online. In October 2026 Nepal had about 14.9 million internet users, or 50.2% of the population, and Facebook's advertising tools could reach about 15.0 million people in the country, compared with 5.10 million for Instagram {{Kemp26}}. DataReportal notes that social media identities do not always match unique people and that its latest figures are not directly comparable with earlier editions, so these numbers describe the scale of use rather than an exact count. Even so, they help explain why photographers, videographers and studios in Nepal commonly advertise on Facebook and Instagram, and why clients look for them there or ask friends and relatives. Hypothesis H1 in Appendix J tests how common this is."),
  P("Selling services through social media is also becoming a regulated activity. Nepal's Electronic Commerce Act came into effect in April 2025. The Act covers sales made through Facebook, Instagram, TikTok and WhatsApp, requires even individual sellers on these platforms to register with the Department of Commerce, and allows fines of up to Rs200,000 for those who do not {{KPost25}}. By the registration deadline in July 2025, only 950 e-commerce businesses across the country had registered {{KPost25}}. The low number suggests that most selling through social media in Nepal still happens informally, which is the gap a structured booking platform can fill."),

  H2("1.2 Problem Statement"),
  H3("1.2.1 The Real-World Problem"),
  P("Hiring a photographer, videographer or studio in Nepal is scattered, informal and based on trust that cannot be checked. Social media gives creators reach, but it was not designed for hiring. Prices are usually hidden behind \"DM for price\", no shared calendar shows who is free on a date, and the price, dates and advance payment are agreed inside private chats that are hard to check later. The same channels are where most online fraud in Nepal is reported. In the 2024/25 fiscal year the Nepal Police Cyber Bureau registered 18,926 cybercrime cases. Financial scams and fraud made up 7,723 of them (40.8%), and Facebook and Messenger were linked to 9,829 incidents, more than any other platform {{Ray25}}. These figures cover every kind of online crime, not hiring alone. They do show the risk a client takes when paying an advance to a stranger found through a post."),
  H3("1.2.2 Difficulties Users Face Today"),
  P("The three cases below are illustrative. Each one combines problems described above, and the survey and interviews will test them against real experiences."),
  P("**A client planning a wedding.** Sita and her fiancé have a *Mangsir* wedding date chosen by the family priest, with a *mehendi* evening the day before. Many couples share the date, so she starts looking four months ahead. She searches Instagram, asks relatives and joins two Facebook groups. Of the twelve photographers she messages, five reply only with \"DM for price\", three are already booked, and two raise their quote when she mentions the second day. She chooses one because of the comments under his posts, sends an advance through eSewa and agrees the rest in Messenger. The edited photos arrive seven weeks late, and there are fewer of them than she expected. When she complains, the only record is a chat thread in which the number of photos was never written down."),
  P("**A studio on a peak date.** Ramesh runs a small studio in Lalitpur. On one *Mangsir* date he has three weddings booked but staff for only two. He phones a freelance videographer he met at an earlier event and agrees a day rate verbally. Afterwards they disagree about whether travel was included, and at the end of the season Ramesh has no clear record of what each freelancer was paid. Through the same weeks his inbox fills with enquiries from people who ask for a price and never reply."),
  P("**A business hiring an influencer.** The owner of a small clothing brand in Kathmandu wants an influencer to promote a *Dashain* collection. She picks an account with 40,000 followers, pays in advance and receives a post that brings almost no orders. Nobody checked the follower count. Research on social networks shows that fake follower accounts are created to inflate the follower numbers of a target account {{Cresci15}}, and nothing on social media helps a small business in Nepal tell a real audience from an inflated one."),
  P("Table 1 shows where each step of the current process fails."),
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
  H3("1.2.3 Why a Solution Is Needed"),
  P("Research on online marketplaces explains why a structured alternative can help. Resnick and Zeckhauser {{Resnick02|n}} found that eBay's feedback system, despite its weaknesses, supported trade between strangers who would never meet. Gefen, Karahanna and Straub {{Gefen03|n}} showed that trust in an online seller affects whether people intend to buy. Reviews also change what people buy. Chevalier and Mayzlin {{Chevalier06|n}} found that better online reviews of a book raised its sales, and Anderson and Magruder {{AndersonM12|n}} found that restaurants with an extra half-star on Yelp sold out their evening reservations more often. The same body of research warns that reviews can be manipulated when anyone is allowed to post them {{Mayzlin14}}. A hiring platform for Nepal therefore needs two things that social media lacks: a recorded agreement for every booking, and reviews that only real customers can write."),

  H2("1.3 Existing Solutions"),
  H3("1.3.1 Competitive Applications and Their Limitations"),
  P("Four kinds of existing solution were reviewed in November 2026 by using each platform's public website and app as a visitor. Table 2 compares their features, and Appendix I summarises the analysis."),
  ...bullets([
    "**Facebook and Instagram** give creators free reach and are where most clients already look. They have no search by shoot type or date, no prices, no booking record and no check on who writes a comment.",
    "**Fiverr and Upwork** are global freelance marketplaces with profiles, fixed-price packages, payments held by the platform and reviews from completed orders. They are built for work delivered online, charge a commission on each order, and do not use NPR, Bikram Sambat dates or Nepal's districts.",
    "**Xito Events** is a Nepali start-up that lists photography studios and event venues. Its public site helps a visitor discover a studio and send an enquiry, but the booking itself, the price agreement and the review happen outside it.",
    "**Wedding directories run by studios** list a studio's own packages. They show one business, so a client still has to compare studios elsewhere.",
  ]),
  H3("1.3.2 Feature Analysis of Similar Applications"),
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
  H3("1.4.1 What Is Missing in Existing Applications"),
  P("None of the reviewed solutions supports the whole journey of hiring a creative professional for an event in Nepal. Social media is where clients and creators meet, but it stops at the first message. Global marketplaces support the whole journey, but only for remote work, in foreign currency and with a commission. The local directory supports discovery and enquiry, but not the booking itself. Four needs fall into this gap: knowing who is free on a crowded date, agreeing and recording the price and deliverables, trusting reviews and follower counts, and letting studios hire crew for their own jobs."),
  H3("1.4.2 How PhotoSathi Will Be Different"),
  ...bullets([
    "**Availability first:** clients can ask \"who is free on my date\", and the server refuses a booking on a day that is already taken, so double-booking cannot happen.",
    "**Verified trust:** a review can only be written by the client of a completed booking, and follower counts are labelled self-reported until an administrator checks them.",
    "**One record per booking:** the request, any counter-offer, the agreed price, the delivery link, each payment and each deliverable are stored together and confirmed by both sides.",
    "**Built for Nepal:** NPR prices, Bikram Sambat dates beside AD dates, all 77 districts and Nepali-script search.",
    "**Studios and teams:** studios hire freelancers through the same booking flow, and clients can hire a whole team for one brief with a group chat.",
    "**No commission:** payments are recorded, not processed, so the platform needs no payment licence and can stay free for its first users.",
  ]),

  H2("1.5 Proposed Solution Overview"),
  H3("1.5.1 Concept"),
  P("PhotoSathi is one marketplace with three ways in: a website for desktop and phone browsers, and an app for Android and iOS. All three are thin clients of one Django REST API, which holds every business rule, so a rule such as \"only the client of a completed booking may review it\" is written and tested once {{Fielding02}}. A working prototype of the core system was built during the proposal stage and accepted by the supervisor on 23 November 2026. The rest of the project concentrates on validating the problem with real users, refining the system from that evidence, testing it on real devices, evaluating its usability and deploying it. Appendix A shows screens from the prototype, Appendix B shows the architecture and UML diagrams, and Appendix C shows the database design."),
  H3("1.5.2 Main Features"),
  ...bullets([
    "**Finding and pricing:** search and filters by shoot type, district, budget, rating, service and \"free on\" date, with packages priced in NPR and a side-by-side comparison of two creators.",
    "**Booking:** one recorded flow from request to completion, with counter-offers, multi-day bookings and an availability calendar.",
    "**Chat:** real-time one-to-one chat, and group chat for team projects.",
    "**Delivery and money:** delivery by Google Drive, Dropbox or OneDrive link, a deliverables checklist, and payment records that the other side confirms.",
    "**Trust:** verified reviews with replies, creator verification by administrators, reports, and follower checks for influencers.",
    "**Studios and businesses:** studio teams, freelancer hiring, a simple CRM with quotes and invoices, and business insights.",
  ]),
  H3("1.5.3 Benefits for Users"),
  P("Table 3 summarises the target users of PhotoSathi and what each group gains."),
  ...table(
    ["User group", "Main needs", "Benefit from PhotoSathi"],
    [
      ["Clients (couples, families, individuals)", "Find a creator who is free on the date, within budget, and trustworthy", "Prices and availability before the first message, a recorded agreement, and reviews from real customers"],
      ["Freelance creators (photographers, videographers, editors, drone pilots)", "A professional profile, fixed packages in NPR, a calendar and fewer wasted enquiries", "Enquiries from clients who already know the price and date, and no double-booking"],
      ["Photo studios", "A team profile, extra crew for large jobs, and a view of money owed", "Crew hired through recorded bookings, with job margins after crew costs"],
      ["Businesses and influencers", "Businesses hire influencers whose audiences have been checked", "Follower counts labelled and checked, and paid work recorded like any booking"],
      ["Administrators", "Verify creators, handle reports and remove abusive accounts", "One admin area with every booking and review on record"],
    ],
    [2400, 3200, 3426],
    "Target users and their benefits",
  ),

  // 2 -----------------------------------------------------------------
  H1("2. Aim and Objectives"),
  H2("2.1 Project Aim"),
  P("To design, develop and evaluate a web and mobile marketplace that lets clients in Nepal find, compare, book and review photographers, videographers, studios and other creative professionals, with every booking recorded and every review linked to a completed booking."),
  P("The primary user objective is that a client can find a suitable creator who is free on their date, agree a price and book them in one place, in less time than through social media. The primary business objective is that creators and studios receive better-qualified enquiries and keep a reliable record of their bookings, payments and crew."),
  H2("2.2 Project Objectives"),
  H3("2.2.1 SMART Objectives"),
  P("The aim is broken into the SMART objectives in Table 4. Each objective is specific, has a measure of success, is achievable with the available skills and tools, is realistic within the academic year, and has a deadline."),
  ...table(
    ["No.", "Objective", "Measure of success", "Deadline"],
    [
      ["O1", "Confirm the problem with primary research", "Survey of at least 30 clients and 30 creators, plus 3 to 5 interviews, with hypotheses H1 to H7 (Appendix J) analysed", "10 Jan 2027"],
      ["O2", "Review the literature on online marketplaces, trust, reviews and agile development", "At least 8 academic sources critically reviewed in the interim report", "8 Jan 2027"],
      ["O3", "Model the system", "Use case, activity, ER and architecture diagrams cover every MVP flow", "4 Dec 2026"],
      ["O4", "Build the MVP on one API for web and mobile", "Every functional objective in Table 5 works on the website and the app", "7 Mar 2027"],
      ["O5", "Enforce trust rules on the server", "Booking state machine and review rules covered by automated tests, with no review possible without a completed booking", "31 Jan 2027"],
      ["O6", "Test and secure the system", "More than 300 automated tests pass in continuous integration, with no open high-risk issue from the security review", "31 Mar 2027"],
      ["O7", "Evaluate usability with real users", "5 to 8 participants, task success of at least 80% and a mean SUS score of at least 68", "26 Mar 2027"],
      ["O8", "Deploy the system", "Website and API running on a server with Docker and HTTPS, and app test builds installed by testers", "11 Apr 2027"],
      ["O9", "Report and defend the work", "Final report submitted and viva passed", "30 Apr and 14 May 2027"],
    ],
    [700, 2800, 3926, 1600],
    "SMART objectives",
  ),
  H3("2.2.2 Functional Objectives"),
  P("The functional objectives in Table 5 describe what the system must do. Each one is complete when it works on both the website and the mobile app and is covered by automated tests on the API."),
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
  H3("2.2.3 Non-Functional Objectives"),
  P("The non-functional objectives in Table 6 set measurable targets for performance, usability, security and compatibility. Usability is measured with the System Usability Scale {{Brooke96}}, and security is tested with the methods described by Stuttard and Pinto {{Stuttard11|n}}."),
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

  // 3 -----------------------------------------------------------------
  H1("3. Expected Outcomes and Deliverables"),
  H2("3.1 Expected Outcomes"),
  H3("3.1.1 Benefits for Users"),
  ...bullets([
    "**For clients:** less time spent finding a suitable creator, prices and availability known before the first message, and a written record of what was agreed.",
    "**For creators and studios:** fewer enquiries from people who never book, a calendar that prevents double-booking, and records of bookings, payments and crew.",
    "**For trust in the market:** reviews that can only come from real, completed bookings, which addresses the review manipulation described by Mayzlin, Dover and Chevalier {{Mayzlin14|n}}.",
  ]),
  H3("3.1.2 Expected Improvements: Business and Educational Value"),
  P("For the creative industry, PhotoSathi is expected to move hiring from private chats into recorded agreements, which reduces disputes over price, dates and delivery. Studios gain a record of what each job earned after crew costs. For academic value, the project will produce evidence about how people in Nepal currently hire creative professionals, and a measured evaluation of whether a structured booking platform improves on social media. For the developer, it is practice in building and testing one system across web and mobile platforms with an agile process."),
  H2("3.2 Functional Deliverables"),
  P("The main features to be completed are the ten functional objectives in Table 5: accounts and roles, creator profiles and portfolios, search and comparison, the booking flow with availability, real-time and group chat, delivery and payment records, verified reviews, studio teams and freelancer hiring, the CRM with quotes, invoices and insights, and the administration area. Notifications, the influencer listing with the 5,000-follower rule, and a rules-based assistant that turns a plain-language request into search filters are also included."),
  H2("3.3 Technical Deliverables"),
  ...table(
    ["Deliverable", "Description"],
    [
      ["Source code", "Back end, website and mobile app in one private GitHub repository, with the commit history as a record of the build"],
      ["APIs and back-end services", "Django REST API under /api/v1, WebSocket chat, scheduled jobs and email (Appendix D)"],
      ["Database design", "PostgreSQL schema of 33 models with migrations, shown as ER diagrams in Appendix C"],
      ["Website", "Next.js website for desktop and phone browsers"],
      ["Mobile app", "React Native app built with Expo, delivered as Android and iOS test builds"],
      ["Deployment", "Docker Compose files for development and production, Nginx with HTTPS, and database backups"],
      ["Test suite", "Automated API, rule and attack tests run by GitHub Actions on every push"],
    ],
    [2400, 6626],
    "Technical deliverables",
  ),
  H2("3.4 Documentation Deliverables"),
  ...table(
    ["Document", "Contents"],
    [
      ["User manual", "How clients, creators, studios and administrators use each feature, with screenshots"],
      ["Developer guide", "How to run, test and deploy the system, the code structure and the conventions"],
      ["API documentation", "Every endpoint with its method, inputs, outputs and permissions (summarised in Appendix D)"],
      ["Technical specification", "Requirements, architecture, data model and design decisions (summarised in Appendix H)"],
      ["Reports", "Proposal, interim report and final report, with the survey results and usability evaluation"],
      ["Project records", "Trello sprint board, dated decision log and at least 10 signed supervisor meeting logs"],
    ],
    [2400, 6626],
    "Documentation deliverables",
  ),

  // 4 -----------------------------------------------------------------
  H1("4. Methodology"),
  H2("4.1 Development Methodology"),
  H3("4.1.1 Considered Approaches"),
  P("Two broad families of software development life cycle were considered. Plan-driven models such as Waterfall complete each phase (requirements, design, implementation, testing) before the next begins, and they suit projects whose requirements are stable and well understood {{Sommerville16}}. Agile models deliver working software in short iterations and expect requirements to change {{Pressman20}}. PhotoSathi's requirements are expected to change after the survey and after each supervisor meeting, and the module asks for regular, visible progress. Waterfall would also leave most testing until the end, when defects are hardest to fix. A hybrid that plans the deadlines in advance but builds in iterations was the closest alternative. Scrum already provides that, because its sprints sit inside a fixed release plan."),
  P("Three agile methods were compared. Extreme Programming relies on practices such as pair programming that need more than one developer {{Beck04}}. Kanban manages a continuous flow of work without fixed iterations {{Anderson10}}, which gives fewer natural checkpoints for weekly supervision and for the college's meeting logs. Scrum organises work into fixed sprints, each ending with something that can be shown {{Rubin12}}, which matches the module's need for regular and visible progress most closely."),
  H3("4.1.2 Chosen Methodology: Scrum"),
  P("The project follows **Scrum**, adapted for a single developer. Requirements are written as user stories {{Cohn04}} and kept in a product backlog on Trello, ranked with MoSCoW priorities {{Clegg94}}. Work is delivered in sprints of two to three weeks. Each sprint starts with sprint planning, in which the highest-priority stories are chosen, and ends with a working increment that is demonstrated at the weekly supervisor meeting. That meeting acts as the sprint review. Lessons and design choices are written into a dated decision log in the repository, which serves as the retrospective record and as evidence for the reports. The benefits for this project are:"),
  ...bullets([
    "**Visible progress:** every sprint ends with working software that the supervisor can see and test.",
    "**Room for change:** survey results and supervisor feedback go into the backlog and are picked up in the next sprint, without reworking earlier phases.",
    "**Early defects:** tests run inside every sprint, so problems are found while they are still cheap to fix {{Myers11}}.",
    "**Fits a solo developer:** planning, review and retrospective stay lightweight, with the supervisor acting as the voice of the product owner.",
  ]),
  H3("4.1.3 Sprint Plan and Iterations"),
  P("Table 9 shows the sprint plan. Sprint 0 produced the design that the later sprints build on. Sprints 1 and 2 built the prototype that the supervisor accepted. The gap before Sprint 3 holds the proposal, the survey and the interim report, so that Sprints 3 to 5 can act on what users say."),
  ...table(
    ["Sprint", "Dates", "Sprint goal (increment)", "Review"],
    [
      ["Sprint 0", "28 Oct to 13 Nov 2026", "Database schema, API design, wireframes and booking states", "Design walkthrough"],
      ["Sprint 1", "28 Oct to 9 Nov 2026", "Accounts and roles, creator profiles and portfolios, search", "Demo of sign-up and search"],
      ["Sprint 2", "10 to 23 Nov 2026", "Booking flow, chat, reviews, payments, studios and projects", "Prototype accepted (M1)"],
      ["Research", "24 Nov 2026 to 12 Jan 2027", "UML diagrams, proposal, survey and interviews, literature review, backlog re-prioritised", "Proposal and interim report"],
      ["Sprint 3", "13 to 31 Jan 2027", "Changes the survey asks for, mobile app tested on real phones", "Demo on Android and iPhone"],
      ["Sprint 4", "1 to 21 Feb 2027", "Further features agreed with the supervisor", "Feature demo"],
      ["Sprint 5", "22 Feb to 7 Mar 2027", "Accessibility, performance and the security review", "Feature freeze (M6)"],
    ],
    [1300, 2200, 3926, 1600],
    "Sprint plan",
  ),
  P("Inside each sprint the same cycle repeats: plan the sprint, design the stories, build them on the API, the website and the app, test them, review them with the supervisor, and record the lessons."),
  H3("4.1.4 Research and Evaluation Methods"),
  P("The research uses a mixed-methods design {{Saunders19}}. **Questionnaires** for clients and creators, built in Google Forms with mostly closed questions, measure how people find creators, how many they contact, whether prices are known and how far reviews are trusted (hypotheses H1 to H7, Appendix J). **Semi-structured interviews** with 3 to 5 creators or studio owners add detail that a survey cannot capture, such as how far ahead peak dates are booked. To evaluate the finished system, **usability tests** will ask 5 to 8 participants to complete set tasks, such as finding a wedding photographer who is free on a date and booking them. Nielsen and Landauer {{Nielsen93|n}} model how the number of problems found rises with each extra test user and levels off after the first few, so a small group finds most problems. Task success, time and errors will be recorded, and each participant will complete the System Usability Scale {{Brooke96}}. Scores are interpreted with the benchmarks of Bangor, Kortum and Miller {{Bangor08|n}} and Lewis and Sauro {{Lewis18|n}}, whose grading scale places the average SUS score at 68, so 68 is the target."),

  H2("4.2 Web and Mobile Development Framework and Stack"),
  H3("4.2.1 Programming Languages"),
  P("**Python** is used for the back end because Django and its REST and WebSocket libraries are mature and include an admin area, authentication and a database layer. **TypeScript** is used for both the website and the mobile app, so the two clients share one language, one set of types for API data and one set of tools."),
  H3("4.2.2 Frameworks, Libraries and Selection Rationale"),
  ...table(
    ["Layer", "Choice", "Why it was selected", "Alternatives considered"],
    [
      ["Back-end API", "Django 5.2 and Django REST Framework", "Built-in admin, authentication and ORM. One API keeps every rule in one place for web and mobile.", "Node.js with Express (more to build by hand), Laravel"],
      ["Real-time chat", "Django Channels and Redis", "WebSockets inside the same Django project and permissions", "Firebase (data held by a third party)"],
      ["Database", "PostgreSQL 16", "Relational data for bookings and payments, with built-in full-text search and date arrays", "MySQL, MongoDB (weaker for related records)"],
      ["Website", "Next.js 15, React 19, Tailwind CSS 4", "Server rendering for fast pages that search engines can index {{Riva22}}", "Plain React (no server rendering), Angular"],
      ["Mobile app", "React Native with Expo", "One code base for Android and iOS with native components {{Eisenman17}}", "Flutter (Dart, a second language), separate Swift and Kotlin apps"],
      ["Deployment", "Docker, Nginx, GitHub Actions", "The same environment in development and production, HTTPS, and tests on every push", "Manual server set-up"],
    ],
    [1500, 2100, 3126, 2300],
    "Technology stack and rationale",
  ),
  H3("4.2.3 Target Browsers and Platforms"),
  P("The website targets the latest versions of Chrome, Edge, Firefox and Safari on desktop, and Chrome and Safari on phones, with layouts tested from 360 px wide. The mobile app targets Android and iOS from one React Native code base and is tested on a real Android phone and a borrowed iPhone. Both clients use the same API, so a feature that works on one behaves the same on the other."),
  H3("4.2.4 Why These Technologies"),
  P("Three reasons decided the stack. First, one API with two thin clients means each rule is written and tested once, which matters for a single developer. Second, TypeScript on both clients and cross-platform React Native cut the work of supporting three platforms to two code bases {{BiornHansen18}}. Third, every part is free and open source, which fits the zero-budget constraint, and every part is widely used, so documentation and help are easy to find."),

  // 5 -----------------------------------------------------------------
  H1("5. Resource Requirements"),
  H2("5.1 Software Resources"),
  ...table(
    ["Category", "Resource", "Use"],
    [
      ["Development tools", "Visual Studio Code, Git and GitHub, Docker Desktop", "Coding, version control and running the whole system locally"],
      ["Testing frameworks and tools", "Django test runner, GitHub Actions, ESLint, TypeScript checks, contrast checker", "Automated API and rule tests on every push, code checks, accessibility checks"],
      ["Security testing", "Attack tests in the test suite, manual review against the methods of Stuttard and Pinto {{Stuttard11|n}}", "Finding injection, access-control and session weaknesses"],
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
  P("The project has no budget, so every resource is free, open source or already owned. Table 13 summarises the costs, and Appendix G gives the full breakdown. The app is not published to the Google Play Store or Apple App Store during the project. Testers install builds through Expo instead, which avoids the store fees."),
  ...table(
    ["Cost area", "Cost to the project (NPR)", "Note"],
    [
      ["Software licences", "0", "All tools are free or open source"],
      ["Cloud services and hosting", "0", "Free tier or college server"],
      ["Devices and hardware", "0", "Laptop and Android phone already owned, iPhone borrowed"],
      ["Third-party API subscriptions", "0", "Google sign-in and Gmail used within their free limits"],
      ["App store fees", "0", "No store release during the project"],
      ["**Total**", "**0**", ""],
    ],
    [3000, 2400, 3626],
    "Budget summary",
  ),

  SPLIT, // sections 6 to 8 go on landscape pages so the charts can be read
  // 6 -----------------------------------------------------------------
  H1("6. Work Breakdown Structure"),
  ...figure("11-wbs.png", "Work Breakdown Structure of PhotoSathi, organised by Scrum phases", LANDSCAPE_BOX),
  P("The Work Breakdown Structure (Figure 1) divides the project into work packages small enough to plan, estimate and track {{PMI21}}. Level 1 is the whole PhotoSathi web and mobile application project. Level 2 follows the Scrum life cycle the project uses: an initiation phase that produces the prioritised product backlog, Sprint 0 for design, the development sprints, testing, release and deployment, documentation, and the Scrum management work that runs all project long. Level 3 lists the work packages in each phase, including the design, development, testing, deployment and documentation packages asked for in the module template. Development and testing sit inside one dashed frame because they are repeated in every sprint: each sprint is planned, built on the API, website and app, integrated, tested, reviewed with the supervisor and reflected on. Table 14 gives the dates of each phase."),
  ...table(
    ["Level 2 phase", "Main level 3 work packages", "Dates", "Duration"],
    [
      ["1. Initiation and Product Backlog", "Charter, requirements and user stories, survey, competitor analysis, estimates, prioritised backlog", "28 Oct 2026 to 12 Jan 2027", "11 weeks (part-time)"],
      ["2. Sprint 0: Design", "Wireframes, ER schema, API design, UML diagrams, architecture", "28 Oct to 4 Dec 2026", "5 weeks (part-time)"],
      ["3. Development Sprints 1 to 5", "Sprint planning, back end, website, mobile app, integration, review, retrospective", "28 Oct 2026 to 7 Mar 2027", "About 13 weeks of sprints"],
      ["4. Testing", "Unit, API and integration, security, real-device, usability and UAT", "28 Oct 2026 to 31 Mar 2027", "Ongoing, with 3 weeks of user testing"],
      ["5. Release and Deployment", "Server set-up, CI pipeline, Expo test builds, release management, go-live", "29 Mar to 30 Apr 2027", "5 weeks"],
      ["6. Documentation", "User guide, developer guide, API documentation, technical specification, reports", "24 Nov 2026 to 14 May 2027", "Alongside the other phases"],
      ["7. Scrum Management", "Backlog refinement, sprint board, weekly supervisor meetings, decision log, meeting logbook", "28 Oct 2026 to 14 May 2027", "Whole project"],
    ],
    wide([2000, 3826, 1800, 1400]),
    "Phase durations",
  ),

  // 7 -----------------------------------------------------------------
  H1("7. Milestones Listing"),
  P("Table 15 lists the milestones. Project week 1 starts on Monday 26 October 2026. Each milestone produces evidence that can be shown to the supervisor, and the weeks match the diamonds on the Gantt chart.", { keepNext: true }),
  ...table(
    ["No.", "Milestone", "Week", "Date", "Evidence"],
    [
      ["M1", "Project charter and requirements finalised", "Week 3", "13 Nov 2026", "Prioritised product backlog on Trello"],
      ["M2", "UI/UX design, API specification and UML diagrams complete", "Week 6", "4 Dec 2026", "Wireframes, API list, use case, activity, ER and architecture diagrams"],
      ["M3", "Proposal submitted", "Week 7", "11 Dec 2026", "The proposal itself"],
      ["M4", "Survey and interviews complete", "Week 11", "10 Jan 2027", "Response data and analysis"],
      ["M5", "Interim report submitted", "Week 12", "15 Jan 2027", "Interim report with literature review"],
      ["M6", "Core development complete (alpha) and feature freeze", "Week 19", "7 Mar 2027", "Tagged release in GitHub, bugs fixed"],
      ["M7", "Beta release and user testing complete", "Week 22", "26 Mar 2027", "Usability results and SUS scores"],
      ["M8", "Final deployment and release of test builds", "Week 24", "11 Apr 2027", "Live address and Expo builds for testers"],
      ["M9", "Project documentation and final report complete", "Week 27", "30 Apr 2027", "User guide, developer guide, API docs, final report"],
      ["M10", "Viva", "Week 29", "14 May 2027", "Live demonstration"],
    ],
    wide([700, 3626, 1000, 1500, 2200]),
    "Project milestones",
  ),

  // 8 -----------------------------------------------------------------
  H1("8. Project Gantt Chart"),
  // The chart is split by rows over two pages so its text stays readable.
  P("The Gantt chart in Figures 2 and 3 shows every phase and activity of the Work Breakdown Structure on one timeline, with project weeks under the months. For each task it gives the start date, end date, length in days and who works on it.", { keepNext: true }),
  ...figure("16-gantt-part1.png", "Gantt chart, part 1: initiation, design and development sprints", { maxW: 920, maxH: 450 }),
  // No page break: part 1 fills its page, so part 2 starts a new page by itself.
  ...figure("16-gantt-part2.png", "Gantt chart, part 2: testing, release, documentation, Scrum management and milestones", { maxW: 920, maxH: 385 }),
  // Part 2 is drawn a little smaller so the explanation below fits on its page.
  P("The Who column is the resource allocation: the developer is the only full-time resource, the supervisors join planning and reviews, survey respondents join the research, and test users join the usability evaluation. Blue arrows show finish-to-start dependencies, for example the backlog cannot be re-prioritised until the survey is analysed, and Sprint 3 cannot start until it is. The critical path, outlined in red, runs through the survey, the survey-led sprints, the usability evaluation and the final report. A delay in collecting survey responses would push back every later task, which is why risk R2 in Appendix F has its own contingency plan. The solid part of each bar shows work done by 7 December 2026, milestones M1 to M10 match Table 15, and buffer time is left between the feature freeze and the final report."),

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
  P("Table 19 lists the main risks, how likely they are, how much harm they would cause, and the mitigation for each. Likelihood and impact are rated low, medium or high, and any risk rated high on either scale is reviewed at every supervisor meeting."),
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
  P("The functional requirements are the ten functional objectives in Table 5, and the non-functional requirements are in Table 6. Table 21 gives the technical specification of the system."),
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
