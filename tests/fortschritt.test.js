// Berechnungen der Fortschritts-Ansicht: Wochen, Zeiträume, Summen pro Woche, Verlauf je Übung, Rekorde, Suche.
// Getestet werden die echten Funktionen aus index.html im Browser (Zeitzone New York wie in den anderen Tests).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { openApp } = require("./helfer/browser");
const { satz, JETZT, TAG } = require("./helfer/daten");

let app;
test.before(async () => { app = await openApp({ clock: JETZT }); await app.page.waitForFunction(() => typeof progTotals === "function"); });
test.after(() => app.close());

const ev = (fn, arg) => app.page.evaluate(fn, arg);
const NY = (s) => Date.parse(s + (/-0[45]:00$/.test(s) ? "" : "-05:00"));
const tr = (id, start, ex) => ({ id, name: "A-Day", start, dur: 3600, prs: [], ex });
const BANK = "Bankdrücken (Langhantel)";
// Daten setzen und eine Funktion im Browser ausführen
const mit = (daten, fn, arg) => ev(([d, f, a]) => { S.workouts = d.workouts || []; S.activities = d.activities || []; return (0, eval)("(" + f + ")")(a); }, [daten, String(fn), arg]);

test("Wochen beginnen am Montag um 0 Uhr, der Sonntag gehört zur Woche davor", async () => {
  const mo = NY("2026-12-07T00:00:00");
  assert.equal(await ev((t) => weekStart(t), JETZT), mo); // Donnerstag 18 Uhr
  assert.equal(await ev((t) => weekStart(t), NY("2026-12-13T23:30:00")), mo); // Sonntag spät
  assert.equal(await ev((t) => weekStart(t), NY("2026-12-14T00:00:00")), NY("2026-12-14T00:00:00"));
});

test("die Zeitumstellung verschiebt den Wochenanfang nicht", async () => {
  // In New York endet die Sommerzeit am 1.11.2026: die Woche danach beginnt trotzdem um 0 Uhr
  assert.equal(await ev((t) => addWeeks(t, 1), NY("2026-10-26T00:00:00-04:00")), NY("2026-11-02T00:00:00"));
  assert.equal(await ev((t) => addWeeks(t, -1), NY("2026-11-02T00:00:00")), NY("2026-10-26T00:00:00-04:00"));
});

test("Zeiträume: 4 Wochen und 3 Monate sind ganze Kalenderwochen bis zur laufenden, Alles ab der Woche des ersten Eintrags", async () => {
  assert.equal(await ev((n) => progFrom("4w", n), JETZT), NY("2026-11-16T00:00:00"));
  assert.equal(await ev((n) => progFrom("3m", n), JETZT), NY("2026-09-14T00:00:00-04:00"));
  assert.equal(await ev(([n, f]) => progFrom("alles", n, f), [JETZT, NY("2026-03-05T12:00:00")]), NY("2026-03-02T00:00:00"));
  assert.equal(await ev((n) => progFrom("alles", n, null), JETZT), NY("2026-12-07T00:00:00"), "ohne Daten nur die laufende Woche");
});

test("Gesamt: Trainings, Volumen ohne Aufwärmsätze und Minuten anderer Sport pro Woche", async () => {
  const d = {
    workouts: [
      tr("a", NY("2026-12-08T18:00:00"), [{ n: BANK, sets: [satz(200, 10, true), satz(100, 10), satz(100, 8)] }]), // 1800, Aufwärmsatz zählt nicht
      tr("b", NY("2026-12-01T18:00:00"), [{ n: BANK, sets: [satz(100, 5)] }]), // 500
      tr("c", NY("2026-11-24T18:00:00"), [{ n: BANK, sets: [satz(100, 4)] }]), // 400
      tr("d", NY("2026-11-25T18:00:00"), [{ n: "Klimmzug", sets: [satz("", 8)] }]), // 0, zählt aber als Training
      tr("alt", NY("2026-11-15T18:00:00"), [{ n: BANK, sets: [satz(100, 10)] }]) // Sonntag vor dem Zeitraum
    ],
    activities: [
      { id: "1", sport: "Tennis", date: "2026-12-10", min: "75" }, { id: "2", sport: "Golf", date: "2026-12-06", min: 120 },
      { id: "3", sport: "Tennis", date: "2026-12-05", min: 60 }, { id: "4", sport: "Laufen", date: "2026-11-15", min: 30 }, { id: "5", sport: "Tennis", date: "2026-11-20", min: 0 }
    ]
  };
  const T = await mit(d, (n) => progTotals("4w", n), JETZT);
  assert.equal(T.weeks.length, 4);
  assert.equal(T.k, 1);
  assert.deepEqual(T.weeks.map((w) => w.n), [0, 2, 1, 1]);
  assert.deepEqual(T.weeks.map((w) => w.vol), [0, 400, 500, 1800]);
  assert.deepEqual(T.weeks.map((w) => w.min), [0, 0, 180, 75]);
  assert.deepEqual(T.weeks[2].sports, { Tennis: 60, Golf: 120 });
  assert.deepEqual(T.tot, { n: 4, vol: 2700, min: 255, sports: { Tennis: 135, Golf: 120 } });
  // Schnitt über die drei abgeschlossenen Wochen, die laufende zählt nicht mit
  assert.equal(T.avg.n, 1); assert.equal(T.avg.vol, 300); assert.equal(T.avg.min, 60);
  assert.deepEqual(T.buckets.map((b) => b.cur), [false, false, false, true]);
});

