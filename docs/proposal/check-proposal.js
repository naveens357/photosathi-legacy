/**
 * Checks the built proposal against the house style for its prose:
 * no semicolons anywhere, and no paragraph that opens with a vague subject
 * ("This", "It", "Its", "It's", "There is", "There are").
 *
 * Usage (from a folder where the `jszip` npm package is installed):
 *     node check-proposal.js <proposal.docx>
 * Exits with code 1 and lists the offending paragraphs if a rule is broken.
 */
const fs = require("fs");
const JSZip = require("jszip");

const file = process.argv[2] || "PhotoSathi-Proposal.docx";

/** Decode the few XML entities Word writes, so "&amp;" is not read as a semicolon. */
const decode = (s) => s
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"")
  .replace(/&apos;/g, "'").replace(/&amp;/g, "&");

JSZip.loadAsync(fs.readFileSync(file)).then(async (zip) => {
  const xml = await zip.file("word/document.xml").async("string");
  // Field codes (CITATION, TOC switches) are not prose, so they are dropped.
  const paras = xml.split(/<w:p[ >]/)
    .map((p) => decode(p.replace(/<w:instrText[^>]*>[^<]*<\/w:instrText>/g, "").replace(/<[^>]+>/g, "")).trim())
    .filter(Boolean);
  const semi = paras.filter((p) => p.includes(";"));
  const vague = paras.filter((p) => /^(This|It|Its|It's|There is|There are)\b/.test(p));
  for (const p of semi) console.log("semicolon:", p.slice(0, 100));
  for (const p of vague) console.log("vague opening:", p.slice(0, 100));
  console.log(`${paras.length} paragraphs checked, ${semi.length} with semicolons, ${vague.length} with vague openings`);
  process.exitCode = semi.length || vague.length ? 1 : 0;
});
