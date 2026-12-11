// Hevy-Import: CSV lesen, Trainings bilden, Datum verstehen, nichts doppelt anlegen.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { openApp, LOGGED_IN } = require("./helfer/browser");
const { appMit } = require("./helfer/daten");

const CSV = fs.readFileSync(path.join(__dirname, "daten", "hevy-beispiel.csv"), "utf8");
let app;
test.before(async () => { app = await openApp(); await app.page.waitForFunction(() => typeof importHevy === "function"); });
test.after(() => app.close());

// Leerer Zustand (oder vorhandene Trainings), dann importieren
const importiere = (text, vorher = []) => app.page.evaluate(([t, v]) => {
  S = { workouts: v, activities: [], meals: [], active: null };
  const n = importHevy(t);
  return { n, unit: S.unit, workouts: S.workouts.map((w) => Object.assign({}, w, { tag: isoDay(w.start), zeit: new Date(w.start).toTimeString().slice(0, 5) })) };
}, [text, vorher]);
const HEAD = '"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_lbs","reps","distance_miles","duration_seconds","rpe"';

test("Beispieldatei: zwei Trainings mit Übungen, Sätzen und Aufwärmsätzen", async () => {
  const r = await importiere(CSV);
  assert.equal(r.n, 2);
  assert.equal(r.unit, "lbs");
  const [a, b] = r.workouts;
  assert.equal(a.name, "A-Day"); assert.equal(a.tag, "2026-12-03"); assert.equal(a.zeit, "18:05"); assert.equal(a.dur, 65 * 60);
  assert.deepEqual(a.ex.map((e) => e.n), ["Squat (Langhantel)", "Bankdrücken (Langhantel)", "Plank-Liegestütz"]);
  assert.deepEqual(a.ex[0].sets.map((s) => [s.w, s.r, s.warm, s.done]), [["95", "10", true, true], ["175", "10", false, true], ["175", "9", false, true]]);
  assert.deepEqual(a.ex[2].sets[0].w, "");
  assert.equal(b.name, "B-Day, kurz"); assert.equal(b.tag, "2026-12-05"); assert.equal(b.zeit, "07:30"); assert.equal(b.dur, 45 * 60);
  // Fehlversuch- und Drop-Sätze zählen als Arbeitssätze
  assert.deepEqual(b.ex.map((e) => e.sets.map((s) => s.warm)), [[false, false], [false]]);
});

test("zweiter Import derselben Datei legt nichts doppelt an", async () => {
  const erst = await importiere(CSV);
  const r = await importiere(CSV, erst.workouts);
  assert.equal(r.n, 0);
  assert.equal(r.workouts.length, 2);
});

test("vorhandene Trainings bleiben erhalten", async () => {
  const r = await importiere(CSV, appMit().workouts);
  assert.equal(r.n, 2);
  assert.equal(r.workouts.length, 3);
  assert.equal(r.workouts[0].id, "alt-a");
});

test("Anführungszeichen, Kommas und Zeilenumbrüche in Feldern", async () => {
  const t = HEAD + '\r\n"Push ""schwer""","1 Dec 2026, 10:00","1 Dec 2026, 11:00","Notiz mit\r\nZeilenumbruch","Dips, gewichtet",,"",0,"normal",25,8,,,\r\n';
  const r = await importiere(t);
  assert.equal(r.n, 1);
  assert.equal(r.workouts[0].name, 'Push "schwer"');
  assert.equal(r.workouts[0].ex[0].n, "Dips, gewichtet");
  assert.deepEqual([r.workouts[0].ex[0].sets[0].w, r.workouts[0].ex[0].sets[0].r], ["25", "8"]);
});

test("Datumsformate: englisch, deutsch mit Punkten, März, ISO", async () => {
  const z = (start) => HEAD + '\n"X","' + start + '","' + start + '","","Squat",,"",0,"normal",100,5,,,\n';
  for (const [s, tag, zeit] of [["7 Mar 2026, 06:45", "2026-03-07", "06:45"], ["12. März 2026, 9:05", "2026-03-12", "09:05"], ["1. Okt. 2025, 23:59", "2025-10-01", "23:59"], ["2026-01-15T18:05:00", "2026-01-15", "18:05"]]) {
    const r = await importiere(z(s));
    assert.equal(r.workouts[0].tag, tag, s); assert.equal(r.workouts[0].zeit, zeit, s);
  }
});

test("Export in kg stellt die Einheit auf kg (Verhalten dokumentiert)", async () => {
  const t = HEAD.replace("weight_lbs", "weight_kg") + '\n"X","1 Dec 2026, 10:00","1 Dec 2026, 11:00","","Squat",,"",0,"normal",80,5,,,\n';
  const r = await importiere(t);
  assert.equal(r.n, 1); assert.equal(r.unit, "kg");
});

test("keine Hevy-Datei und leere Datei", async () => {
  assert.equal((await importiere("name,wert\nA,1\n")).n, -1);
  assert.equal((await importiere(HEAD + "\n")).n, 0);
  assert.equal((await importiere("")).n, 0);
});

test("Import über die Dateiauswahl im Profil, auch mit BOM am Dateianfang", async () => {
  const b = await openApp({ fake: LOGGED_IN, app: appMit() });
  try {
    await b.page.waitForFunction(() => typeof me !== "undefined" && me);
    await b.page.click("nav [data-tab=profil]");
    await b.page.setInputFiles("#csv", { name: "workouts.csv", mimeType: "text/csv", buffer: Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(CSV)]) });
    await b.page.waitForFunction(() => /Hevy/.test(document.querySelector("#toast").textContent));
    assert.match(await b.page.textContent("#toast"), /^2 Trainings aus Hevy übernommen/);
    assert.equal(await b.page.evaluate(() => S.workouts[1].name), "A-Day");
    assert.deepEqual(b.errors, []);
  } finally { await b.close(); }
});

test("12-Stunden-Uhrzeit mit PM", { skip: "offen, nicht behoben: parseWhen ignoriert AM/PM. Ob Hevy dieses Format exportiert, ist ungeklärt (siehe PRUEFBERICHT.md)" }, async () => {
  const t = HEAD + '\n"X","7 Mar 2026, 6:45 PM","7 Mar 2026, 7:30 PM","","Squat",,"",0,"normal",100,5,,,\n';
  const r = await importiere(t);
  assert.equal(r.workouts[0].zeit, "18:45");
});