test("Gesamt: 3 Monate sind 13 Wochen, ohne Daten ist alles 0", async () => {
  const T = await mit({}, (n) => progTotals("3m", n), JETZT);
  assert.equal(T.weeks.length, 13);
  assert.deepEqual(T.tot, { n: 0, vol: 0, min: 0, sports: {} });
  const A = await mit({}, (n) => progTotals("alles", n), JETZT);
  assert.equal(A.weeks.length, 1);
});

test("Gesamt: bei mehr als 26 Wochen fasst ein Balken mehrere Wochen als Schnitt pro Woche zusammen", async () => {
  // Ein Training mit 1000 lbs in jeder der 41 Wochen bis heute, in der ersten Woche zwei
  const ws = [];
  for (let i = 0; i <= 40; i++) ws.push(tr("w" + i, JETZT - i * 7 * TAG, [{ n: BANK, sets: [satz(100, 10)] }]));
  ws.push(tr("extra", JETZT - 40 * 7 * TAG + 3600e3, [{ n: BANK, sets: [satz(100, 10)] }]));
  const T = await mit({ workouts: ws }, (n) => progTotals("alles", n), JETZT);
  assert.equal(T.weeks.length, 41);
  assert.equal(T.k, 2);
  assert.equal(T.buckets.length, 21);
  assert.equal(T.buckets[0].weeks, 1, "die älteste Gruppe ist unvollständig und hat nur eine Woche");
  assert.equal(T.buckets[0].n, 2); assert.equal(T.buckets[0].vol, 2000);
  assert.equal(T.buckets[1].weeks, 2); assert.equal(T.buckets[1].n, 1); assert.equal(T.buckets[1].vol, 1000);
  assert.ok(T.buckets.every((b) => !b.cur), "mit Gruppen wird keine laufende Woche hervorgehoben");
  assert.equal(T.tot.n, 42);
});

test("je Übung: höchstes Gewicht, geschätztes 1RM (Epley) und Volumen je Training", async () => {
  const d = { workouts: [tr("a", JETZT - TAG, [{ n: BANK, sets: [satz(65, 10, true), satz(135, 10), satz(145, 5), satz(135, 8)] }])] };
  const s = await mit(d, (n) => progSeries(n), BANK);
  assert.equal(s.weighted, true);
  assert.equal(s.pts.length, 1);
  const p = s.pts[0];
  assert.equal(p.top, 145);
  assert.equal(Math.round(p.rm * 100) / 100, 180); // 135 × (1 + 10/30) = 180 > 145 × (1 + 5/30) = 169,2
  assert.equal(p.vol, 1350 + 725 + 1080);
  assert.equal(p.sets, 3);
  assert.deepEqual(s.keys, ["top", "rm", "vol"]);
});

test("je Übung: Aufwärmsätze und Sätze ohne Wiederholungen zählen weder im Verlauf noch bei Rekorden", async () => {
  const d = { workouts: [
    tr("a", JETZT - 3 * TAG, [{ n: BANK, sets: [satz(135, 10)] }]),
    tr("b", JETZT - TAG, [{ n: BANK, sets: [satz(225, 5, true), satz(300, ""), satz(300, 0), satz(130, 10)] }])
  ] };
  const s = await mit(d, (n) => progSeries(n), BANK);
  assert.deepEqual(s.pts.map((p) => [p.top, p.vol, p.sets]), [[135, 1350, 1], [130, 1300, 1]]);
  assert.deepEqual(s.pts[1].rec, []);
  assert.equal(s.best.top, 135);
  // Training nur mit Aufwärmsätzen: kein Punkt
  const w = await mit({ workouts: [tr("x", JETZT, [{ n: BANK, sets: [satz(135, 10, true)] }])] }, (n) => progSeries(n), BANK);
  assert.equal(w.pts.length, 0);
});

