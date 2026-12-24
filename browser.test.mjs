// © 2026 aiaiaiai · aiaiaiai.org
// SPDX-License-Identifier: MPL-2.0
import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { application } from "./app.mjs";
import { store } from "./store.mjs";
import { createServer } from "node:https";
import { request, createServer as createProxy } from "node:http";
import { connect } from "node:net";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const origin = "https://poetry.lol";
const hosts = [
  "poetry.lol",
  "ks.poetry.lol",
  "kyiv_syntax.poetry.lol",
  "kyiv-syntax.poetry.lol",
  "kyiv-synantax.poetry.lol",
];
const listen = async (server) => {
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  return server.address().port;
};
const close = async (server) => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
};

test(
  "Chromium: reader forms and publisher assets",
  { timeout: 90000 },
  async (t) => {
    const db = store(":memory:");
    t.after(() => db.close());
    const payment = {
      origin: "https://payment.invalid",
      checkout: async ({ id }) => "https://payment.invalid/" + id,
      status: async (id) => ({
        id,
        amount: 1234,
        currency: "UAH",
        state: "pending",
      }),
    };
    const app = application({
      db,
      published: true,
      pressLive: true,
      pages: ["TEST"],
      price: 1234,
      payment,
    });
    const appPort = await listen(app);
    t.after(() => close(app));

    // Use real HTTPS origins, including Secure cookies, without public DNS.
    const certDir = mkdtempSync(join(tmpdir(), "poetry-browser-"));
    t.after(() => rmSync(certDir, { recursive: true, force: true }));
    const key = join(certDir, "key.pem");
    const cert = join(certDir, "cert.pem");
    execFileSync(
      "openssl",
      [
        "req",
        "-x509",
        "-newkey",
        "rsa:2048",
        "-nodes",
        "-days",
        "1",
        "-subj",
        "/CN=poetry.lol",
        "-keyout",
        key,
        "-out",
        cert,
      ],
      { stdio: "ignore" },
    );
    const observedPosts = [];
    const fixtureHosts = [...hosts, "payment.invalid"];
    const tls = createServer(
      { key: readFileSync(key), cert: readFileSync(cert) },
      (req, res) => {
        if (req.headers.host === "payment.invalid") {
          res.writeHead(200);
          res.end("TEST CHECKOUT");
          return;
        }
        if (req.method === "POST")
          observedPosts.push({ path: req.url, origin: req.headers.origin });
        const upstream = request(
          {
            hostname: "127.0.0.1",
            port: appPort,
            path: req.url,
            method: req.method,
            headers: req.headers,
          },
          (r) => {
            res.writeHead(r.statusCode, r.headers);
            r.pipe(res);
          },
        );
        upstream.on("error", () => {
          res.writeHead(502);
          res.end();
        });
        req.pipe(upstream);
      },
    );
    const tlsPort = await listen(tls);
    t.after(() => close(tls));
    // CONNECT only the fixture names to the local TLS listener.
    const proxy = createProxy((req, res) => {
      res.writeHead(403);
      res.end();
    });
    const sockets = new Set();
    proxy.on("connect", (req, socket, head) => {
      if (!fixtureHosts.some((h) => req.url === h + ":443")) {
        socket.destroy();
        return;
      }
      const upstream = connect(tlsPort, "127.0.0.1");
      sockets.add(socket);
      sockets.add(upstream);
      socket.on("close", () => {
        sockets.delete(socket);
        upstream.destroy();
      });
      upstream.on("close", () => {
        sockets.delete(upstream);
        socket.destroy();
      });
      socket.on("error", () => upstream.destroy());
      upstream.on("error", () => socket.destroy());
      upstream.once("connect", () => {
        socket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
        if (head.length) upstream.write(head);
        upstream.pipe(socket);
        socket.pipe(upstream);
      });
    });
    const proxyPort = await listen(proxy);
    t.after(async () => {
      for (const socket of sockets) socket.destroy();
      await close(proxy);
    });
    const browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH || undefined,
      proxy: { server: "http://127.0.0.1:" + proxyPort },
    });
    t.after(() => browser.close());
    const context = await browser.newContext({ ignoreHTTPSErrors: true });
    // No external network, even if a production link is accidentally followed.
    await context.route("**/*", (route) => {
      const url = new URL(route.request().url());
      return hosts.includes(url.hostname) || url.hostname === "payment.invalid"
        ? route.fallback()
        : route.abort();
    });
    const page = await context.newPage();
    await context.addCookies([
      {
        name: "__Host-reader",
        value: db.session("browser-test"),
        url: origin,
        secure: true,
        httpOnly: true,
        sameSite: "Lax",
      },
    ]);
    await page.goto(origin + "/account");
    const [checkout] = await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url() === origin + "/checkout" && r.request().method() === "POST",
      ),
      page.getByRole("button", { name: /Придбати доступ/ }).click(),
    ]);
    assert.equal(checkout.status(), 303);
    await page.waitForURL("https://payment.invalid/**");
    await page.goto(origin + "/account");
    const [logout] = await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url() === origin + "/logout" && r.request().method() === "POST",
      ),
      page.getByRole("button", { name: "Вийти", exact: true }).click(),
    ]);
    assert.equal(logout.status(), 303);
    await page.waitForURL(origin + "/");
    assert.deepEqual(observedPosts, [
      { path: "/checkout", origin },
      { path: "/logout", origin },
    ]);
    assert.ok(
      !(await context.cookies(origin)).some((c) => c.name === "__Host-reader"),
    );
    await page.goto(origin + "/account");
    assert.match(
      await page.locator("main").innerText(),
      /Реєстрація ще не відкрита/,
    );

    for (const alias of hosts.slice(2)) {
      const response = await page.goto("https://" + alias + "/?ref=alias");
      assert.equal(response.status(), 200);
      assert.equal(page.url(), "https://ks.poetry.lol/?ref=alias");
      const redirected = await response.request().redirectedFrom().response();
      assert.equal(redirected.status(), 308);
    }

    for (const host of ["ks.poetry.lol"]) {
      const errors = [];
      const assetResponses = [];
      const onConsole = (msg) => {
        if (/content security policy/i.test(msg.text()))
          errors.push(msg.text());
      };
      const onResponse = (r) => {
        if (/\.(css|woff2)$/.test(new URL(r.url()).pathname))
          assetResponses.push(r);
      };
      page.on("console", onConsole);
      page.on("response", onResponse);
      try {
        await page.goto("https://" + host + "/");
        await page.evaluate(() => document.fonts.ready);
        assert.equal(
          await page.locator("h1").innerText(),
          "Київський синтаксис",
        );
        assert.equal(
          await page.locator("link[rel=stylesheet]").getAttribute("href"),
          "/style.css",
        );
        assert.ok(
          assetResponses.some(
            (r) =>
              r.url() === "https://" + host + "/style.css" &&
              r.status() === 200,
          ),
        );
        assert.ok(
          assetResponses.some(
            (r) =>
              r.url().startsWith("https://" + host + "/") &&
              r.url().endsWith(".woff2") &&
              r.status() === 200,
          ),
        );
        assert.equal(
          await page
            .locator(".repertoire")
            .evaluate((e) => getComputedStyle(e).display),
          "grid",
        );
        assert.ok(
          await page.evaluate(() =>
            document.fonts.check('400 24px "PT Serif"', "Київ"),
          ),
        );
        assert.deepEqual(errors, []);
      } finally {
        page.off("console", onConsole);
        page.off("response", onResponse);
      }
    }
  },
);
