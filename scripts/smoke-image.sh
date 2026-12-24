#!/usr/bin/env bash
# © 2026 aiaiaiai · aiaiaiai.org
# SPDX-License-Identifier: MPL-2.0
set -Eeuo pipefail
image="${1:?expected built image}"
name="poetry-smoke-${RANDOM}-$$"
volume="$name-data"
network="$name-network"
cleanup() {
  local result=$?
  if (( result != 0 )); then
    docker inspect --format '{{json .State}}' "$name" >&2 || true
    docker logs "$name" >&2 || true
  fi
  docker rm -f "$name" >/dev/null 2>&1 || true
  docker volume rm "$volume" >/dev/null 2>&1 || true
  docker network rm "$network" >/dev/null 2>&1 || true
  return "$result"
}
trap cleanup EXIT
docker network create "$network" >/dev/null
docker volume create "$volume" >/dev/null
docker run -d --name "$name" --network "$network" -v "$volume:/data" "$image" >/dev/null

# Probe from another container on a private network, exactly as Caddy will.
# Docker can allocate a different ephemeral host port on restart.
smoke() {
  docker run --rm -i --network "$network" --entrypoint node "$image" --input-type=module - "$name" <<'JS'
import assert from "node:assert/strict";
import { request } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
const base = "http://" + process.argv[2] + ":1927";
async function get(path, host, status = 200, location) {
  const result = await new Promise((resolve, reject) => {
    const req = request(base + path, { headers: { Host: host } }, response => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", chunk => body += chunk);
      response.on("end", () => resolve({ status: response.statusCode, body, location: response.headers.location }));
      response.on("error", reject);
    });
    req.setTimeout(3000, () => req.destroy(new Error("Smoke request timed out")));
    req.on("error", reject).end();
  });
  assert.equal(result.status, status, path);
  if (location) assert.equal(result.location, location);
  return result.body;
}
for (let attempt = 0; ; attempt++) {
  try {
    assert.equal(await get("/healthz", "poetry.lol"), "ok\n");
    break;
  } catch (error) {
    if (attempt >= 29) throw error;
    await delay(1000);
  }
}
assert.match(await get("/eksandr/poems/1703", "poetry.lol"), /Пролог/);
assert.match(await get("/", "ks.poetry.lol"), /Київський синтаксис/);
assert.match(await get("/style.css", "ks.poetry.lol"), /@font-face/);
for (const host of ["kyiv_syntax.poetry.lol", "kyiv-syntax.poetry.lol", "kyiv-synantax.poetry.lol"]) {
  await get("/?ref=alias", host, 308, "https://ks.poetry.lol/?ref=alias");
}
await get("/?ref=www", "www.poetry.lol", 308, "https://poetry.lol/?ref=www");
await get("/", "unregistered.poetry.lol", 404);
JS
}
smoke
docker exec "$name" node --input-type=module -e 'import fs from "node:fs"; if(process.getuid()===0||!fs.existsSync("/data/readers.sqlite"))process.exit(1)'
docker exec "$name" node --input-type=module -e 'import {DatabaseSync} from "node:sqlite"; const db=new DatabaseSync("/data/readers.sqlite"); db.prepare("INSERT INTO accounts VALUES (?)").run("volume-smoke-test"); db.close()'
docker restart "$name" >/dev/null
smoke
docker exec "$name" node --input-type=module -e 'import {DatabaseSync} from "node:sqlite"; const db=new DatabaseSync("/data/readers.sqlite"); if(!db.prepare("SELECT id FROM accounts WHERE id=?").get("volume-smoke-test"))process.exit(1); db.close()'
# As PID 1 the server must handle SIGTERM itself, or docker stop ends in SIGKILL.
docker stop "$name" >/dev/null
test "$(docker inspect --format '{{.State.ExitCode}}' "$name")" = 0