test("je Übung: das erste Training ist der Ausgangswert, Rekord nur bei echter Steigerung, je Kennzahl einzeln", async () => {
  const d = { workouts: [
    tr("1", JETZT - 30 * TAG, [{ n: BANK, sets: [satz(135, 10)] }]), // Ausgangswert: 135, 1RM 180, Volumen 1350
    tr("2", JETZT - 20 * TAG, [{ n: BANK, sets: [satz(135, 10)] }]), // gleich gut: kein Rekord
    tr("3", JETZT - 10 * TAG, [{ n: BANK, sets: [satz(140, 5)] }]), // nur Gewicht
    tr("4", JETZT - 5 * TAG, [{ n: BANK, sets: [satz(130, 10), satz(130, 10)] }]), // nur Volumen (2600)
    tr("5", JETZT - 1 * TAG, [{ n: BANK, sets: [satz(150, 8)] }]) // Gewicht und 1RM (190), Volumen 1200 nicht
  ] };
  const s = await mit(d, (n) => progSeries(n), BANK);
  assert.deepEqual(s.pts.map((p) => p.rec), [[], [], ["top"], ["vol"], ["top", "rm"]]);
  assert.deepEqual(s.best, { top: 150, rm: 150 * (1 + 8 / 30), vol: 2600 });
});

test("je Übung: Rekorde vergleichen mit der ganzen Geschichte, auch vor dem gewählten Zeitraum", async () => {
  const d = { workouts: [
    tr("alt", JETZT - 200 * TAG, [{ n: BANK, sets: [satz(200, 5)] }]),
    tr("neu1", JETZT - 10 * TAG, [{ n: BANK, sets: [satz(150, 5)] }]),
    tr("neu2", JETZT - 3 * TAG, [{ n: BANK, sets: [satz(160, 5)] }])
  ] };
  const r = await mit(d, (n) => progRecords(progFrom("4w", n)), JETZT);
  assert.deepEqual(r, [], "160 lbs ist mehr als vor 10 Tagen, aber weniger als vor 200 Tagen");
  const all = await mit(d, (n) => progSeries(n).pts.map((p) => p.rec), BANK);
  assert.deepEqual(all, [[], [], []]);
});

test("je Übung: Namen ohne Groß-/Kleinschreibung und doppelte Leerzeichen, doppelte Einträge im selben Training zusammen", async () => {
  const d = { workouts: [tr("a", JETZT - TAG, [{ n: "Bankdrücken  (Langhantel)", sets: [satz(100, 10)] }, { n: "bankdrücken (langhantel)", sets: [satz(110, 5)] }])] };
  const s = await mit(d, (n) => progSeries(n), BANK);
  assert.equal(s.pts.length, 1);
  assert.deepEqual([s.pts[0].top, s.pts[0].vol, s.pts[0].sets], [110, 1550, 2]);
});

test("je Übung ohne Gewicht: Verlauf und Rekorde nach Wiederholungen", async () => {
  const d = { workouts: [
    tr("1", JETZT - 9 * TAG, [{ n: "Klimmzug", sets: [satz("", 6), satz("", 5)] }]),
    tr("2", JETZT - 5 * TAG, [{ n: "Klimmzug", sets: [satz("", 6), satz("", 6)] }]),
    tr("3", JETZT - 1 * TAG, [{ n: "Klimmzug", sets: [satz("", 8), satz("", 3)] }])
  ] };
  const s = await mit(d, (n) => progSeries(n), "Klimmzug");
  assert.equal(s.weighted, false);
  assert.deepEqual(s.keys, ["reps", "repsTot"]);
  assert.deepEqual(s.pts.map((p) => [p.reps, p.repsTot]), [[6, 11], [6, 12], [8, 11]]);
  assert.deepEqual(s.pts.map((p) => p.rec), [[], ["repsTot"], ["reps"]]);
});

test("je Übung mit und ohne Gewicht gemischt: Trainings ohne Gewicht fehlen im Verlauf und werden gezählt", async () => {
  const d = { workouts: [
    tr("1", JETZT - 9 * TAG, [{ n: "Klimmzug", sets: [satz("", 8)] }]),
    tr("2", JETZT - 5 * TAG, [{ n: "Klimmzug", sets: [satz(10, 6)] }]),
    tr("3", JETZT - 1 * TAG, [{ n: "Klimmzug", sets: [satz(15, 5)] }])
  ] };
  const s = await mit(d, (n) => progSeries(n), "Klimmzug");
  assert.equal(s.weighted, true);
  assert.equal(s.skipped, 1);
  assert.deepEqual(s.pts.map((p) => p.top), [10, 15]);
  assert.deepEqual(s.pts.map((p) => p.rec), [[], ["top", "rm", "vol"]]);
});

