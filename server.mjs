// © 2026 aiaiaiai · aiaiaiai.org
// SPDX-License-Identifier: MPL-2.0
import { application } from "./app.mjs";
import { store } from "./store.mjs";
import { ais } from "./identity.mjs";
import { works } from "./catalog.mjs";
import { readFileSync } from "node:fs";
const env = process.env;
const published = works.find((w) => w.slug === "1703").published === true;
const pages =
  published && env.MANUSCRIPT_FILE
    ? JSON.parse(readFileSync(env.MANUSCRIPT_FILE, "utf8"))
    : [];
if (!Array.isArray(pages)) throw Error("Expected an array of private pages");
process.umask(0o077);
application({
  db: store(env.DB_FILE || "readers.sqlite"),
  identity: ais(env.AIS_CLIENT_ID),
  published,
  pages,
  price: Number(env.PRICE_KOPIYKAS),
  payment: null,
}).listen(Number(env.PORT || 3000));
