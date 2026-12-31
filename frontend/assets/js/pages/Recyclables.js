import { start, h, add, api, $, heading, button, load, empty, dialog, field, materialPicker, onSubmit, toast, stamp, kg, mat, material, mark, plural, busy } from "/assets/js/app.js";

const CONDITION = [["clean", "Clean"], ["slightly_dirty", "A little dirty"], ["dirty", "Dirty"]];
const chosen = new Set();

start(async (view) => {
  const list = h("div", { class: "stack" });
  const refresh = () => load(list, () => api("/items"), draw);
  add(view, heading("My items", "Log what you have, tick what you want collected, then choose a company.", button("Log an item", () => edit(null, refresh), "btn-main")), list);
  refresh();
  if (new URLSearchParams(location.search).has("add")) { history.replaceState(null, "", location.pathname); edit(null, refresh); }

  function draw(items) {
    const waiting = items.filter((i) => i.status === "pending"), busyItems = items.filter((i) => ["requested", "accepted", "scheduled"].includes(i.status));
    for (const id of chosen) if (!waiting.some((i) => i.id === id)) chosen.delete(id);
    if (!waiting.length && !busyItems.length) return empty("plastic", "Nothing here yet", "Start with whatever is by the bin: bottles, a pile of boxes, some cans. A rough weight is fine, the company weighs it at pickup.", button("Log an item", () => edit(null, refresh), "btn-main"));
    const summary = h("span", { "aria-live": "polite" }), dock = h("div", { class: "dock" }, summary, h("button", { class: "btn btn-main", type: "button", onclick() { sessionStorage.setItem("ecocollect-pick", JSON.stringify([...chosen])); location.href = "/company_select.html"; } }, "Choose a company"));
    const update = () => { const w = waiting.filter((i) => chosen.has(i.id)); dock.hidden = !w.length; summary.textContent = `${plural(w.length, "item")}, ${kg(w.reduce((a, i) => a + i.weight, 0))}`; if (all) all.checked = w.length === waiting.length; };
    const all = waiting.length > 1 && h("input", { type: "checkbox", onchange() { waiting.forEach((i) => all.checked ? chosen.add(i.id) : chosen.delete(i.id)); view.querySelectorAll("[data-pick]").forEach((c) => { c.checked = all.checked; }); update(); } });
    const out = [
      waiting.length ? h("section", { class: "stack" }, h("div", { class: "row between" }, h("h2", {}, "Ready to be collected"), all && h("label", { class: "check" }, all, h("span", {}, "Choose all"))), h("ul", { class: "list" }, waiting.map((i) => row(i, true))))
        : h("p", { class: "note" }, "Everything you logged is already part of a pickup."),
      busyItems.length ? h("section", { class: "stack" }, h("h2", {}, "In a pickup"), h("ul", { class: "list" }, busyItems.map((i) => row(i, false)))) : null, dock];
    update(); return out;

    function row(i, free) {
      return h("li", { class: "item" },
        free ? h("label", { class: "check" }, h("input", { type: "checkbox", "data-pick": "", checked: chosen.has(i.id), "aria-label": `Choose ${i.name}`, onchange(e) { e.target.checked ? chosen.add(i.id) : chosen.delete(i.id); update(); } })) : h("span"),
        i.photo ? h("img", { class: "thumb", src: i.photo, alt: "", loading: "lazy" }) : h("div", { class: "thumb" }, material(i.type)),
        h("div", {}, h("h3", {}, i.name), h("p", { class: "small muted break" }, [mat(i.type).textContent, kg(i.weight), i.quantity && plural(i.quantity, "piece"), i.desc].filter(Boolean).join(", "))),
        free ? h("div", { class: "acts" }, h("button", { class: "icon-btn", type: "button", "aria-label": `Edit ${i.name}`, onclick: () => edit(i, refresh) }, mark("edit")), h("button", { class: "icon-btn", type: "button", "aria-label": `Delete ${i.name}`, onclick: () => remove(i, refresh) }, mark("trash"))) : h("a", { class: "acts", href: `/pickups.html#pickup-${i.pickup_id}`, "aria-label": `${i.name}: open the pickup` }, stamp(i.status)));
    }
  }
});