test("Bestwerte im Verlauf stimmen mit den Rekorden im Profil (recBase) überein", async () => {
  const d = { workouts: [
    tr("1", JETZT - 9 * TAG, [{ n: BANK, sets: [satz(225, 3, true), satz(135, 10), satz(155, 3)] }]),
    tr("2", JETZT - 2 * TAG, [{ n: BANK, sets: [satz(150, 7), satz(100, 15)] }])
  ] };
  const [s, b] = await mit(d, (n) => [progSeries(n), recBase(n)], BANK);
  assert.equal(s.best.top, b.w);
  assert.equal(Math.round(s.best.rm * 1e6), Math.round(b.rm * 1e6));
});

// Angezeigt wird die Schreibweise aus dem jüngsten Training, gezählt wird jedes Training einmal
test("Übungsliste: zuletzt trainierte zuerst, Anzahl Trainings, Vorauswahl ist die häufigste Übung", async () => {
  const d = { workouts: [
    tr("1", JETZT - 9 * TAG, [{ n: BANK, sets: [satz(100, 5)] }, { n: "Squat (Langhantel)", sets: [satz(100, 5)] }]),
    tr("2", JETZT - 5 * TAG, [{ n: BANK, sets: [satz(100, 5)] }, { n: "bankdrücken (langhantel)", sets: [satz(100, 5)] }]),
    tr("3", JETZT - 1 * TAG, [{ n: "Face Pull", sets: [satz(40, 12)] }])
  ] };
  const [l, def] = await mit(d, () => [progExercises(), progDefaultEx()]);
  assert.deepEqual(l.map((o) => [o.n, o.count]), [["Face Pull", 1], [BANK, 2], ["Squat (Langhantel)", 1]]);
  assert.equal(def, "bankdrücken (langhantel)");
});

test("Suche: ohne Umlaute, Groß-/Kleinschreibung und in beliebiger Wortfolge", async () => {
  const m = (n, q) => ev(([a, b]) => progMatch(a, b), [n, q]);
  assert.equal(await m(BANK, "bankdrucken"), true);
  assert.equal(await m(BANK, "LANG bank"), true);
  assert.equal(await m(BANK, "  "), true);
  assert.equal(await m(BANK, "kurz"), false);
  assert.equal(await m("Überkopf-Trizepsstrecken (Kabelzug)", "uberkopf"), true);
});

test("Rekordliste: je Übung und Training zusammengefasst, nur ab Beginn des Zeitraums, neueste zuerst", async () => {
  const d = { workouts: [
    tr("1", JETZT - 60 * TAG, [{ n: BANK, sets: [satz(100, 10)] }, { n: "Squat (Langhantel)", sets: [satz(100, 10)] }]),
    tr("2", JETZT - 40 * TAG, [{ n: BANK, sets: [satz(110, 10)] }]), // Rekord, aber vor den 4 Wochen
    tr("3", JETZT - 6 * TAG, [{ n: "Squat (Langhantel)", sets: [satz(120, 10)] }]),
    tr("4", JETZT - 2 * TAG, [{ n: BANK, sets: [satz(115, 5)] }])
  ] };
  const r = await mit(d, (n) => { const x = progRecords(progFrom("4w", n)); return [x.map((e) => [e.n, e.keys, e.v]), recCount(x)]; }, JETZT);
  assert.deepEqual(r[0], [[BANK, ["top"], 115], ["Squat (Langhantel)", ["top", "rm", "vol"], 120]]);
  assert.equal(r[1], 4);
});

test("Achsen: runde Abstände", async () => {
  const st = (a) => ev(([s, n, i]) => niceStep(s, n, i), a);
  assert.equal(await st([30000, 3]), 10000);
  assert.equal(await st([7, 3]), 2.5);
  assert.equal(await st([3, 3, true]), 1);
  assert.equal(await st([0.6, 3, true]), 1);
  assert.equal(await st([7, 3, true]), 5);
});

test("Ansicht zeichnen ändert keine Daten: nichts wird gespeichert", async () => {
  const d = { workouts: [tr("1", JETZT - 9 * TAG, [{ n: BANK, sets: [satz(100, 5)] }]), tr("2", JETZT - 2 * TAG, [{ n: BANK, sets: [satz(110, 5)] }])], activities: [{ id: "a", sport: "Tennis", date: "2026-12-09", min: 60 }] };
  const r = await mit(d, () => {
    const before = JSON.stringify(S), ls = localStorage.getItem(KEY), orig = window.save; let saves = 0;
    window.save = () => { saves++; orig(); };
    try {
      for (const m of ["gesamt", "uebung"]) for (const rg of ["4w", "3m", "alles"]) { progMode = m; progRange = rg; progView(); }
      progPick = true; progView(); progPick = false; progCard();
    } finally { window.save = orig; }
    return [JSON.stringify(S) === before, localStorage.getItem(KEY) === ls, saves];
  });
  assert.deepEqual(r, [true, true, 0]);
});
