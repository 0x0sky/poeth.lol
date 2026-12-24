// © 2026 aiaiaiai · aiaiaiai.org
// SPDX-License-Identifier: MPL-2.0
import fs from "node:fs";
import { format } from "./format.mjs";
import sharp from "sharp";
import { authors, genres, publishers, works } from "./catalog.mjs";
const site = "https://poetry.lol",
  routes = {},
  map = {};
const read = (f) => fs.readFileSync(f, "utf8");
function put(path, data) {
  const f = "dist/" + path;
  fs.mkdirSync(f.slice(0, f.lastIndexOf("/")), { recursive: true });
  fs.writeFileSync(f, data);
}
fs.rmSync("dist", { recursive: true, force: true });
put("client.js", read("client.js"));
let css = "";
for (const [name, path, weight] of [
  ["Geist", "@fontsource-variable/geist", "wght"],
  ["PT Serif", "@fontsource/pt-serif", "400"],
]) {
  const dir = "node_modules/" + path;
  put(name.replace(" ", "") + "-LICENSE.txt", read(dir + "/LICENSE"));
  for (const lang of ["latin", "cyrillic"]) {
    const file =
      path.split("/")[1] + "-" + lang + "-" + weight + "-normal.woff2";
    put(file, fs.readFileSync(dir + "/files/" + file));
    css +=
      '@font-face{font-family:"' +
      name +
      '";src:url(/' +
      file +
      ");font-display:swap;font-weight:" +
      (weight === "400" ? 400 : "100 900") +
      ";unicode-range:" +
      (lang === "latin" ? "U+0000-03FF,U+2000-22FF" : "U+0400-052F") +
      "}";
  }
}
css += read("style.css");
put("style.css", css);
await sharp("train.png").webp({ quality: 88 }).toFile("dist/train.webp");
await sharp("train.png").resize(1200, 630).jpeg().toFile("dist/share.jpg");
const esc = (s) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
const svg = (d) =>
  '<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" aria-hidden="true">' +
  d +
  "</svg>";
const mark = svg('<path d="M5.5 3h13v18L12 16.5 5.5 21Z"/>'),
  arrow = svg('<path d="M3 12h17m-7-7 7 7-7 7"/>');
const logo = '<a class="logo" href="/">poetry<i>.</i>lol</a>';
const url = (w) => "/" + w.author + "/" + w.genre + "/" + w.slug;
const pub = (id) => "/publishers/" + id;
const save = (w) =>
  '<button data-save="' +
  url(w) +
  '" aria-label="Зберегти твір">' +
  mark +
  "</button>";
const cover = (w) =>
  '<img src="/' + w.image + '" alt="' + w.alt + '" width="1536" height="1024">';
const heading = (label) => '<div class="label"><b>✳</b>' + label + "</div>";
function row(w) {
  return `<a class="row" href="${url(w)}" data-work="${url(w)}" data-search="${[w.title, w.author, w.kind, genres[w.genre], publishers[w.publisher].name].join(" ").toLowerCase()}">${cover(w)}<span>${w.title}<small>${w.author}</small></span><em>${w.kind}</em>${arrow}</a>`;
}
const list = (items) =>
  items.map(row).join("") || "<p>У цьому розділі ще немає творів.</p>";
const header = `<header>${logo}<nav><a href="/library">Бібліотека</a><a href="/authors">Автори</a><a href="/publishers">Видавництва</a></nav><aside><a class="account" href="/account" aria-label="Мій акаунт">${svg('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0116 0"/>')}</a><button data-open="search" aria-label="Пошук">${svg('<circle cx="10.5" cy="10.5" r="7.6"/><path d="m16 16 6 6"/>')}</button><button data-open="saved" aria-label="Збережені твори">${mark}</button><button id="menu" aria-label="Меню">${svg('<path d="M2 8h20M2 16h20"/>')}</button></aside></header>`;
const dialog = `<dialog aria-labelledby="caption"><div class="bar"><h2 id="caption">Пошук</h2><button id="close" aria-label="Закрити">×</button></div><input type="search" aria-label="Пошук" placeholder="Назва твору, автор, жанр або видавництво">${list(works)}<p id="empty"></p></dialog>`;
function page(path, title, desc, body, schema = {}) {
  if (routes[path]) throw Error(path);
  routes[path] = body;
  const file =
    path === "/"
      ? "index.html"
      : path.slice(1).replace("?page=", "-page-") + ".html";
  map[path] = file;
  const full = title + " — poetry.lol";
  put(
    file,
    `<!doctype html><html lang="uk"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(full)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${site + path}"><meta property="og:locale" content="uk_UA"><meta property="og:title" content="${esc(full)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${site + path}"><meta property="og:type" content="website"><meta property="og:image" content="${site}/share.jpg"><meta name="twitter:card" content="summary_large_image"><script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "CollectionPage", name: title, url: site + path, inLanguage: "uk", description: desc, ...schema }).replaceAll("<", "\\u003c")}</script><link rel="stylesheet" href="/style.css"><script defer src="/client.js"></script></head><body>${header}<main>${body}</main><footer>${logo}${Object.entries(
      publishers,
    )
      .map(
        ([id, publisher]) =>
          `<a href="${pub(id)}">${esc(publisher.name)} ↗</a>`,
      )
      .join("")}</footer>${dialog}</body></html>`,
  );
}
const f = works[0];
function hero(w, home) {
  return `<section class="hero"><div>${heading(home ? "Випуск № 01 &nbsp; / &nbsp; " + w.kind : w.kind + " &nbsp; / &nbsp; " + (w.published ? "Видано" : "До публікації"))}<h1>${w.title}</h1><a class="author" href="/${w.author}">${w.author}</a><p>${w.intro}</p><aside><a class="cta" href="${home ? url(w) + "#about" : "#about"}">${home ? "Читати пролог" : "До прологу"}${arrow}</a>${save(w)}</aside></div>${cover(w)}</section>`;
}
page(
  "/",
  "Українська поезія та проза",
  "Літературна бібліотека poetry.lol. Поеми, проза й збірки віршів. Перший випуск — «1703» автора eksandr.",
  hero(f, true) +
    '<div class="bar"><h2>Бібліотека</h2><a href="/library">Усі твори ' +
    arrow +
    "</a></div>" +
    list(works),
  { "@type": "WebSite", name: "poetry.lol" },
);
const dir = (label, name, content) =>
  '<section class="dir">' +
  heading(label) +
  "<h1>" +
  name +
  "</h1>" +
  content +
  "</section>";