function remove(item, refresh) {
  const d = dialog("Delete this item?", h("p", {}, `"${item.name}" will be removed from your list. This can't be undone.`), { footer: [button("Keep it", () => d.close()), button("Delete", (e) => busy(e.currentTarget, async () => { await api(`/items/${item.id}`, { method: "DELETE" }); d.close(); toast("Item deleted."); refresh(); }), "btn-bad")] });
}

/** Makes a large phone photo smaller before sending it. */
async function shrink(file) {
  if (file.size < 1.5e6) return file;
  try { const b = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(b.width, b.height)), c = h("canvas", { width: Math.round(b.width * k), height: Math.round(b.height * k) }); c.getContext("2d").drawImage(b, 0, 0, c.width, c.height); return await new Promise((r) => c.toBlob((x) => r(x || file), "image/jpeg", .85)); } catch { return file; }
}

function edit(item, refresh) {
  let photo = null, removed = false;
  const input = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp", id: "photo", class: "sr" });
  const preview = h("div", { class: "thumb" }), drop = button("Remove photo", () => { photo = null; removed = true; input.value = ""; show(null); }, "btn-quiet");
  const show = (src) => { preview.replaceChildren(src ? h("img", { class: "thumb", src, alt: "Chosen photo" }) : material("paper")); drop.hidden = !src; };
  input.addEventListener("change", () => { if (input.files[0]) { photo = input.files[0]; show(URL.createObjectURL(photo)); } });
  show(item?.photo);
  const form = h("form", { class: "stack", method: "post" },
    materialPicker("type", item?.type),
    field("What is it?", "name", { value: item?.name, maxlength: 120, placeholder: "Water bottles" }),
    h("div", { class: "grid2" }, field("Weight in kg", "weight", { type: "number", value: item?.weight, min: "0.01", max: "1000", step: "0.01", inputmode: "decimal", hint: "A rough guess is fine." }),
      field("How many pieces", "quantity", { type: "number", value: item?.quantity, min: "1", max: "10000", step: "1", inputmode: "numeric", optional: true })),
    field("Condition", "condition", { options: CONDITION, value: item?.condition || "clean" }),
    h("div", { class: "field" }, h("label", { for: "photo" }, "Photo ", h("span", { class: "muted small" }, "(optional)")), h("div", { class: "row" }, preview, input, button("Choose a photo", () => input.click()), drop), h("span", { class: "hint" }, "Only you and the company you choose can see it.")),
    field("Notes", "desc", { type: "textarea", value: item?.desc, maxlength: 500, optional: true }),
    h("div", { class: "actions" }, h("button", { class: "btn btn-main", type: "submit" }, item ? "Save changes" : "Add to my list")));
  const d = dialog(item ? "Edit item" : "Log an item", form);
  onSubmit(form, async (f) => {
    const body = { type: f.get("type"), name: f.get("name"), weight: Number(f.get("weight")), quantity: f.get("quantity") ? Number(f.get("quantity")) : null, condition: f.get("condition"), desc: f.get("desc") };
    const saved = await api(item ? `/items/${item.id}` : "/items", { method: item ? "PUT" : "POST", body });
    if (!item) { item = saved; chosen.add(saved.id); }  // so a second try after a photo problem edits, not duplicates
    if (photo) { const p = new FormData(); p.append("photo", await shrink(photo), "photo.jpg"); await api(`/items/${item.id}/photo`, { method: "PUT", form: p }); }
    else if (removed && item.photo) await api(`/items/${item.id}/photo`, { method: "DELETE" });
    d.close(); toast("Saved to your list."); refresh();
  });
  d.addEventListener("close", refresh, { once: true });
  $("[name=type]", form).focus();
}
