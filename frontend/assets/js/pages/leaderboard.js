import { start, h, add, api, heading, load, empty, link, field, kg, number, toast, checkbox } from "/assets/js/app.js";
start(async (view, me) => {
  const period = field("Period", "period", { options: [["all", "All time"], ["month", "This month"]] }), out = h("div", { class: "stack" });
  const refresh = () => load(out, () => api("/leaderboard?period=" + period.querySelector("select").value), (d) => [
    d.you && h("p", { class: "note" }, `You are number ${d.you.rank}, with ${number(d.you.points)} Ecopoints.`),
    d.top.length ? h("div", { class: "sheet table-wrap", tabindex: "0", role: "region", "aria-label": "Leaderboard table" }, h("table", {}, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Rank"), h("th", { scope: "col" }, "Name"), h("th", { scope: "col", class: "n" }, "Collected"), h("th", { scope: "col", class: "n" }, "Ecopoints"))), h("tbody", {}, d.top.map((r) => h("tr", { "data-you": r.you }, h("td", {}, r.rank), h("td", { class: "break" }, r.name, r.you && " (you)"), h("td", { class: "n" }, kg(r.weight)), h("td", { class: "n" }, number(r.points)))))))
      : empty("metal", "The board is open", "Nobody has points for this period yet. The first confirmed collection takes first place.", link("/Recyclables.html", "Request a pickup"))]);
  const box = checkbox("Show me on the leaderboard", "on", me.on_leaderboard, { async onchange(e) { const on = e.target.checked; try { await api("/me/preferences", { method: "PUT", body: { email_updates: me.email_updates, on_leaderboard: on } }); toast(on ? "You're on the leaderboard." : "You're hidden. Your points stay yours."); refresh(); } catch (x) { e.target.checked = !on; toast(x.message, true); } } });
  period.addEventListener("change", refresh);
  add(view, heading("Leaderboard", "Ranked by Ecopoints from confirmed collections. Others see your username."), h("div", { class: "filters", style: "align-items:center" }, period, box), out); refresh();
});
