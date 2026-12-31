// Reports for users and companies: the same numbers on the page and in the CSV file.
import { h, api, load, field, empty, button, busy, ApiError, plural, kg, toast } from "/assets/js/app.js";
import { months, monthTable, bars } from "/assets/js/chart.js";

export function report(emptyText, action) {
  const start = field("From", "start", { type: "date", optional: true }), end = field("To", "end", { type: "date", optional: true }), out = h("div", { class: "stack-lg" });
  for (const f of [start, end]) f.querySelector(".muted").remove();
  const query = () => { const p = new URLSearchParams(); for (const f of [start, end]) { const i = f.querySelector("input"); if (i.value) p.set(i.name, i.value); } return p.size ? `?${p}` : ""; };
  const download = async () => {
    const r = await fetch("/api/reports.csv" + query(), { credentials: "same-origin" }).catch(() => null);
    if (!r?.ok) throw new ApiError(r?.status || 0, "The file couldn't be made. Please try again.");
    const a = h("a", { href: URL.createObjectURL(await r.blob()), download: `ecocollect-report${query().replace(/[?&]\w+=/g, "_")}.csv` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast("Report downloaded.");
  };
  const csv = button("Download CSV", (e) => busy(e.currentTarget, download), "btn-main");
  const refresh = () => load(out, () => api("/reports" + query()), (r) => {
    csv.hidden = !r.pickups;
    if (!r.pickups) return query() ? empty("paper", "Nothing in these dates", "Choose a wider range.") : empty("paper", "No collections yet", emptyText, action);
    const total = {}; for (const m of r.months) for (const [k, v] of Object.entries(m.by_material)) total[k] = (total[k] || 0) + v;
    return [h("section", { class: "sheet stack" }, h("h2", {}, `${kg(r.months.reduce((a, m) => a + m.total, 0))} in ${plural(r.pickups, "pickup")}`), months(r.months)),
      h("div", { class: "cols" }, h("section", { class: "sheet stack" }, h("h2", {}, "By material"), bars(Object.entries(total).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([material, value]) => ({ material, value })))), h("section", { class: "sheet stack" }, h("h2", {}, "By month"), monthTable(r.months)))];
  }, 3);
  refresh();
  return [h("div", { class: "filters", onchange: refresh }, start, end, csv), out];
}
