// © 2026 aiaiaiai · aiaiaiai.org
// SPDX-License-Identifier: MPL-2.0
const $ = (s) => document.querySelector(s);
let saved = [];
try {
  saved = JSON.parse(localStorage.poetry || "[]");
} catch {}
function refresh() {
  document.querySelectorAll("[data-save]").forEach((b) => {
    const on = saved.includes(b.dataset.save);
    b.setAttribute("aria-pressed", on);
    b.title = on ? "Прибрати зі збережених" : "Зберегти твір";
    b.setAttribute("aria-label", b.title);
  });
  const query = $("input").value.trim().toLowerCase();
  let n = 0;
  document.querySelectorAll("dialog [data-work]").forEach((a) => {
    a.hidden = $("input").hidden
      ? !saved.includes(a.dataset.work)
      : !a.dataset.search.includes(query);
    if (!a.hidden) n++;
  });
  $("#empty").hidden = !!n;
  $("#empty").textContent = $("input").hidden
    ? "Збережених творів поки немає."
    : "За цим запитом творів не знайдено.";
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const { save, open } = b.dataset;
  if (save) {
    saved = saved.includes(save)
      ? saved.filter((x) => x !== save)
      : [...saved, save];
    try {
      localStorage.poetry = JSON.stringify(saved);
    } catch {}
    refresh();
  }
  if (open) {
    $("input").hidden = open === "saved";
    $("input").value = "";
    $("#caption").textContent = open === "saved" ? "Збережені твори" : "Пошук";
    refresh();
    $("dialog").showModal();
    if (!$("input").hidden) $("input").focus();
  }
  if (b.id === "close") $("dialog").close();
  if (b.id === "menu") $("nav").classList.toggle("visible");
});
$("input").oninput = refresh;
refresh();
