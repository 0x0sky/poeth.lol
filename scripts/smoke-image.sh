#!/usr/bin/env bash
# © 2026 aiaiaiai · aiaiaiai.org
# SPDX-License-Identifier: MPL-2.0
set -Eeuo pipefail
image="${1:?expected built image}"
name="poetry-smoke-${RANDOM}-$$"
volume="$name-data"
cleanup() {
  local result=$?
  if (( result != 0 )); then
    docker inspect --format '{{json .State}}' "$name" >&2 || true
    docker logs "$name" >&2 || true
  fi
  docker rm -f "$name" >/dev/null 2>&1 || true
  docker volume rm "$volume" >/dev/null 2>&1 || true
  return "$result"
}
trap cleanup EXIT
docker volume create "$volume" >/dev/null
docker run -d --name "$name" -p 127.0.0.1::1927 -v "$volume:/data" "$image" >/dev/null
port="$(docker port "$name" 1927/tcp | awk -F: 'NR==1 { print $NF }')"
url="http://127.0.0.1:$port"
wait_healthy() {
  for _ in $(seq 1 30); do
    if curl -fsS "$url/healthz" >/dev/null 2>&1; then return 0; fi
    test "$(docker inspect --format '{{.State.Running}}' "$name")" = true || return 1
    sleep 1
  done
  curl -fsS "$url/healthz"
}
wait_healthy
test "$(curl -fsS "$url/healthz")" = ok
curl -fsS -H 'Host: poetry.lol' "$url/eksandr/poems/1703" | grep 'Пролог' >/dev/null
curl -fsS -H 'Host: kyiv-syntax.poetry.lol' "$url/" | grep 'Київський синтаксис' >/dev/null
curl -fsS -H 'Host: kyiv-syntax.poetry.lol' "$url/style.css" >/dev/null
docker exec "$name" node --input-type=module -e 'import fs from "node:fs"; if(process.getuid()===0||!fs.existsSync("/data/readers.sqlite"))process.exit(1)'
docker exec "$name" node --input-type=module -e 'import {DatabaseSync} from "node:sqlite"; const db=new DatabaseSync("/data/readers.sqlite"); db.prepare("INSERT INTO accounts VALUES (?)").run("volume-smoke-test"); db.close()'
docker restart "$name" >/dev/null
wait_healthy
test "$(curl -fsS "$url/healthz")" = ok
docker exec "$name" node --input-type=module -e 'import {DatabaseSync} from "node:sqlite"; const db=new DatabaseSync("/data/readers.sqlite"); if(!db.prepare("SELECT id FROM accounts WHERE id=?").get("volume-smoke-test"))process.exit(1); db.close()' 
