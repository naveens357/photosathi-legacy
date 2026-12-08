/**
 * Black-and-white fills that tell the ten WBS epics apart, shared by the
 * WBS tree (wbs.mjs) and the Gantt chart (gantt.mjs) so an epic looks the
 * same in both. The owner asked for black-and-white diagrams that print
 * well on a mono printer, so grey shades and line patterns replace colour.
 */

/** SVG <pattern> definitions. Put inside <defs>. */
export const PATTERN_DEFS = `
    <pattern id="p-diag" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#fff"/><line x1="0" y1="0" x2="0" y2="6" stroke="#000" stroke-width="1.4"/></pattern>
    <pattern id="p-back" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="6" height="6" fill="#fff"/><line x1="0" y1="0" x2="0" y2="6" stroke="#000" stroke-width="1.4"/></pattern>
    <pattern id="p-cross" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#fff"/><path d="M0 0V6M0 0H6" stroke="#000" stroke-width="1"/></pattern>
    <pattern id="p-dots" width="5" height="5" patternUnits="userSpaceOnUse"><rect width="5" height="5" fill="#fff"/><circle cx="2.5" cy="2.5" r="1.1" fill="#000"/></pattern>
    <pattern id="p-horiz" width="6" height="5" patternUnits="userSpaceOnUse"><rect width="6" height="5" fill="#fff"/><line x1="0" y1="2.5" x2="6" y2="2.5" stroke="#000" stroke-width="1.2"/></pattern>
    <pattern id="p-vert" width="5" height="6" patternUnits="userSpaceOnUse"><rect width="5" height="6" fill="#fff"/><line x1="2.5" y1="0" x2="2.5" y2="6" stroke="#000" stroke-width="1.2"/></pattern>`;

/** Fill for each level 2 epic, by WBS id. */
export const EPIC_FILL = {
  "1.1": "#e3e3e3", // light grey
  "1.2": "url(#p-diag)",
  "1.3": "#9a9a9a", // mid grey
  "1.4": "url(#p-back)",
  "1.5": "#5c5c5c", // dark grey
  "1.6": "url(#p-cross)",
  "1.7": "url(#p-dots)",
  "1.8": "url(#p-horiz)",
  "1.9": "#ffffff", // white with an outline
  "1.10": "url(#p-vert)",
};
