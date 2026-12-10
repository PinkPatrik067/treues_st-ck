// Rekord-Erkennung: schwerstes Gewicht, bester Satz (Gewicht × Wdh.), geschätztes 1RM (Epley) und Wiederholungen ohne Gewicht.
// Getestet werden die echten Funktionen recBase und markPRs aus index.html im Browser.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { openApp } = require("./helfer/browser");
const { satz } = require("./helfer/daten");

let app;
test.before(async () => { app = await openApp(); await app.page.waitForFunction(() => typeof markPRs === "function"); });
test.after(() => app.close());

const BANK = "Bankdrücken (Langhantel)";
const training = (name, sets, start = 1) => ({ id: "t" + start, name: "A-Day", start, dur: 60, ex: [{ n: name, sets }] });
// Verlauf setzen und für die aktuellen Sätze die Rekorde berechnen
const pruefe = (verlauf, name, saetze) => app.page.evaluate(([v, n, s]) => { S.workouts = v; return markPRs(n, s); }, [verlauf, name, saetze]);
const basis = (verlauf, name) => app.page.evaluate(([v, n]) => { S.workouts = v; return recBase(n); }, [verlauf, name]);
const HIST = [training(BANK, [satz(65, 10, true), satz(135, 10), satz(135, 8)])]; // bestes: 135 lbs, Satz 1350, 1RM 180

test("ohne Verlauf gibt es keine Rekorde (erstes Training einer Übung)", async () => {
  assert.deepEqual(await pruefe([], BANK, [satz(135, 10)]), [[]]);
});

test("schwereres Gewicht ist ein Gewichts-Rekord", async () => {
  // 140 × 5: Satz 700 < 1350, 1RM 163,3 < 180
  assert.deepEqual(await pruefe(HIST, BANK, [satz(140, 5)]), [["Gewicht"]]);
});

test("mehr Gewicht × Wiederholungen ist ein Rekord für den besten Satz", async () => {
  // 130 × 11 = 1430 > 1350, 1RM 177,7 < 180, Gewicht 130 < 135
  assert.deepEqual(await pruefe(HIST, BANK, [satz(130, 11)]), [["bester Satz"]]);
});

test("höheres geschätztes 1RM allein ist ein 1RM-Rekord", async () => {
  const v = [training(BANK, [satz(135, 10), satz(155, 3)])]; // schwerstes 155, Satz 1350, 1RM 180
  // 150 × 7: 1RM 185 > 180, Satz 1050, Gewicht 150 < 155
  assert.deepEqual(await pruefe(v, BANK, [satz(150, 7)]), [["1RM"]]);
});

test("ein Satz kann alle drei Gewichts-Rekorde auf einmal brechen", async () => {
  assert.deepEqual(await pruefe(HIST, BANK, [satz(145, 10)]), [["Gewicht", "bester Satz", "1RM"]]);
});

test("gleich gut ist kein Rekord", async () => {
  assert.deepEqual(await pruefe(HIST, BANK, [satz(135, 10)]), [[]]);
});

test("Aufwärmsätze zählen weder im Verlauf noch im aktuellen Training", async () => {
  const v = [training(BANK, [satz(225, 5, true), satz(135, 10)])];
  assert.equal((await basis(v, BANK)).w, 135);
  assert.deepEqual(await pruefe(v, BANK, [satz(150, 5, true), satz(150, 5)]), [[], ["Gewicht"]]);
});

test("nicht abgehakte Sätze und Sätze ohne Wiederholungen zählen nicht", async () => {
  const offen = Object.assign(satz(200, 10), { done: false });
  assert.deepEqual(await pruefe(HIST, BANK, [offen, satz(200, ""), satz(200, 0)]), [[], [], []]);
});

test("innerhalb eines Trainings zählt der Rekord nur beim ersten Satz, der ihn bricht", async () => {
  assert.deepEqual(await pruefe(HIST, BANK, [satz(145, 10), satz(145, 10)]), [["Gewicht", "bester Satz", "1RM"], []]);
  assert.deepEqual(await pruefe(HIST, BANK, [satz(140, 10), satz(145, 10)]), [["Gewicht", "bester Satz", "1RM"], ["Gewicht", "bester Satz", "1RM"]]);
});

test("Wiederholungs-Rekord bei Übungen ohne Gewicht", async () => {
  const v = [training("Klimmzug", [satz("", 8), satz("", 6)])];
  assert.deepEqual(await pruefe(v, "Klimmzug", [satz("", 9)]), [["Wiederholungen"]]);
  assert.deepEqual(await pruefe(v, "Klimmzug", [satz("", 8)]), [[]]);
  assert.deepEqual(await pruefe(v, "Klimmzug", [satz("", 9), satz("", 10), satz("", 9)]), [["Wiederholungen"], ["Wiederholungen"], []]);
});

test("kein Wiederholungs-Rekord, wenn die Übung früher mit Gewicht gemacht wurde", async () => {
  assert.deepEqual(await pruefe(HIST, BANK, [satz("", 30)]), [[]]);
});

test("Dezimalzahlen mit Komma und Punkt", async () => {
  assert.deepEqual(await pruefe(HIST, BANK, [satz("137,5", 10)]), [["Gewicht", "bester Satz", "1RM"]]);
  assert.deepEqual(await pruefe(HIST, BANK, [satz("135.5", 1)]), [["Gewicht"]]);
});

test("Übungsnamen werden ohne Groß-/Kleinschreibung und doppelte Leerzeichen verglichen", async () => {
  const v = [training("Bankdrücken  (Langhantel)", [satz(135, 10)])];
  assert.deepEqual(await pruefe(v, "bankdrücken (langhantel)", [satz(140, 5)]), [["Gewicht"]]);
});

test("recBase liefert die Bestwerte über alle Trainings", async () => {
  const v = [training(BANK, [satz(135, 10)], 1), training(BANK, [satz(155, 3), satz(100, 15)], 2)];
  const b = await basis(v, BANK);
  assert.equal(b.w, 155);
  assert.equal(b.vol, 1500);
  assert.deepEqual([b.volSet.w, b.volSet.r], ["100", "15"]);
  assert.equal(Math.round(b.rm * 10) / 10, 180); // 135 × (1 + 10/30)
  assert.equal(b.reps, 15);
  assert.equal(b.n, 3);
});

test("1RM-Formel nach Epley", async () => {
  assert.equal(await app.page.evaluate(() => e1rm(100, 10)), 100 * (1 + 10 / 30));
  assert.equal(await app.page.evaluate(() => e1rm(200, 1)), 200 * (1 + 1 / 30));
});