const link = (path, name) =>
  '<a class="row" href="' + path + '">' + name + arrow + "</a>";
for (const g of ["", ...Object.keys(genres)]) {
  const name = genres[g] || "Бібліотека";
  page(
    "/library" + (g ? "/" + g : ""),
    name,
    name + " на poetry.lol. Оберіть твір для читання.",
    dir(
      "Твори",
      name,
      '<div class="tabs">' +
        Object.entries({ "": "Усі", ...genres })
          .map(
            ([id, label]) =>
              '<a class="' +
              (id === g ? "active" : "") +
              '" href="/library' +
              (id ? "/" + id : "") +
              '">' +
              label +
              "</a>",
          )
          .join("") +
        "</div>" +
        list(works.filter((w) => !g || g === w.genre)),
    ),
  );
}
page(
  "/authors",
  "Автори",
  "Автори та їхні твори на poetry.lol.",
  dir(
    "Бібліотека",
    "Автори",
    Object.entries(authors)
      .map(([id, n]) => link("/" + id, n))
      .join(""),
  ),
);
for (const [id, n] of Object.entries(authors)) {
  const items = works.filter((w) => w.author === id);
  page(
    "/" + id,
    n,
    "Твори автора " + n + " на poetry.lol.",
    dir(
      "Автор",
      n,
      [...new Set(items.map((w) => w.genre))]
        .map(
          (g) =>
            '<h2><a href="/' +
            id +
            "/" +
            g +
            '">' +
            genres[g] +
            " ↗</a></h2>" +
            list(items.filter((w) => w.genre === g)),
        )
        .join(""),
    ),
    { "@type": "ProfilePage", mainEntity: { "@type": "Person", name: n } },
  );
  for (const g of new Set(items.map((w) => w.genre)))
    page(
      "/" + id + "/" + g,
      genres[g] + " · " + n,
      genres[g] + " автора " + n,
      dir(n, genres[g], list(items.filter((w) => w.genre === g))),
    );
}
page(
  "/publishers",
  "Видавництва",
  "Літературні видавництва на poetry.lol.",
  dir(
    "Бібліотека",
    "Видавництва",
    Object.entries(publishers)
      .map(([id, p]) => link(pub(id), p.name))
      .join(""),
  ),
);
for (const [id, p] of Object.entries(publishers)) {
  const items = works.filter((w) => w.publisher === id);
  const people = [...new Set(items.map((w) => w.author))];
  const press = `<section class="press">${heading("Видавництво · Київ")}<h1>${p.name}</h1><div class="tabs">${Object.entries(
    p.links,
  )
    .map(([name, url]) => '<a href="' + url + '">' + name + " ↗</a>")
    .join("")}</div></section>
 <section class="repertoire"><div><h2>Автори</h2>${people.map((a) => link("/" + a, authors[a])).join("")}</div><div><h2>Твори</h2>${items.map((w) => row(w) + "<small>" + (w.published ? "Видано" : "До публікації · Відкритий пролог") + "</small>").join("")}</div></section>`;
  page(pub(id), p.name, "Автори та видання «" + p.name + "».", press, {
    "@type": "Organization",
    sameAs: Object.values(p.links),
  });
}
for (const w of works) {
  const reader = `<article id="about"><h2>${w.title} · <a href="/${w.author}">${w.author}</a></h2><div class="verse">${format(w.prologue)}</div><section class="access">${heading("Кінець прологу")}<h2>Повна поема</h2><p>${w.published ? "Увійдіть, щоб перевірити доступ." : "«" + w.title + "» готується до публікації. Після виходу поеми ви зможете придбати доступ у своєму акаунті."}</p><a class="cta" href="/account">Мій акаунт ${arrow}</a></section></article>`;
  page(
    url(w),
    w.title + " · " + w.author,
    w.intro,
    hero(w, false) +
      reader +
      link(pub(w.publisher), publishers[w.publisher].name),
    {
      "@type": "CreativeWork",
      name: w.title,
      genre: w.kind,
      isAccessibleForFree: false,
      author: { "@type": "Person", name: w.author, url: site + "/" + w.author },
      publisher: {
        "@type": "Organization",
        name: publishers[w.publisher].name,
      },
    },
  );
}
put(
  "shell.html",
  read("dist/index.html")
    .replace(
      /<title>.*?<\/head>/s,
      '<title>Читацький кабінет · poetry.lol</title><meta name="robots" content="noindex"><link rel="stylesheet" href="/style.css"><script defer src="/client.js"></script></head>',
    )
    .replace(/<main>.*?<\/main>/s, "<main><!--content--></main>"),
);
put("routes.json", JSON.stringify(map));
put(
  "robots.txt",
  "User-agent: *\nAllow: /\nSitemap: " + site + "/sitemap.xml\n",
);
put(
  "sitemap.xml",
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    Object.keys(routes)
      .map((p) => "<url><loc>" + site + p + "</loc></url>")
      .join("") +
    "</urlset>",
);
