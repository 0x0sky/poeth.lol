<!-- © 2026 aiaiaiai · aiaiaiai.org -->
<!-- SPDX-License-Identifier: MPL-2.0 -->
# poetry.lol

Node.js 24, SQLite, server-delivered HTML and local fonts. Run npm ci, npm test, npm start.
The server listens on PORT (default 3000). Run node offline.mjs after building for the publisher preview.
Only serve the Node app behind HTTPS. Never expose the checkout, private volume or database.

## Catalog and rights

Editorial data lives in catalog.mjs. The public prologue comes from 0x0sky/1703-poem, source/uk-UA/00-prologue.md.
The author's name in the catalog is eksandr. The code is under MPL-2.0. The literary work keeps its own authorship.
The winter train image was created with ImageGen.
Do not add the manuscript, editorial excerpts or personal data to the repository or dist.

## Routes

poetry.lol/eksandr/poems/1703 is the public prologue. Pages from ?page=2 on require reading rights.
Caddy routes poetry.lol and *.poetry.lol to one app and preserves Host. The canonical publisher host is ks.poetry.lol. Publishers and aliases are defined only in catalog.mjs; the app redirects kyiv_syntax.poetry.lol, kyiv-syntax.poetry.lol and kyiv-synantax.poetry.lol to ks.poetry.lol (308, preserving path and query). The app also redirects www.poetry.lol to poetry.lol (308). Unknown subdomains return 404.
Set up wildcard TLS and check underscore support in the proxy and in clients.
Keep PRESS_LIVE=0 until verified: /publishers/kyiv-syntax works and stays canonical in the main domain's sitemap. After verifying DNS and wildcard HTTPS, apply PRESS_LIVE=1 separately through the deployment contract. It enables the 308 to https://ks.poetry.lol and the publisher's own canonical and sitemap, and removes the old route from the main domain's sitemap. Sessions and payments stay on poetry.lol only.

## Accounts

One process with a persistent DB_FILE outside the site directory. Sign-in attempts live in memory for ten minutes.
Register a separate public 4x-ais OIDC client with redirect_uri https://poetry.lol/auth/callback
and set AIS_CLIENT_ID. Before launch, verify registration, sign-in and a repeat sign-in with the same sub.
Without a registered client the sign-in button is disabled. Rate-limit auth requests at the proxy and keep query strings out of logs.

## Publication and sales

1. After editorial publication, set published to true and rebuild the app.
2. MANUSCRIPT_FILE is the path to a private JSON array of non-empty strings with the rest of the poem, one per page. Do not include the prologue. Mount it separately and read-only.
3. PRICE_KOPIYKAS is the price in kopiykas. Until a provider is chosen, server.mjs passes payment=null.
4. An adapter must implement origin, checkout({id,amount,currency,returnUrl}) and status(id).
Checkout must reuse the order by id. Status queries the provider from the server, verifies the recipient, identifier, currency and actual amount, and returns {id,amount,currency,state}. Supported states are pending, paid, refunded. Grant access only after final capture. Returning from checkout does not grant access by itself.
5. Before connecting live payments, add integration tests for the chosen provider and check retries, failures, refunds, price changes and repeat purchases. The current version blocks buying a refunded order again.

## Container release

Build with `docker build -t poetry-lol:local .` and verify using
`bash scripts/smoke-image.sh poetry-lol:local`.
The non-root runtime listens on port 1927, provides /healthz and stores SQLite in /data.
The production image copies only the public prologue and generated public assets.
The manual Publish reader image workflow builds, tests and smokes the exact master revision with read-only permissions. A separate privileged job downloads the immutable same-run image artifact, verifies its checksum and image ID, pushes the SHA tag and attests the digest. It never runs the image or installs dependencies.
It never dispatches an infrastructure deploy.

Deployment placement and public routing belong to aiaiaiai-org/infra. The initial HTTPS
publisher host is ks.poetry.lol; the three legacy aliases redirect permanently.
The wildcard certificate and client compatibility must be verified. Before DNS cutover, leave
PRESS_LIVE unset locally. See the infra candidate for DNS, deployment and rollback.
