// Essens-Erinnerung um 20 Uhr Ortszeit: nur wenn die Tagesziele (kcal und Eiweiß) noch offen sind, höchstens einmal am Tag.
// Getestet wird die echte Supabase-Funktion supabase/functions/push/index.ts mit nachgebildeter Datenbank und fester Uhrzeit.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { ladePushFunktion } = require("./helfer/push-funktion");

const NUTZER = "nutzer-1";
// Ortszeit New York im Dezember: UTC-5
const um = (tag, zeit) => new Date(`2026-12-${tag}T${zeit}:00-05:00`).getTime();
const essen = (date, kcal, p, text = "Essen") => ({ date, text, kcal: kcal === undefined ? "" : String(kcal), p: p === undefined ? "" : String(p) });

function lauf({ jetzt, meals = [], goals, tz = "America/New_York", log = [] }) {
  const tables = {
    push_subs: [{ id: "s1", user_id: NUTZER, endpoint: "https://push.example/1", p256dh: "k", auth: "a", tz }],
    app_state: [{ user_id: NUTZER, core: goals ? { goals } : {}, meals }],
    push_log: log
  };
  return ladePushFunktion({ jetzt, tables });
}
const cron = async (f) => { await f.call({ action: "cron" }); return f.gesendet.filter((m) => m.tag === "essen"); };

test("20:00 ohne Einträge: Erinnerung, Essen einzutragen", async () => {
  const m = await cron(lauf({ jetzt: um(10, "20:00") }));
  assert.equal(m.length, 1);
  assert.equal(m[0].title, "Essen noch nicht eingetragen");
  assert.equal(m[0].tab, "essen");
});

test("vor 20 Uhr keine Erinnerung", async () => {
  assert.equal((await cron(lauf({ jetzt: um(10, "19:45") }))).length, 0);
  assert.equal((await cron(lauf({ jetzt: um(10, "19:59") }))).length, 0);
});

test("Zeitfenster 20:00 bis 20:59, danach nicht mehr", async () => {
  assert.equal((await cron(lauf({ jetzt: um(10, "20:45") }))).length, 1);
  assert.equal((await cron(lauf({ jetzt: um(10, "21:00") }))).length, 0);
});

test("Tagesziele erreicht: keine Erinnerung", async () => {
  assert.equal((await cron(lauf({ jetzt: um(10, "20:00"), meals: [essen("2026-12-10", 3100, 140)] }))).length, 0);
});

test("ab 90 % beider Ziele gilt das Ziel als praktisch erreicht", async () => {
  assert.equal((await cron(lauf({ jetzt: um(10, "20:00"), meals: [essen("2026-12-10", 2700, 117)] }))).length, 0);
  assert.equal((await cron(lauf({ jetzt: um(10, "20:00"), meals: [essen("2026-12-10", 2700, 116)] }))).length, 1);
});

test("Stufen je nach fehlendem Anteil (der kleinere von kcal und Eiweiß zählt)", async () => {
  const titel = async (kcal, p) => (await cron(lauf({ jetzt: um(10, "20:00"), meals: [essen("2026-12-10", kcal, p)] })))[0].title;
  assert.match(await titel(1000, 100), /^Dringend/);      // 33 %
  assert.match(await titel(2000, 90), /^Wichtig/);         // 67 % bzw. 69 %
  assert.match(await titel(2500, 110), /^Fast geschafft/); // 83 % bzw. 85 %
  assert.match(await titel(3500, 60), /^Dringend/);        // kcal erreicht, Eiweiß bei 46 %
});

test("Text nennt, was fehlt, gerundet auf 50 kcal", async () => {
  const [m] = await cron(lauf({ jetzt: um(10, "20:00"), meals: [essen("2026-12-10", 1000, 40)] }));
  assert.match(m.body, /Dir fehlen noch 2000 kcal und 90 g Eiweiß/);
  const [n] = await cron(lauf({ jetzt: um(10, "20:00"), meals: [essen("2026-12-10", 3200, 100)] }));
  assert.match(n.body, /Dir fehlen noch 30 g Eiweiß\./);
});

test("eigene Tagesziele aus der App gelten", async () => {
  const goals = { kcal: 2200, p: 100 };
  assert.equal((await cron(lauf({ jetzt: um(10, "20:00"), goals, meals: [essen("2026-12-10", 2100, 95)] }))).length, 0);
  assert.equal((await cron(lauf({ jetzt: um(10, "20:00"), meals: [essen("2026-12-10", 2100, 95)] }))).length, 1);
});

test("Mahlzeiten ohne Werte", async () => {
  const [m] = await cron(lauf({ jetzt: um(10, "20:00"), meals: [essen("2026-12-10"), essen("2026-12-10")] }));
  assert.equal(m.title, "Nährwerte fehlen noch");
  const [n] = await cron(lauf({ jetzt: um(10, "20:00"), meals: [essen("2026-12-10", 1500, 70), essen("2026-12-10")] }));
  assert.match(n.body, /1 Mahlzeit ist noch ohne Werte/);
});

test("Essen von gestern zählt nicht für heute", async () => {
  const [m] = await cron(lauf({ jetzt: um(10, "20:00"), meals: [essen("2026-12-09", 3500, 160)] }));
  assert.equal(m.title, "Essen noch nicht eingetragen");
});

test("höchstens eine Erinnerung pro Tag, am nächsten Tag wieder", async () => {
  const log = [];
  assert.equal((await cron(lauf({ jetzt: um(10, "20:00"), log }))).length, 1);
  assert.equal((await cron(lauf({ jetzt: um(10, "20:15"), log }))).length, 0);
  assert.equal((await cron(lauf({ jetzt: um(11, "20:00"), log }))).length, 1);
  assert.deepEqual(log.map((r) => r.day), ["2026-12-10", "2026-12-11"]);
});

test("Ortszeit des Geräts zählt: 20 Uhr in Berlin ist 14 Uhr in New York", async () => {
  assert.equal((await cron(lauf({ jetzt: um(10, "14:00"), tz: "Europe/Berlin" }))).length, 1);
  assert.equal((await cron(lauf({ jetzt: um(10, "20:00"), tz: "Europe/Berlin" }))).length, 0);
  // unbekannte oder leere Zeitzone: New York
  assert.equal((await cron(lauf({ jetzt: um(10, "20:00"), tz: "" }))).length, 1);
  assert.equal((await cron(lauf({ jetzt: um(10, "20:00"), tz: "Mars/Olympus" }))).length, 1);
});

test("17:45 kommt der Tagesüberblick, aber keine Essens-Erinnerung", async () => {
  const f = lauf({ jetzt: um(10, "17:45") });
  await f.call({ action: "cron" });
  assert.deepEqual(f.gesendet.map((m) => m.tag), ["ki"]);
  assert.match(f.gesendet[0].body, /Letzte 7 Tage: 0 Trainings/);
});
