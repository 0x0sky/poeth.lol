// © 2026 aiaiaiai · aiaiaiai.org
// SPDX-License-Identifier: MPL-2.0
import { test } from "node:test";
import assert from "node:assert/strict";
import { store } from "./store.mjs";
import { application } from "./app.mjs";
import { request } from "node:http";
import fs from "node:fs";
import { spawn } from "node:child_process";
import { once } from "node:events";
const work = "/eksandr/poems/1703";
async function setup(t, published, pressLive = false) {
  const db = store(":memory:");
  let status = "pending",
    amount = 1234;
  const payment = {
    origin: "https://test.invalid",
    checkout: async ({ id }) => "https://test.invalid/" + id,
    status: async (id) => ({ id, amount, currency: "UAH", state: status }),
  };
  const identity = {
    start: async (f) => "https://auth.invalid/?state=" + f.state,
    finish: async () => "first",
  };
  const app = application({
    db,
    published,
    pressLive,
    pages: ["PRIVATE_TEST <p>"],
    identity,
    payment,
    price: 1234,
  });
  await new Promise((resolve) => app.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    app.close();
    db.close();
  });
  const get = (
    path,
    cookie = "",
    host = "poetry.lol",
    method = "GET",
    origin = "https://poetry.lol",
  ) =>
    new Promise((resolve, reject) => {
      request(
        {
          hostname: "127.0.0.1",
          port: app.address().port,
          method,
          path,
          headers: { cookie, host, origin },
        },
        (r) => {
          let body = "";
          r.setEncoding("utf8");
          r.on("data", (x) => (body += x));
          r.on("end", () =>
            resolve({
              status: r.statusCode,
              body,
              location: r.headers.location,
              cookie: r.headers["set-cookie"]?.at(-1).split(";")[0],
              cache: r.headers["cache-control"],
              referrer: r.headers["referrer-policy"],
            }),
          );
        },
      )
        .on("error", reject)
        .end();
    });
  const login = await get("/auth/start");
  const callback =
    "/auth/callback?code=fake&state=" +
    new URL(login.location).searchParams.get("state");
  assert.equal((await get(callback + "bad", login.cookie)).status, 400);
  const account = await get(callback, login.cookie);
  assert.equal(account.location, "/account");
  assert.equal((await get(callback, login.cookie)).status, 400);
  return {
    get,
    session: account.cookie,
    other: "__Host-reader=" + db.session("second"),
    pay: (s, a = 1234) => {
      status = s;
      amount = a;
    },
  };
}
test("Public catalog, publisher hosts and publication lock", async (t) => {
  const { get, session } = await setup(t, false);
  for (const path of Object.keys(
    JSON.parse(fs.readFileSync("dist/routes.json")),
  )) {
    const r = await get(path, "", "localhost");
    assert.equal(r.status, 200);
    assert.ok(
      !r.body.includes("PRIVATE_TEST") && !r.body.includes("II. Театр"),
    );
    assert.ok(r.body.includes('rel="canonical"'));
  }
  for (const host of [
    "ks.poetry.lol",
    "KS.POETRY.LOL.",
    "ks.poetry.lol.:443",
  ]) {
    const r = await get("/", "", host);
    assert.match(r.body, /Київський синтаксис/);
    assert.match(
      r.body,
      /rel="canonical" href="https:\/\/poetry\.lol\/publishers\/kyiv-syntax"/,
    );
    assert.equal((await get("/healthz", "", host)).body, "ok\n");
    assert.match(r.body, /https:\/\/poetry.lol\/eksandr\/poems\/1703/);
    assert.match(r.body, /t.me\/kyiv_syntax/);
    // CSP 'self' blocks assets loaded from another host.
    assert.match(r.body, /<link rel="stylesheet" href="\/style.css">/);
  }
  for (const host of [
    "kyiv_syntax.poetry.lol",
    "kyiv-syntax.poetry.lol",
    "kyiv-synantax.poetry.lol",
    "kyiv_syntax.poetry.lol.",
  ]) {
    for (const path of [
      "/",
      "/style.css",
      "/?ref=publisher",
      work + "?page=1",
    ]) {
      for (const method of ["GET", "HEAD"]) {
        const response = await get(path, "", host, method);
        assert.equal(response.status, 308);
        assert.equal(response.location, "https://ks.poetry.lol" + path);
      }
    }
  }
  for (const host of ["www.poetry.lol", "www.poetry.lol."]) {
    for (const method of ["GET", "HEAD"]) {
      const path = work + "?page=1";
      const response = await get(path, "", host, method);
      assert.equal(response.status, 308);
      assert.equal(response.location, "https://poetry.lol" + path);
    }
  }
  for (const path of ["/", "/account", "/auth/start", "/healthz", work]) {
    assert.equal(
      (await get(path, session, "unregistered.poetry.lol")).status,
      404,
    );
  }
  assert.equal((await get("/publishers/kyiv-syntax")).status, 200);
  assert.match(
    (await get("/sitemap.xml")).body,
    /<loc>https:\/\/poetry\.lol\/publishers\/kyiv-syntax<\/loc>/,
  );
  assert.equal((await get("/sitemap.xml", "", "ks.poetry.lol")).status, 404);
  assert.doesNotMatch(
    (await get("/robots.txt", "", "ks.poetry.lol")).body,
    /Sitemap:/,
  );
  assert.equal((await get("/", "", "unregistered.poetry.lol.")).status, 404);
  assert.equal((await get("/healthz")).status, 200);
  assert.equal((await get("/healthz")).body, "ok\n");
  assert.match((await get(work)).body, /Пролог/);
  // "no-referrer" makes browsers send "Origin: null" on form posts.
  assert.equal((await get("/account", session)).referrer, "same-origin");
  assert.equal(
    (await get("/checkout", session, "poetry.lol", "POST")).status,
    409,
  );
  assert.equal((await get(work + "?page=2", session)).status, 404);
  assert.equal((await get("/source/2.md")).status, 404);
  assert.equal((await get("/readers.sqlite")).status, 404);
});
test("Live publishers have their own canonical sitemap", async (t) => {
  const { get } = await setup(t, false, true);
  const publisher = "/publishers/kyiv-syntax";
  const fallback = await get(publisher + "?ref=press");
  assert.equal(fallback.status, 308);
  assert.equal(fallback.location, "https://ks.poetry.lol/?ref=press");
  const page = await get("/", "", "ks.poetry.lol");
  assert.equal(page.status, 200);
  assert.match(page.body, /rel="canonical" href="https:\/\/ks\.poetry\.lol\/"/);
  assert.match(
    page.body,
    /property="og:url" content="https:\/\/ks\.poetry\.lol\/"/,
  );
  assert.match(page.body, /"url":"https:\/\/ks\.poetry\.lol\/"/);
  const apexMap = await get("/sitemap.xml");
  assert.doesNotMatch(apexMap.body, /publishers\/kyiv-syntax|ks\.poetry\.lol/);
  assert.match(
    apexMap.body,
    /<loc>https:\/\/poetry\.lol\/eksandr\/poems\/1703<\/loc>/,
  );
  const pressMap = await get("/sitemap.xml", "", "ks.poetry.lol");
  assert.equal(pressMap.status, 200);
  assert.match(pressMap.body, /<loc>https:\/\/ks\.poetry\.lol\/<\/loc>/);
  assert.doesNotMatch(pressMap.body, /https:\/\/poetry\.lol\//);
  assert.match(
    (await get("/robots.txt", "", "ks.poetry.lol")).body,
    /Sitemap: https:\/\/ks\.poetry\.lol\/sitemap\.xml/,
  );
});
test("Access requires verified settlement for this reader, revocation on refund", async (t) => {
  const { get, session, other, pay } = await setup(t, true);
  const path = work + "?page=2";
  assert.equal((await get(path)).location, "/account");
  assert.equal((await get(path, session)).status, 403);
  assert.equal(
    (
      await get(
        "/checkout",
        session,
        "poetry.lol",
        "POST",
        "https://other.invalid",
      )
    ).status,
    403,
  );
  const buy = () => get("/checkout", session, "poetry.lol", "POST");
  const order = await buy();
  assert.match(order.location, /^https:\/\/test.invalid\//);
  assert.equal((await buy()).location, order.location);
  assert.equal((await get(path + "&paid=true", session)).status, 403);
  pay("paid", 1);
  assert.equal((await get(path, session)).status, 403);
  pay("paid");
  const paid = await get(path, session);
  assert.match(paid.body, /PRIVATE_TEST &lt;p>/);
  assert.match(paid.cache, /no-store/);
  assert.equal((await get(path, other)).status, 403);
  pay("refunded");
  assert.equal((await get(path, session)).status, 403);
  await get("/logout", session, "poetry.lol", "POST");
  assert.equal((await get(path, session)).location, "/account");
});
test("Server exits cleanly on SIGTERM", { timeout: 10000 }, async (t) => {
  const child = spawn(process.execPath, ["server.mjs"], {
    env: { ...process.env, PORT: "0", DB_FILE: ":memory:" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  t.after(() => child.kill("SIGKILL"));
  const exited = once(child, "exit");
  await Promise.race([
    once(child.stdout, "data"),
    exited.then(([code]) => {
      throw Error("Server exited before listening: " + code);
    }),
  ]);
  child.kill("SIGTERM");
  assert.deepEqual(await exited, [0, null]);
});
