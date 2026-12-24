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
const db = store(env.DB_FILE || "readers.sqlite");
const server = application({
  db,
  identity: ais(env.AIS_CLIENT_ID),
  published,
  pages,
  price: Number(env.PRICE_KOPIYKAS),
  payment: null,
}).listen(Number(env.PORT || 3000), () => console.log("listening"));
// PID 1 in a container ignores signals that have no handler.
let stopping = false;
for (const signal of ["SIGTERM", "SIGINT"])
  process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    server.close(() => {
      db.close();
      process.exit(0);
    });
    // Do not let a slow request outlive the container stop timeout.
    setTimeout(() => server.closeAllConnections(), 5000).unref();
  });
