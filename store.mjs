// © 2026 aiaiaiai · aiaiaiai.org
// SPDX-License-Identifier: MPL-2.0
import { DatabaseSync } from "node:sqlite";
import { random, digest } from "./identity.mjs";
export function store(file) {
  const db = new DatabaseSync(file);
  db.exec(`CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY);
 CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,owner TEXT,expires INTEGER);
 CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY,owner TEXT,work TEXT,amount INTEGER,state TEXT,UNIQUE(owner,work));`);
  const query = (s) => db.prepare(s);
  return {
    session(owner) {
      const token = random();
      query("DELETE FROM sessions WHERE expires<=?").run(Date.now());
      query("INSERT OR IGNORE INTO accounts VALUES(?)").run(owner);
      query("INSERT INTO sessions VALUES(?,?,?)").run(
        digest(token),
        owner,
        Date.now() + 604800000,
      );
      return token;
    },
    owner: (token) =>
      query("SELECT owner FROM sessions WHERE id=? AND expires>?").get(
        digest(token),
        Date.now(),
      )?.owner,
    logout: (token) =>
      query("DELETE FROM sessions WHERE id=?").run(digest(token)),
    order: (owner, work) =>
      query("SELECT * FROM orders WHERE owner=? AND work=?").get(owner, work),
    reserve(owner, work, amount) {
      query("INSERT OR IGNORE INTO orders VALUES(?,?,?,?,'pending')").run(
        random(),
        owner,
        work,
        amount,
      );
      return this.order(owner, work);
    },
    settle(order, result) {
      if (
        result?.id !== order.id ||
        result.amount !== order.amount ||
        result.currency !== "UAH" ||
        !["paid", "refunded"].includes(result.state)
      )
        return;
      query("UPDATE orders SET state=? WHERE id=? AND state!='refunded'").run(
        result.state,
        order.id,
      );
    },
    close: () => db.close(),
  };
}
