// © 2026 aiaiaiai · aiaiaiai.org
// SPDX-License-Identifier: MPL-2.0
import http from "node:http";
import fs from "node:fs";
import { format } from "./format.mjs";
import { random, digest } from "./identity.mjs";
import { publishers } from "./catalog.mjs";
const read = (f) => fs.readFileSync("dist/" + f, "utf8");
const routes = JSON.parse(read("routes.json")),
  shell = read("shell.html");
const work = "/eksandr/poems/1703";
const origin = "https://poetry.lol";
const publisherHosts = new Map(),
  publisherPaths = new Map(),
  publisherAliases = new Map();
const knownHosts = new Set(["www.poetry.lol"]);
for (const [id, publisher] of Object.entries(publishers)) {
  if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(id))
    throw Error("Invalid publisher slug: " + id);
  const path = "/publishers/" + id;
  if (!Object.hasOwn(routes, path))
    throw Error("Missing publisher route: " + path);
  const entry = { path, origin: "https://" + publisher.host };
  for (const [host, alias] of [
    [publisher.host, false],
    ...(publisher.aliases ?? []).map((host) => [host, true]),
  ]) {
    // Canonical hosts are DNS labels; only legacy aliases may contain underscores.
    const pattern = alias
      ? /^[a-z0-9][a-z0-9_-]{0,62}\.poetry\.lol$/
      : /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.poetry\.lol$/;
    if (!pattern.test(host) || knownHosts.has(host))
      throw Error("Invalid or duplicate publisher host: " + host);
    knownHosts.add(host);
    (alias ? publisherAliases : publisherHosts).set(host, entry);
  }
  publisherPaths.set(path, entry);
}
const sitemap = (urls) =>
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
  urls.map((url) => "<url><loc>" + url + "</loc></url>").join("") +
  "</urlset>";
const types = {
  xml: "application/xml",
  txt: "text/plain",
  css: "text/css",
  js: "text/javascript",
  webp: "image/webp",
  jpg: "image/jpeg",
  woff2: "font/woff2",
};
const action = (path, label) =>
  `<form method="post" action="${path}"><button class="cta">${label}</button></form>`;
