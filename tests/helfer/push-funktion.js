// Lädt supabase/functions/push/index.ts unverändert in Node: Typen werden entfernt, Supabase, Web-Push, Deno und die Uhr
// werden ersetzt. So lässt sich die Zeitplan-Logik (cron) testen, ohne Supabase zu berühren.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { stripTypeScriptTypes } = require("node:module");

const FILE = path.join(__dirname, "..", "..", "supabase", "functions", "push", "index.ts");

// Sehr kleine Nachbildung der Supabase-Abfragen, die die Funktion benutzt
function fakeDb(tables) {
  const from = (name) => {
    const t = (tables[name] = tables[name] || []);
    let op = "select", payload = null; const filters = [];
    const match = (row) => filters.every(([k, v]) => row[k] === v);
    const run = () => {
      if (op === "insert") {
        if (name === "push_log" && t.some((r) => r.user_id === payload.user_id && r.kind === payload.kind && r.day === payload.day)) return { data: null, error: { message: "duplicate key" } };
        t.push(Object.assign({}, payload)); return { data: null, error: null };
      }
      if (op === "delete") { for (let i = t.length - 1; i >= 0; i--) if (match(t[i])) t.splice(i, 1); return { data: null, error: null }; }
      if (op === "upsert") { t.push(Object.assign({}, payload)); return { data: null, error: null }; }
      return { data: t.filter(match), error: null };
    };
    const q = {
      select() { return q; }, eq(k, v) { filters.push([k, v]); return q; },
      insert(row) { op = "insert"; payload = row; return q; }, delete() { op = "delete"; return q; }, upsert(row) { op = "upsert"; payload = row; return q; },
      maybeSingle() { const r = run(); return Promise.resolve({ data: r.data ? r.data[0] || null : null, error: r.error }); },
      then(ok, no) { return Promise.resolve(run()).then(ok, no); }
    };
    return q;
  };
  return { from, auth: { admin: { getUserById: async (id) => ({ data: { user: { id, email: (tables.users || {})[id] || "" } } }) } } };
}

// Lädt die Funktion zu einem festen Zeitpunkt. Rückgabe: handler(body), gesendete Mitteilungen, Tabellen.
function ladePushFunktion({ jetzt, tables = {}, env = {} }) {
  const src = fs.readFileSync(FILE, "utf8").split("\n").filter((l) => !/^import /.test(l)).join("\n");
  const js = stripTypeScriptTypes(src, { mode: "strip" });
  const RealDate = Date;
  class FakeDate extends RealDate {
    constructor(...a) { if (a.length) super(...a); else super(jetzt); }
    static now() { return jetzt; }
  }
  const gesendet = [];
  const webpush = {
    generateVAPIDKeys: () => ({ publicKey: "pub", privateKey: "priv" }),
    sendNotification: async (sub, payload) => { gesendet.push(Object.assign({ endpoint: sub.endpoint }, JSON.parse(payload))); }
  };
  let handler = null;
  const db = fakeDb(tables);
  if (!tables.push_config) tables.push_config = [{ id: 1, public_key: "pub", private_key: "priv" }];
  const ctx = {
    Date: FakeDate, Intl, JSON, Math, Number, String, Map, Set, Promise, Response, Request, console, isFinite, parseFloat, Array, Object, Error,
    setTimeout, fetch: async () => { throw new Error("kein Netz im Test"); },
    webpush, createClient: () => db,
    Deno: { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } }
  };
  vm.createContext(ctx);
  vm.runInContext(js, ctx, { filename: "push/index.ts" });
  const call = async (body) => (await handler(new Request("http://x/push", { method: "POST", body: JSON.stringify(body) }))).json();
  return { call, gesendet, tables };
}

module.exports = { ladePushFunktion };
