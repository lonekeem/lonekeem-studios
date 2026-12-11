// v1.9.209 QA: Android browsers in portrait draw the game rotated (html.atq-css-land, style.css v1.9.111). The page is landscape, but
// media queries and vw/vh still measure the portrait screen, so new panels came out squeezed (single column, wrong max sizes, footer
// buttons pushed off). landCss(css) leaves normal (real landscape) behaviour exactly as it was: plain rules are untouched, and @media
// blocks only get a zero-specificity :where(html:not(.atq-css-land)) guard. It then adds a rotated copy for css-land: min/max width<->height,
// orientation and aspect-ratio flipped in media conditions, vw<->vh swapped in values, selectors under html.atq-css-land.
// (In css-land the portrait width IS the landscape height, so the swapped media conditions are exact.)
const LAND = 'html.atq-css-land', NOTLAND = ':where(html:not(.atq-css-land))';
const splitSel = s => { const out = []; let d = 0, cur = ''; for (const ch of s) { if (ch === '(' || ch === '[') d++; else if (ch === ')' || ch === ']') d--; if (ch === ',' && !d) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map(x => x.trim()).filter(Boolean); };
const pre = (sel, p) => splitSel(sel).map(x => p + ' ' + x).join(',');
export const swapUnits = d => d.replace(/(\d*\.?\d+)v([wh])\b/g, (m, n, a) => n + 'v' + (a === 'w' ? 'h' : 'w'));
export const swapCond = c => c.replace(/(min|max)-(width|height)/g, (m, a, b) => a + '-' + (b === 'width' ? 'height' : 'width'))
  .replace(/orientation\s*:\s*(portrait|landscape)/g, (m, o) => 'orientation:' + (o === 'portrait' ? 'landscape' : 'portrait'))
  .replace(/(min|max)-aspect-ratio\s*:\s*(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/g, (m, a, x, y) => (a === 'min' ? 'max' : 'min') + '-aspect-ratio:' + y + '/' + x);
// top-level items: { at, head, body } for at-rules with a block, { sel, decl } for plain rules
function parse(css) {
  const s = css.replace(/\/\*[\s\S]*?\*\//g, ''); const items = []; let i = 0;
  while (i < s.length) {
    const open = s.indexOf('{', i); if (open < 0) break;
    const head = s.slice(i, open).trim(); let d = 1, j = open + 1; while (j < s.length && d) { if (s[j] === '{') d++; else if (s[j] === '}') d--; j++; }
    const body = s.slice(open + 1, j - 1);
    if (head.startsWith('@')) items.push({ at: true, head, body }); else if (head) items.push({ sel: head, decl: body });
    i = j;
  }
  return items;
}
export function landCss(css) {
  try {
    const items = parse(css); const base = [], land = [];
    for (const it of items) {
      if (!it.at) { base.push(`${it.sel}{${it.decl}}`); if (/\dv[wh]\b/.test(it.decl)) land.push(`${pre(it.sel, LAND)}{${swapUnits(it.decl)}}`); continue; }
      const m = /^@media\s+(.+)$/i.exec(it.head);
      if (!m) { base.push(`${it.head}{${it.body}}`); continue; } // @keyframes etc. unchanged
      const inner = parse(it.body).filter(r => !r.at);
      base.push(`@media ${m[1]}{${inner.map(r => `${pre(r.sel, NOTLAND)}{${r.decl}}`).join('')}}`);
      land.push(`@media ${swapCond(m[1])}{${inner.map(r => `${pre(r.sel, LAND)}{${swapUnits(r.decl)}}`).join('')}}`);
    }
    return base.join('\n') + '\n/* css-land (rotated portrait) copy */\n' + land.join('\n');
  } catch (e) { return css; }
}
