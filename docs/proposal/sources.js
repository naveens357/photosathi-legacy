/**
 * Every source cited in the proposal, in the shape Word's source manager
 * (References > Manage Sources) stores them.
 *
 * The owner asked for books, journal papers and articles only, so there
 * are no product websites, documentation pages or press releases here.
 * Each entry was checked against the publisher, a DOI record (Crossref)
 * or a library catalogue before it was added.
 *
 * The build writes these into the document's bibliography part, so Word
 * knows every source. In the text a source is cited with a token:
 *   {{Tag}}    becomes a Word citation such as "(Kemp, 2026)"
 *   {{Tag|n}}  hides the author, giving "(2026)" after a name in the sentence
 * Word then generates the reference list from the cited sources in its
 * Harvard - Anglia style.
 *
 * `cite` is the author text shown before Word refreshes the fields, and
 * `ref` is the reference-list entry shown before Word rebuilds the
 * bibliography. Word replaces both with its own output.
 */
const person = (last, first, middle = "") => ({ last, first, middle });

const SOURCES = [
  // ------------------------------------------------------------ books
  {
    tag: "Anderson10", type: "Book", year: "2010", cite: "Anderson",
    authors: [person("Anderson", "D", "J")],
    title: "Kanban: successful evolutionary change for your technology business",
    city: "Sequim, WA", publisher: "Blue Hole Press",
    ref: "Anderson, D.J., 2010. *Kanban: successful evolutionary change for your technology business*. Sequim, WA: Blue Hole Press.",
  },
  {
    tag: "Beck04", type: "Book", year: "2004", cite: "Beck and Andres",
    authors: [person("Beck", "K"), person("Andres", "C")],
    title: "Extreme programming explained: embrace change", edition: "2nd",
    city: "Boston, MA", publisher: "Addison-Wesley",
    ref: "Beck, K. and Andres, C., 2004. *Extreme programming explained: embrace change*. 2nd ed. Boston, MA: Addison-Wesley.",
  },
  {
    tag: "Brooke96", type: "BookSection", year: "1996", cite: "Brooke",
    authors: [person("Brooke", "J")],
    editors: [person("Jordan", "P", "W"), person("Thomas", "B"), person("Weerdmeester", "B", "A"), person("McClelland", "I", "L")],
    title: "SUS: a 'quick and dirty' usability scale", bookTitle: "Usability evaluation in industry",
    city: "London", publisher: "Taylor & Francis", pages: "189-194",
    ref: "Brooke, J., 1996. SUS: a 'quick and dirty' usability scale. In: P.W. Jordan, B. Thomas, B.A. Weerdmeester and I.L. McClelland, eds. *Usability evaluation in industry*. London: Taylor & Francis. pp.189-194.",
  },
  {
    tag: "Clegg94", type: "Book", year: "1994", cite: "Clegg and Barker",
    authors: [person("Clegg", "D"), person("Barker", "R")],
    title: "Case method fast-track: a RAD approach", city: "Wokingham", publisher: "Addison-Wesley",
    ref: "Clegg, D. and Barker, R., 1994. *Case method fast-track: a RAD approach*. Wokingham: Addison-Wesley.",
  },
  {
    tag: "Cohn04", type: "Book", year: "2004", cite: "Cohn",
    authors: [person("Cohn", "M")],
    title: "User stories applied: for agile software development", city: "Boston, MA", publisher: "Addison-Wesley",
    ref: "Cohn, M., 2004. *User stories applied: for agile software development*. Boston, MA: Addison-Wesley.",
  },
  {
    tag: "Eisenman17", type: "Book", year: "2017", cite: "Eisenman",
    authors: [person("Eisenman", "B")],
    title: "Learning React Native: building native mobile apps with JavaScript", edition: "2nd",
    city: "Sebastopol, CA", publisher: "O'Reilly Media",
    ref: "Eisenman, B., 2017. *Learning React Native: building native mobile apps with JavaScript*. 2nd ed. Sebastopol, CA: O'Reilly Media.",
  },
  {
    tag: "Garrett11", type: "Book", year: "2011", cite: "Garrett",
    authors: [person("Garrett", "J", "J")],
    title: "The elements of user experience: user-centered design for the web and beyond", edition: "2nd",
    city: "Berkeley, CA", publisher: "New Riders",
    ref: "Garrett, J.J., 2011. *The elements of user experience: user-centered design for the web and beyond*. 2nd ed. Berkeley, CA: New Riders.",
  },
  {
    tag: "Hoffer19", type: "Book", year: "2019", cite: "Hoffer, Ramesh and Topi",
    authors: [person("Hoffer", "J", "A"), person("Ramesh", "V"), person("Topi", "H")],
    title: "Modern database management", edition: "13th", city: "Hoboken, NJ", publisher: "Pearson",
    ref: "Hoffer, J.A., Ramesh, V. and Topi, H., 2019. *Modern database management*. 13th ed. Hoboken, NJ: Pearson.",
  },
  {
    tag: "Myers11", type: "Book", year: "2011", cite: "Myers, Badgett and Sandler",
    authors: [person("Myers", "G", "J"), person("Badgett", "T"), person("Sandler", "C")],
    title: "The art of software testing", edition: "3rd", city: "Hoboken, NJ", publisher: "John Wiley & Sons",
    ref: "Myers, G.J., Badgett, T. and Sandler, C., 2011. *The art of software testing*. 3rd ed. Hoboken, NJ: John Wiley & Sons.",
  },
  {
    tag: "PMI21", type: "Book", year: "2021", cite: "Project Management Institute",
    corporate: "Project Management Institute",
    title: "A guide to the project management body of knowledge (PMBOK guide)", edition: "7th",
    city: "Newtown Square, PA", publisher: "Project Management Institute",
    ref: "Project Management Institute, 2021. *A guide to the project management body of knowledge (PMBOK guide)*. 7th ed. Newtown Square, PA: Project Management Institute.",
  },
  {
    tag: "Pressman20", type: "Book", year: "2020", cite: "Pressman and Maxim",
    authors: [person("Pressman", "R", "S"), person("Maxim", "B", "R")],
    title: "Software engineering: a practitioner's approach", edition: "9th",
    city: "New York", publisher: "McGraw-Hill Education",
    ref: "Pressman, R.S. and Maxim, B.R., 2020. *Software engineering: a practitioner's approach*. 9th ed. New York: McGraw-Hill Education.",
  },
  {
    tag: "Resnick02", type: "BookSection", year: "2002", cite: "Resnick and Zeckhauser",
    authors: [person("Resnick", "P"), person("Zeckhauser", "R")],
    editors: [person("Baye", "M", "R")],
    title: "Trust among strangers in internet transactions: empirical analysis of eBay's reputation system",
    bookTitle: "The economics of the internet and e-commerce (Advances in Applied Microeconomics, 11)",
    city: "Amsterdam", publisher: "Elsevier", pages: "127-157",
    ref: "Resnick, P. and Zeckhauser, R., 2002. Trust among strangers in internet transactions: empirical analysis of eBay's reputation system. In: M.R. Baye, ed. *The economics of the internet and e-commerce*. Advances in Applied Microeconomics, 11. Amsterdam: Elsevier. pp.127-157.",
  },
  {
    tag: "Riva22", type: "Book", year: "2022", cite: "Riva",
    authors: [person("Riva", "M")],
    title: "Real-world Next.js: build scalable, high-performance, and modern web applications using Next.js",
    city: "Birmingham", publisher: "Packt Publishing",
    ref: "Riva, M., 2022. *Real-world Next.js: build scalable, high-performance, and modern web applications using Next.js*. Birmingham: Packt Publishing.",
  },
  {
    tag: "Rubin12", type: "Book", year: "2012", cite: "Rubin",
    authors: [person("Rubin", "K", "S")],
    title: "Essential Scrum: a practical guide to the most popular agile process",
    city: "Upper Saddle River, NJ", publisher: "Addison-Wesley",
    ref: "Rubin, K.S., 2012. *Essential Scrum: a practical guide to the most popular agile process*. Upper Saddle River, NJ: Addison-Wesley.",
  },
  {
    tag: "Saunders19", type: "Book", year: "2019", cite: "Saunders, Lewis and Thornhill",
    authors: [person("Saunders", "M"), person("Lewis", "P"), person("Thornhill", "A")],
    title: "Research methods for business students", edition: "8th", city: "Harlow", publisher: "Pearson",
    ref: "Saunders, M., Lewis, P. and Thornhill, A., 2019. *Research methods for business students*. 8th ed. Harlow: Pearson.",
  },
  {
    tag: "Sommerville16", type: "Book", year: "2016", cite: "Sommerville",
    authors: [person("Sommerville", "I")],
    title: "Software engineering", edition: "10th", city: "Harlow", publisher: "Pearson",
    ref: "Sommerville, I., 2016. *Software engineering*. 10th ed. Harlow: Pearson.",
  },
  {
    tag: "Stuttard11", type: "Book", year: "2011", cite: "Stuttard and Pinto",
    authors: [person("Stuttard", "D"), person("Pinto", "M")],
    title: "The web application hacker's handbook: finding and exploiting security flaws", edition: "2nd",
    city: "Indianapolis, IN", publisher: "Wiley",
    ref: "Stuttard, D. and Pinto, M., 2011. *The web application hacker's handbook: finding and exploiting security flaws*. 2nd ed. Indianapolis, IN: Wiley.",
  },

  // ------------------------------------------------- journal and conference papers
  {
    tag: "AndersonM12", type: "JournalArticle", year: "2012", cite: "Anderson and Magruder",
    authors: [person("Anderson", "M"), person("Magruder", "J")],
    title: "Learning from the crowd: regression discontinuity estimates of the effects of an online review database",
    journal: "The Economic Journal", volume: "122", issue: "563", pages: "957-989",
    ref: "Anderson, M. and Magruder, J., 2012. Learning from the crowd: regression discontinuity estimates of the effects of an online review database. *The Economic Journal*, 122(563), pp.957-989.",
  },
  {
    tag: "Bangor08", type: "JournalArticle", year: "2008", cite: "Bangor, Kortum and Miller",
    authors: [person("Bangor", "A"), person("Kortum", "P", "T"), person("Miller", "J", "T")],
    title: "An empirical evaluation of the System Usability Scale",
    journal: "International Journal of Human-Computer Interaction", volume: "24", issue: "6", pages: "574-594",
    ref: "Bangor, A., Kortum, P.T. and Miller, J.T., 2008. An empirical evaluation of the System Usability Scale. *International Journal of Human-Computer Interaction*, 24(6), pp.574-594.",
  },
  {
    tag: "BiornHansen17", type: "ConferenceProceedings", year: "2017", cite: "Biørn-Hansen, Majchrzak and Grønli",
    authors: [person("Biørn-Hansen", "A"), person("Majchrzak", "T", "A"), person("Grønli", "T-M")],
    title: "Progressive web apps: the possible web-native unifier for mobile development",
    conference: "Proceedings of the 13th International Conference on Web Information Systems and Technologies (WEBIST 2017)",
    city: "Porto", publisher: "SCITEPRESS", pages: "344-351",
    ref: "Biørn-Hansen, A., Majchrzak, T.A. and Grønli, T.-M., 2017. Progressive web apps: the possible web-native unifier for mobile development. In: *Proceedings of the 13th International Conference on Web Information Systems and Technologies (WEBIST 2017)*. Porto: SCITEPRESS. pp.344-351.",
  },
  {
    tag: "BiornHansen18", type: "JournalArticle", year: "2018", cite: "Biørn-Hansen, Grønli and Ghinea",
    authors: [person("Biørn-Hansen", "A"), person("Grønli", "T-M"), person("Ghinea", "G")],
    title: "A survey and taxonomy of core concepts and research challenges in cross-platform mobile development",
    journal: "ACM Computing Surveys", volume: "51", issue: "5", pages: "1-34",
    ref: "Biørn-Hansen, A., Grønli, T.-M. and Ghinea, G., 2018. A survey and taxonomy of core concepts and research challenges in cross-platform mobile development. *ACM Computing Surveys*, 51(5), pp.1-34.",
  },
  {
    tag: "Chevalier06", type: "JournalArticle", year: "2006", cite: "Chevalier and Mayzlin",
    authors: [person("Chevalier", "J", "A"), person("Mayzlin", "D")],
    title: "The effect of word of mouth on sales: online book reviews", journal: "Journal of Marketing Research",
    volume: "43", issue: "3", pages: "345-354",
    ref: "Chevalier, J.A. and Mayzlin, D., 2006. The effect of word of mouth on sales: online book reviews. *Journal of Marketing Research*, 43(3), pp.345-354.",
  },
  {
    tag: "Cresci15", type: "JournalArticle", year: "2015", cite: "Cresci et al.",
    authors: [person("Cresci", "S"), person("Di Pietro", "R"), person("Petrocchi", "M"), person("Spognardi", "A"), person("Tesconi", "M")],
    title: "Fame for sale: efficient detection of fake Twitter followers", journal: "Decision Support Systems",
    volume: "80", pages: "56-71",
    ref: "Cresci, S., Di Pietro, R., Petrocchi, M., Spognardi, A. and Tesconi, M., 2015. Fame for sale: efficient detection of fake Twitter followers. *Decision Support Systems*, 80, pp.56-71.",
  },
  {
    tag: "Fielding02", type: "JournalArticle", year: "2002", cite: "Fielding and Taylor",
    authors: [person("Fielding", "R", "T"), person("Taylor", "R", "N")],
    title: "Principled design of the modern Web architecture", journal: "ACM Transactions on Internet Technology",
    volume: "2", issue: "2", pages: "115-150",
    ref: "Fielding, R.T. and Taylor, R.N., 2002. Principled design of the modern Web architecture. *ACM Transactions on Internet Technology*, 2(2), pp.115-150.",
  },
  {
    tag: "Gefen03", type: "JournalArticle", year: "2003", cite: "Gefen, Karahanna and Straub",
    authors: [person("Gefen", "D"), person("Karahanna", "E"), person("Straub", "D", "W")],
    title: "Trust and TAM in online shopping: an integrated model", journal: "MIS Quarterly",
    volume: "27", issue: "1", pages: "51-90",
    ref: "Gefen, D., Karahanna, E. and Straub, D.W., 2003. Trust and TAM in online shopping: an integrated model. *MIS Quarterly*, 27(1), pp.51-90.",
  },
  {
    tag: "Kassi18", type: "JournalArticle", year: "2018", cite: "Kässi and Lehdonvirta",
    authors: [person("Kässi", "O"), person("Lehdonvirta", "V")],
    title: "Online labour index: measuring the online gig economy for policy and research",
    journal: "Technological Forecasting and Social Change", volume: "137", pages: "241-248",
    ref: "Kässi, O. and Lehdonvirta, V., 2018. Online labour index: measuring the online gig economy for policy and research. *Technological Forecasting and Social Change*, 137, pp.241-248.",
  },
  {
    tag: "Lewis18", type: "JournalArticle", year: "2018", cite: "Lewis and Sauro",
    authors: [person("Lewis", "J", "R"), person("Sauro", "J")],
    title: "Item benchmarks for the System Usability Scale", journal: "Journal of Usability Studies",
    volume: "13", issue: "3", pages: "158-167",
    ref: "Lewis, J.R. and Sauro, J., 2018. Item benchmarks for the System Usability Scale. *Journal of Usability Studies*, 13(3), pp.158-167.",
  },
  {
    tag: "Mayzlin14", type: "JournalArticle", year: "2014", cite: "Mayzlin, Dover and Chevalier",
    authors: [person("Mayzlin", "D"), person("Dover", "Y"), person("Chevalier", "J")],
    title: "Promotional reviews: an empirical investigation of online review manipulation",
    journal: "American Economic Review", volume: "104", issue: "8", pages: "2421-2455",
    ref: "Mayzlin, D., Dover, Y. and Chevalier, J., 2014. Promotional reviews: an empirical investigation of online review manipulation. *American Economic Review*, 104(8), pp.2421-2455.",
  },
  {
    tag: "Nielsen93", type: "ConferenceProceedings", year: "1993", cite: "Nielsen and Landauer",
    authors: [person("Nielsen", "J"), person("Landauer", "T", "K")],
    title: "A mathematical model of the finding of usability problems",
    conference: "Proceedings of the INTERACT '93 and CHI '93 Conference on Human Factors in Computing Systems",
    city: "New York", publisher: "ACM", pages: "206-213",
    ref: "Nielsen, J. and Landauer, T.K., 1993. A mathematical model of the finding of usability problems. In: *Proceedings of the INTERACT '93 and CHI '93 Conference on Human Factors in Computing Systems*. New York: ACM. pp.206-213.",
  },
  {
    tag: "Rochet03", type: "JournalArticle", year: "2003", cite: "Rochet and Tirole",
    authors: [person("Rochet", "J-C"), person("Tirole", "J")],
    title: "Platform competition in two-sided markets", journal: "Journal of the European Economic Association",
    volume: "1", issue: "4", pages: "990-1029",
    ref: "Rochet, J.-C. and Tirole, J., 2003. Platform competition in two-sided markets. *Journal of the European Economic Association*, 1(4), pp.990-1029.",
  },
  {
    tag: "Wasserman10", type: "ConferenceProceedings", year: "2010", cite: "Wasserman",
    authors: [person("Wasserman", "A", "I")],
    title: "Software engineering issues for mobile application development",
    conference: "Proceedings of the FSE/SDP Workshop on Future of Software Engineering Research (FoSER '10)",
    city: "New York", publisher: "ACM", pages: "397-400",
    ref: "Wasserman, A.I., 2010. Software engineering issues for mobile application development. In: *Proceedings of the FSE/SDP Workshop on Future of Software Engineering Research (FoSER '10)*. New York: ACM. pp.397-400.",
  },

  // ------------------------------------------------- articles (news and reports)
  {
    tag: "Budhathoki20", type: "ArticleInAPeriodical", year: "2020", month: "November", day: "22", cite: "Budhathoki",
    authors: [person("Budhathoki", "B")],
    title: "Another wedding season in Nepal: why too few dates for too many couples every year?",
    periodical: "OnlineKhabar English",
    url: "https://english.onlinekhabar.com/another-wedding-season-in-nepal-why-too-few-dates-for-too-many-couples-every-year.html",
    accessed: ["2026", "December", "7"],
    ref: "Budhathoki, B., 2020. Another wedding season in Nepal: why too few dates for too many couples every year? *OnlineKhabar English*, 22 November. [online] Available at: <https://english.onlinekhabar.com/another-wedding-season-in-nepal-why-too-few-dates-for-too-many-couples-every-year.html> [Accessed 7 December 2026].",
  },
  {
    tag: "Kemp26", type: "ArticleInAPeriodical", year: "2026", month: "November", day: "5", cite: "Kemp",
    authors: [person("Kemp", "S")],
    title: "Digital 2027: Nepal", periodical: "DataReportal",
    url: "https://datareportal.com/reports/digital-2027-nepal", accessed: ["2026", "December", "7"],
    ref: "Kemp, S., 2026. Digital 2027: Nepal. *DataReportal*, 5 November. [online] Available at: <https://datareportal.com/reports/digital-2027-nepal> [Accessed 7 December 2026].",
  },
  {
    tag: "KPost25", type: "ArticleInAPeriodical", year: "2025", month: "July", day: "20", cite: "The Kathmandu Post",
    corporate: "The Kathmandu Post",
    title: "Unregistered online sellers now illegal in Nepal under new e-commerce law", periodical: "The Kathmandu Post",
    url: "https://kathmandupost.com/money/2025/07/20/unregistered-online-sellers-now-illegal-in-nepal-under-new-e-commerce-law",
    accessed: ["2026", "December", "7"],
    ref: "The Kathmandu Post, 2025. Unregistered online sellers now illegal in Nepal under new e-commerce law. *The Kathmandu Post*, 20 July. [online] Available at: <https://kathmandupost.com/money/2025/07/20/unregistered-online-sellers-now-illegal-in-nepal-under-new-e-commerce-law> [Accessed 7 December 2026].",
  },
  {
    tag: "Ray25", type: "ArticleInAPeriodical", year: "2025", month: "July", day: "22", cite: "Ray",
    authors: [person("Ray", "A")],
    title: "Nepal recorded 52 daily cybercrime cases last fiscal", periodical: "The Kathmandu Post",
    url: "https://kathmandupost.com/national/2025/07/22/nepal-recorded-52-daily-cybercrime-cases-last-fiscal",
    accessed: ["2026", "December", "7"],
    ref: "Ray, A., 2025. Nepal recorded 52 daily cybercrime cases last fiscal. *The Kathmandu Post*, 22 July. [online] Available at: <https://kathmandupost.com/national/2025/07/22/nepal-recorded-52-daily-cybercrime-cases-last-fiscal> [Accessed 7 December 2026].",
  },
];

module.exports = { SOURCES };
