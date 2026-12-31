// Our own drawings of the materials and a few interface marks. Flat faces and fold lines, no icon library.
const S = "rgb(0 0 0/.22)", L = "rgb(255 255 255/.38)";
const MATERIAL = {
  plastic: `<path fill="C" d="M27 12h10l7 12v10l-3 4 3 4v17H20V42l3-4-3-4V24z"/><path fill="${S}" d="M32 12h5l7 12v10l-3 4 3 4v17H32z"/><path fill="${L}" d="M20 24h24v10H20z"/><path fill="C" d="M25 4h14v6H25z"/><path fill="${S}" d="M32 4h7v6h-7z"/>`,
  paper: `<path fill="C" d="M8 22l24-10 24 10v26L32 60 8 48z"/><path fill="${L}" d="M8 22l24-10 24 10-24 11z"/><path fill="${S}" d="M32 33l24-11v26L32 60z"/><path fill="${S}" d="M18 18l24 10.500v7l-5 2.300v-7L13 20z"/>`,
  glass: `<path fill="C" d="M27 5h10v15l9 10v29H18V30l9-10z"/><path fill="${S}" d="M37 5v15l9 10v29h-9V30l-5-10V5z"/><path fill="${L}" d="M22 32l5-5v28h-5z"/><path fill="${S}" d="M25 4h14v5H25z"/>`,
  electronics: `<path fill="C" d="M16 18h32v16L38 46H26L16 34z"/><path fill="${S}" d="M32 18h16v16L38 46h-6z"/><path fill="C" d="M22 5h6v13h-6zM36 5h6v13h-6zM29 46h6v6l10 4v5H39l-10-5z"/><path fill="${L}" d="M22 5h3v13h-3zM36 5h3v13h-3z"/>`,
  metal: `<path fill="C" d="M19 7h26l5 6v39l-5 6H19l-5-6V13z"/><path fill="${S}" d="M36 13h14v39l-5 6h-9z"/><path fill="${L}" d="M19 7h26l5 6H14zM19 18h5v30h-5z"/><path fill="${S}" d="M27 8.500h10v3H27z"/>`,
  organic: `<path fill="C" d="M16 14l10-3h12l10 3-2 9-9 8 1 9 9 7-2 9-13 4-13-4-2-9 9-7 1-9-9-8z"/><path fill="${S}" d="M32 11h6l10 3-2 9-9 8 1 9 9 7-2 9-13 4z"/><path fill="${S}" d="M31 11l3-8 4 1-4 7zM28 31l4-3v8z"/>`,
};
export const MATERIALS = { plastic: "Plastic", paper: "Paper", glass: "Glass", electronics: "Electronics", metal: "Metal", organic: "Organic" };
const MARK = {
  home: `<path d="M4 11l8-7 8 7v9H4zM12 20v-6"/>`, items: `<path d="M9 3h6v4l3 4v10H6V11l3-4zM6 15h12"/>`,
  truck: `<path d="M2 6h12v11H2zM14 10h5l3 4v3h-8M6 17v3M18 17v3"/>`, inbox: `<path d="M4 4h16v16H4zM4 14h5l1 3h4l1-3h5"/>`,
  calendar: `<path d="M4 6h16v14H4zM4 11h16M8 3v5M16 3v5"/>`, more: `<path d="M4 6h16M4 12h16M4 18h10"/>`,
  bell: `<path d="M6 17V9l3-4h6l3 4v8zM3 17h18M10 20h4"/>`, close: `<path d="M5 5l14 14M19 5L5 19"/>`,
  theme: `<path d="M4 4h16v16H4z"/><path fill="currentColor" d="M20 4v16H4z"/>`, edit: `<path d="M4 20v-5L15 4l5 5L9 20zM12 7l5 5"/>`,
  trash: `<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>`,
};
function build(markup, box) {
  const t = document.createElement("template");
  t.innerHTML = `<svg viewBox="0 0 ${box} ${box}" aria-hidden="true" focusable="false">${markup}</svg>`;
  return t.content.firstChild;
}
export const material = (name) => build((MATERIAL[name] || MATERIAL.paper).replaceAll('"C"', `"var(--${name in MATERIAL ? name : "paper"})"`), 64);
export const mark = (name) => { const s = build(MARK[name], 24); for (const [k, v] of [["fill", "none"], ["stroke", "currentColor"], ["stroke-width", "2"], ["stroke-linejoin", "miter"]]) s.setAttribute(k, v); return s; };
