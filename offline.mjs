// © 2026 aiaiaiai · aiaiaiai.org
// SPDX-License-Identifier: MPL-2.0
import fs from "node:fs";
const read = (f) => fs.readFileSync("dist/" + f, "utf8");
const uri = (f, t) =>
  "data:" + t + ";base64," + fs.readFileSync("dist/" + f).toString("base64");
const pages = Object.fromEntries(
  Object.entries(JSON.parse(read("routes.json"))).map(([path, file]) => [
    path,
    read(file).split("<main>")[1].split("</main>")[0],
  ]),
);
pages["/account"] =
  '<article><h2>Мій акаунт</h2><p>В автономному перегляді вхід недоступний. Після публікації поеми тут можна буде придбати доступ до повного тексту.</p><a class="cta" href="/eksandr/poems/1703#about">Читати пролог</a></article>';
const css = read("style.css").replace(
  /url\(\/(.+?)\)/g,
  (_, f) => "url(" + uri(f, "font/woff2") + ")",
);
const html = read("publishers/kyiv-syntax.html").replace(
  /<link rel="canonical".*?<\/head>/,
  "<style>" + css + "</style></head>",
);
const js = `
const pages=${JSON.stringify(pages).replaceAll("<", "\\u003c")}
const imageURL='${uri("train.webp", "image/webp")}'
function render(){
 const [key,anchor]=location.hash.slice(1).split('#')
 $('main').innerHTML=pages[key]||pages['/publishers/kyiv-syntax']
 document.querySelectorAll('img').forEach(el=>el.src=imageURL)
 document.querySelectorAll('main a[href="#about"]').forEach(el=>el.setAttribute("href",key+"#about"))
 document.querySelectorAll('a[href^="/"]').forEach(el=>el.setAttribute('href','#'+el.getAttribute('href')))
 $('dialog').close()
 $('nav').classList.remove('visible')
 refresh()
 if(anchor)document.getElementById(anchor)?.scrollIntoView()
 else scrollTo(0,0)
}
window.onhashchange=render
render()`;
fs.writeFileSync(
  "dist/kyiv-syntax.html",
  html
    .replaceAll('src="/train.webp"', "")
    .replace(
      "</body>",
      () => "<script>" + read("client.js") + js + "</script></body>",
    ),
);