const link = (path, label) => `<a class="cta" href="${path}">${label}</a>`;
export function application({
  db,
  identity,
  published = false,
  pages = [],
  price,
  payment = null,
  pressLive = process.env.PRESS_LIVE === "1",
}) {
  const flows = new Map();
  const released =
    published &&
    pages.length > 0 &&
    pages.every((p) => typeof p === "string" && p.trim());
  const sell = released && payment && Number.isSafeInteger(price) && price > 0;
  return http.createServer(async (req, res) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Referrer-Policy", "same-origin");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self' https:",
    );
    function show(body, status = 200) {
      res.statusCode = status;
      res.end(
        shell.replace(
          "<!--content-->",
          () => "<article>" + body + "</article>",
        ),
      );
    }
    function go(location, status = 303) {
      res.writeHead(status, { Location: location });
      res.end();
    }
    function cookie(key, value, age) {
      return (
        "__Host-" +
        key +
        "=" +
        value +
        "; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=" +
        age
      );
    }
    const missing = () => show("<h2>Сторінку не знайдено</h2>", 404);
    try {
      const u = new URL(origin + req.url);
      const path = u.pathname;
      const host = req.headers.host
        ?.split(":")[0]
        .toLowerCase()
        .replace(/\.$/, "");
      if (host === "www.poetry.lol") return go(origin + path + u.search, 308);
      const alias = publisherAliases.get(host);
      if (alias) return go(alias.origin + path + u.search, 308);
      const onPress = publisherHosts.get(host);
      // The wildcard ingress delegates publisher host resolution to the catalog.
      if (host?.endsWith(".poetry.lol") && !onPress) return missing();
      const method = req.method;
      if (method !== "GET" && method !== "HEAD" && method !== "POST")
        return missing();
      if (
        method === "POST" &&
        (req.headers.origin !== origin || host !== "poetry.lol")
      )
        return show("Запит відхилено", 403);
      if (method !== "POST" && ["/logout", "/checkout"].includes(path))
        return missing();
      if (method === "POST" && !["/logout", "/checkout"].includes(path))
        return missing();
      if (path === "/healthz" && (method === "GET" || method === "HEAD")) {
        // The server has loaded the public build and opened its persistent store.
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        return res.end("ok\n");
      }
      if (onPress && path === "/") {
        const absolute = read(routes[onPress.path]).replace(
          /(<a\b[^>]*?\shref=")\//g,
          "$1" + origin + "/",
        );
        // Before TLS activation the apex catalogue URL remains canonical.
        if (!pressLive) return res.end(absolute);
        return res.end(
          absolute.replaceAll(
            origin + onPress.path + '"',
            onPress.origin + '/"',
          ),
        );
      }
      if (onPress && Object.hasOwn(routes, path))
        return go(origin + path + u.search);
      if (onPress && path === "/account") return go(origin + "/account");
      if (onPress && path === "/robots.txt") {
        res.setHeader("Content-Type", "text/plain");
        return res.end(
          "User-agent: *\nAllow: /\n" +
            (pressLive ? "Sitemap: " + onPress.origin + "/sitemap.xml\n" : ""),
        );
      }
      if (path === "/sitemap.xml") {
        if (onPress && !pressLive) return missing();
        res.setHeader("Content-Type", "application/xml; charset=utf-8");
        return res.end(
          sitemap(
            onPress
              ? [onPress.origin + "/"]
              : Object.keys(routes)
                  .filter((path) => !pressLive || !publisherPaths.has(path))
                  .map((path) => origin + path),
          ),
        );
      }
      const cookies = Object.fromEntries(
        (req.headers.cookie || "").split(/;\s*/).map((s) => s.split("=")),
      );
      const token = cookies["__Host-reader"] || "";
      const owner = token && db.owner(token);
      if (path === "/logout") {
        db.logout(token);
        res.setHeader("Set-Cookie", cookie("reader", "", 0));
        return go("/");
      }
      if (path === "/auth/start" && identity && !onPress) {
        for (const [id, f] of flows)
          if (f.expires < Date.now()) flows.delete(id);
        if (flows.size >= 2000) return show("Спробуйте пізніше", 429);
        const key = random(),
          flow = {
            state: random(),
            nonce: random(),
            verifier: random(),
            expires: Date.now() + 600000,
          };
        const destination = await identity.start(flow);
        flows.set(digest(key), flow);
        res.setHeader("Set-Cookie", cookie("flow", key, 600));
        return go(destination);
      }
      if (path === "/auth/callback" && identity && !onPress) {
        const id = digest(cookies["__Host-flow"] || ""),
          flow = flows.get(id);
        if (
          !flow ||
          flow.expires < Date.now() ||
          flow.state !== u.searchParams.get("state") ||
          !u.searchParams.get("code")
        )
          return show("Повторіть вхід", 400);
        flows.delete(id);
        const sub = await identity.finish(flow, u.searchParams.get("code"));
        if (!sub) throw Error();
        if (token) db.logout(token);
        res.setHeader("Set-Cookie", [
          cookie("flow", "", 0),
          cookie("reader", db.session(sub), 604800),
        ]);
        return go("/account");
      }
      const page = u.searchParams.get("page");
      const privatePage = path === work && page !== null && page !== "1";
      if (path === "/account" || path === "/checkout" || privatePage) {
        if (!owner) {
          if (path !== "/account") return go("/account");
          return show(
            "<h2>Мій акаунт</h2><p>Увійдіть або створіть акаунт, щоб читати придбані твори на своїх пристроях.</p>" +
              (identity
                ? link("/auth/start", "Увійти або створити акаунт")
                : "<p>Реєстрація ще не відкрита.</p>") +
              link(work + "#about", "Читати пролог"),
          );
        }
        let order = db.order(owner, work);
        if (order && payment && order.state !== "refunded") {
          db.settle(order, await payment.status(order.id));
          order = db.order(owner, work);
        }
        const paid = released && order?.state === "paid";
        if (privatePage) {
          const n = Number(page);
          if (
            !released ||
            !Number.isSafeInteger(n) ||
            String(n) !== page ||
            n < 2 ||
            n > pages.length + 1
          )
            return missing();
          if (!paid)
            return show(
              "Для читання потрібен доступ. " + link("/account", "Мій акаунт"),
              403,
            );
          return show(
            '<h2>1703 · eksandr</h2><div class="verse">' +
              format(pages[n - 2]) +
              '</div><div class="bar">' +
              link(
                work + (n === 2 ? "#about" : "?page=" + (n - 1)),
                "← Назад",
              ) +
              n +
              " / " +
              (pages.length + 1) +
              (n <= pages.length
                ? link(work + "?page=" + (n + 1), "Далі →")
                : "") +
              "</div>",
          );
        }
        if (path === "/checkout") {
          if (paid) return go(work + "?page=2");
          if (
            !sell ||
            order?.state === "refunded" ||
            (order && order.amount !== price)
          )
            return show("Продаж недоступний", 409);
          const pending = db.reserve(owner, work, price);
          const target = new URL(
            await payment.checkout({
              id: pending.id,
              amount: price,
              currency: "UAH",
              returnUrl: origin + "/account",
            }),
          );
          if (target.protocol !== "https:" || target.origin !== payment.origin)
            throw Error();
          return go(target.href);
        }
        const access = paid
          ? link(work + "?page=2", "Читати далі")
          : sell &&
              order?.state !== "refunded" &&
              (!order || order.amount === price)
            ? action(
                "/checkout",
                (order ? "Продовжити оплату" : "Придбати доступ") +
                  " · " +
                  (price / 100).toFixed(2) +
                  " ₴",
              )
            : "<p>" +
              (released
                ? "Продаж наразі закритий."
                : "Повна поема готується до публікації.") +
              "</p>";
        return show(
          '<h2>Мій акаунт</h2><section class="access"><h2>1703 · eksandr</h2>' +
            access +
            '<p><a href="' +
            work +
            '#about">Читати пролог →</a></p></section>' +
            action("/logout", "Вийти"),
        );
      }
      if (page !== null && page !== "1") return missing();
      const publisher = publisherPaths.get(path);
      if (publisher && host === "poetry.lol" && pressLive)
        return go(publisher.origin + "/" + u.search, 308);
      if (Object.hasOwn(routes, path)) {
        if (page === "1") return go(path);
        return res.end(read(routes[path]));
      }
      if (
        !/^\/[\w.-]+\.(css|js|webp|jpg|woff2|txt|xml)$/.test(path) ||
        !fs.existsSync("dist" + path)
      )
        return missing();
      res.setHeader("Content-Type", types[path.split(".").pop()]);
      return res.end(fs.readFileSync("dist" + path));
    } catch {
      show("Не вдалося завершити дію. Спробуйте пізніше.", 503);
    }
  });
}
