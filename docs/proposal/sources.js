/**
 * Every source cited in the proposal, in the shape Word's source manager
 * (References > Manage Sources) stores them.
 *
 * The build writes these into the document's bibliography part, so Word
 * knows every source. In the text a source is cited with a token:
 *   {{Tag}}    becomes a Word citation such as "(Kemp, 2026)"
 *   {{Tag|n}}  hides the author, giving "(2026)" after a name in the sentence
 * Word then generates section 11 from the cited sources in its built-in
 * Harvard - Anglia style.
 *
 * `cite` is the text shown before Word refreshes the fields, and `ref` is
 * the reference-list entry shown before Word rebuilds the bibliography.
 * Both are replaced by Word's own output when fields are updated.
 */
const person = (last, first, middle = "") => ({ last, first, middle });

const SOURCES = [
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
    tag: "Budhathoki20", type: "DocumentFromInternetSite", year: "2020", month: "November", day: "22", cite: "Budhathoki",
    authors: [person("Budhathoki", "B")],
    title: "Another wedding season in Nepal: why too few dates for too many couples every year?",
    site: "OnlineKhabar English", url: "https://english.onlinekhabar.com/another-wedding-season-in-nepal-why-too-few-dates-for-too-many-couples-every-year.html",
    accessed: ["2026", "December", "7"],
    ref: "Budhathoki, B., 2020. *Another wedding season in Nepal: why too few dates for too many couples every year?* [online] OnlineKhabar English, 22 November. Available at: <https://english.onlinekhabar.com/another-wedding-season-in-nepal-why-too-few-dates-for-too-many-couples-every-year.html> [Accessed 7 December 2026].",
  },
  {
    tag: "Chevalier06", type: "JournalArticle", year: "2006", cite: "Chevalier and Mayzlin",
    authors: [person("Chevalier", "J", "A"), person("Mayzlin", "D")],
    title: "The effect of word of mouth on sales: online book reviews", journal: "Journal of Marketing Research",
    volume: "43", issue: "3", pages: "345-354",
    ref: "Chevalier, J.A. and Mayzlin, D., 2006. The effect of word of mouth on sales: online book reviews. *Journal of Marketing Research*, 43(3), pp.345-354.",
  },
  {
    tag: "Clegg94", type: "Book", year: "1994", cite: "Clegg and Barker",
    authors: [person("Clegg", "D"), person("Barker", "R")],
    title: "Case method fast-track: a RAD approach", city: "Wokingham", publisher: "Addison-Wesley",
    ref: "Clegg, D. and Barker, R., 1994. *Case method fast-track: a RAD approach*. Wokingham: Addison-Wesley.",
  },
  {
    tag: "Django25", type: "InternetSite", year: "2025", cite: "Django Software Foundation",
    corporate: "Django Software Foundation", title: "Django documentation",
    url: "https://docs.djangoproject.com/", accessed: ["2026", "December", "1"],
    ref: "Django Software Foundation, 2025. *Django documentation*. [online] Available at: <https://docs.djangoproject.com/> [Accessed 1 December 2026].",
  },
  {
    tag: "FTC24", type: "DocumentFromInternetSite", year: "2024", month: "August", day: "14", cite: "Federal Trade Commission",
    corporate: "Federal Trade Commission",
    title: "Federal Trade Commission announces final rule banning fake reviews and testimonials",
    site: "Federal Trade Commission",
    url: "https://www.ftc.gov/news-events/news/press-releases/2024/08/federal-trade-commission-announces-final-rule-banning-fake-reviews-testimonials",
    accessed: ["2026", "December", "7"],
    ref: "Federal Trade Commission, 2024. *Federal Trade Commission announces final rule banning fake reviews and testimonials*. [online] 14 August. Available at: <https://www.ftc.gov/news-events/news/press-releases/2024/08/federal-trade-commission-announces-final-rule-banning-fake-reviews-testimonials> [Accessed 7 December 2026].",
  },
  {
    tag: "Fielding00", type: "Report", year: "2000", cite: "Fielding",
    authors: [person("Fielding", "R", "T")],
    title: "Architectural styles and the design of network-based software architectures",
    thesisType: "PhD thesis", city: "Irvine, CA", publisher: "University of California, Irvine",
    ref: "Fielding, R.T., 2000. *Architectural styles and the design of network-based software architectures*. Ph.D. University of California, Irvine.",
  },
  {
    tag: "Fiverr", type: "InternetSite", year: "n.d.", cite: "Fiverr",
    corporate: "Fiverr", title: "Fiverr", url: "https://www.fiverr.com/", accessed: ["2026", "November", "22"],
    ref: "Fiverr, n.d. *Fiverr*. [online] Available at: <https://www.fiverr.com/> [Accessed 22 November 2026].",
  },
  {
    tag: "Gefen03", type: "JournalArticle", year: "2003", cite: "Gefen, Karahanna and Straub",
    authors: [person("Gefen", "D"), person("Karahanna", "E"), person("Straub", "D", "W")],
    title: "Trust and TAM in online shopping: an integrated model", journal: "MIS Quarterly",
    volume: "27", issue: "1", pages: "51-90",
    ref: "Gefen, D., Karahanna, E. and Straub, D.W., 2003. Trust and TAM in online shopping: an integrated model. *MIS Quarterly*, 27(1), pp.51-90.",
  },
  {
    tag: "Kemp26", type: "DocumentFromInternetSite", year: "2026", month: "November", day: "5", cite: "Kemp",
    authors: [person("Kemp", "S")],
    title: "Digital 2027: Nepal", site: "DataReportal",
    url: "https://datareportal.com/reports/digital-2027-nepal", accessed: ["2026", "December", "7"],
    ref: "Kemp, S., 2026. *Digital 2027: Nepal*. [online] DataReportal, 5 November. Available at: <https://datareportal.com/reports/digital-2027-nepal> [Accessed 7 December 2026].",
  },
  {
    tag: "KPost25", type: "DocumentFromInternetSite", year: "2025", month: "July", day: "20", cite: "The Kathmandu Post",
    corporate: "The Kathmandu Post",
    title: "Unregistered online sellers now illegal in Nepal under new e-commerce law", site: "The Kathmandu Post",
    url: "https://kathmandupost.com/money/2025/07/20/unregistered-online-sellers-now-illegal-in-nepal-under-new-e-commerce-law",
    accessed: ["2026", "December", "7"],
    ref: "The Kathmandu Post, 2025. *Unregistered online sellers now illegal in Nepal under new e-commerce law*. [online] 20 July. Available at: <https://kathmandupost.com/money/2025/07/20/unregistered-online-sellers-now-illegal-in-nepal-under-new-e-commerce-law> [Accessed 7 December 2026].",
  },
  {
    tag: "Luca16", type: "Report", year: "2016", cite: "Luca",
    authors: [person("Luca", "M")],
    title: "Reviews, reputation, and revenue: the case of Yelp.com",
    thesisType: "Harvard Business School NOM Unit Working Paper No. 12-016",
    city: "Boston, MA", publisher: "Harvard Business School (NOM Unit Working Paper No. 12-016)",
    ref: "Luca, M., 2016. *Reviews, reputation, and revenue: the case of Yelp.com*. Harvard Business School NOM Unit Working Paper No. 12-016. Boston, MA: Harvard Business School.",
  },
  {
    tag: "Mayzlin14", type: "JournalArticle", year: "2014", cite: "Mayzlin, Dover and Chevalier",
    authors: [person("Mayzlin", "D"), person("Dover", "Y"), person("Chevalier", "J")],
    title: "Promotional reviews: an empirical investigation of online review manipulation",
    journal: "American Economic Review", volume: "104", issue: "8", pages: "2421-2455",
    ref: "Mayzlin, D., Dover, Y. and Chevalier, J., 2014. Promotional reviews: an empirical investigation of online review manipulation. *American Economic Review*, 104(8), pp.2421-2455.",
  },
  {
    tag: "Nielsen00", type: "DocumentFromInternetSite", year: "2000", cite: "Nielsen",
    authors: [person("Nielsen", "J")],
    title: "Why you only need to test with 5 users", site: "Nielsen Norman Group",
    url: "https://www.nngroup.com/articles/why-you-only-need-to-test-with-5-users/", accessed: ["2026", "December", "1"],
    ref: "Nielsen, J., 2000. *Why you only need to test with 5 users*. [online] Nielsen Norman Group. Available at: <https://www.nngroup.com/articles/why-you-only-need-to-test-with-5-users/> [Accessed 1 December 2026].",
  },
  {
    tag: "OWASP21", type: "InternetSite", year: "2021", cite: "OWASP Foundation",
    corporate: "OWASP Foundation", title: "OWASP Top 10:2021",
    url: "https://owasp.org/Top10/", accessed: ["2026", "December", "1"],
    ref: "OWASP Foundation, 2021. *OWASP Top 10:2021*. [online] Available at: <https://owasp.org/Top10/> [Accessed 1 December 2026].",
  },
  {
    tag: "Pressman20", type: "Book", year: "2020", cite: "Pressman and Maxim",
    authors: [person("Pressman", "R", "S"), person("Maxim", "B", "R")],
    title: "Software engineering: a practitioner's approach", edition: "9th",
    city: "New York", publisher: "McGraw-Hill Education",
    ref: "Pressman, R.S. and Maxim, B.R., 2020. *Software engineering: a practitioner's approach*. 9th ed. New York: McGraw-Hill Education.",
  },
  {
    tag: "PMI21", type: "Book", year: "2021", cite: "Project Management Institute",
    corporate: "Project Management Institute",
    title: "A guide to the project management body of knowledge (PMBOK guide)", edition: "7th",
    city: "Newtown Square, PA", publisher: "Project Management Institute",
    ref: "Project Management Institute, 2021. *A guide to the project management body of knowledge (PMBOK guide)*. 7th ed. Newtown Square, PA: Project Management Institute.",
  },
  {
    tag: "Ray25", type: "DocumentFromInternetSite", year: "2025", month: "July", day: "22", cite: "Ray",
    authors: [person("Ray", "A")],
    title: "Nepal recorded 52 daily cybercrime cases last fiscal", site: "The Kathmandu Post",
    url: "https://kathmandupost.com/national/2025/07/22/nepal-recorded-52-daily-cybercrime-cases-last-fiscal",
    accessed: ["2026", "December", "7"],
    ref: "Ray, A., 2025. *Nepal recorded 52 daily cybercrime cases last fiscal*. [online] The Kathmandu Post, 22 July. Available at: <https://kathmandupost.com/national/2025/07/22/nepal-recorded-52-daily-cybercrime-cases-last-fiscal> [Accessed 7 December 2026].",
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
    tag: "Saunders19", type: "Book", year: "2019", cite: "Saunders, Lewis and Thornhill",
    authors: [person("Saunders", "M"), person("Lewis", "P"), person("Thornhill", "A")],
    title: "Research methods for business students", edition: "8th", city: "Harlow", publisher: "Pearson",
    ref: "Saunders, M., Lewis, P. and Thornhill, A., 2019. *Research methods for business students*. 8th ed. Harlow: Pearson.",
  },
  {
    tag: "Schwaber20", type: "InternetSite", year: "2020", cite: "Schwaber and Sutherland",
    authors: [person("Schwaber", "K"), person("Sutherland", "J")],
    title: "The Scrum guide", url: "https://scrumguides.org/scrum-guide.html", accessed: ["2026", "December", "1"],
    ref: "Schwaber, K. and Sutherland, J., 2020. *The Scrum guide*. [online] Available at: <https://scrumguides.org/scrum-guide.html> [Accessed 1 December 2026].",
  },
  {
    tag: "Sommerville16", type: "Book", year: "2016", cite: "Sommerville",
    authors: [person("Sommerville", "I")],
    title: "Software engineering", edition: "10th", city: "Harlow", publisher: "Pearson",
    ref: "Sommerville, I., 2016. *Software engineering*. 10th ed. Harlow: Pearson.",
  },
  {
    tag: "Xito", type: "InternetSite", year: "n.d.", cite: "Xito Events",
    corporate: "Xito Events", title: "Xito Events", url: "https://xitoevent.com/", accessed: ["2026", "November", "22"],
    ref: "Xito Events, n.d. *Xito Events*. [online] Available at: <https://xitoevent.com/> [Accessed 22 November 2026].",
  },
];

module.exports = { SOURCES };
