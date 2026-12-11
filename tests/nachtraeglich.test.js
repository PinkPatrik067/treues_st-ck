// Tests für die nachträglich umgesetzten Punkte aus dem Abschnitt "Offen" des Prüfberichts.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { openApp, LOGGED_IN } = require("./helfer/browser");
const { appMit, JETZT } = require("./helfer/daten");

const angemeldet = (p) => p.waitForFunction(() => typeof me !== "undefined" && me);

test("Punkt 15: Training beenden fragt nach, Abbrechen lässt das Training weiterlaufen", async () => {
  const a = await openApp({ fake: LOGGED_IN, app: appMit(), clock: JETZT });
  const p = a.page;
  try {
    await angemeldet(p);
    await p.click("[data-start=A]");
    await p.locator(".ex").nth(0).locator("[data-chk]").nth(1).click();
    await p.click("#wFinish");
    assert.equal(await p.isVisible("#confirm.on"), true);
    assert.equal(await p.textContent("#confirmText"), "Training beenden?");
    assert.equal(await p.textContent("#confirmYes"), "Beenden");
    assert.equal(await p.textContent("#confirmNo"), "Abbrechen");
    // Abbrechen: nichts gespeichert, keine Animation, Training läuft weiter
    await p.click("#confirmNo");
    assert.equal(await p.isVisible("#confirm.on"), false);
    assert.equal(await p.isVisible("#party.on"), false);
    assert.equal(await p.isVisible("#workout.on"), true);
    assert.equal(await p.evaluate(() => S.workouts.length), 1);
    assert.notEqual(await p.evaluate(() => S.active), null);
    // Beenden: jetzt erst speichern und feiern
    await p.click("#wFinish"); await p.click("#confirmYes");
    await p.waitForSelector("#party.on");
    assert.equal(await p.evaluate(() => S.workouts.length), 2);
    assert.equal(await p.evaluate(() => S.active), null);
    // Die übrigen Dialoge behalten ihren Knopf "Ja"
    await p.clock.runFor(7000);
    await p.click("[data-del-w]");
    assert.equal(await p.textContent("#confirmYes"), "Ja");
    assert.deepEqual(a.errors, []);
  } finally { await a.close(); }
});

test("Punkt 15: ohne abgehakten Satz kommt keine Rückfrage, sondern der Hinweis", async () => {
  const a = await openApp({ fake: LOGGED_IN, app: appMit(), clock: JETZT });
  const p = a.page;
  try {
    await angemeldet(p);
    await p.click("[data-start=B]"); await p.click("#wFinish");
    assert.equal(await p.isVisible("#confirm.on"), false);
    assert.match(await p.textContent("#toast"), /mindestens einen Satz/);
  } finally { await a.close(); }
});

test("Punkt 18: \"Modelle vergleichen (Test)\" ist entfernt, Schätzen und Speichern gehen weiter", async () => {
  const a = await openApp({ fake: LOGGED_IN, app: appMit(), clock: JETZT });
  const p = a.page;
  try {
    await angemeldet(p);
    await p.click("nav [data-tab=essen]"); await p.click("[data-meal-toggle]");
    assert.equal(await p.locator("[data-cmp], #cmpOut").count(), 0);
    assert.doesNotMatch(await p.textContent("#mealForm"), /Modelle vergleichen/);
    assert.equal(await p.evaluate(() => typeof compareModels), "undefined");
    await p.fill("#mText", "Hähnchen mit Reis"); await p.click("[data-est]");
    await p.waitForFunction(() => document.querySelector("#mK").value === "650");
    // Nur eine Anfrage an die KI, mit dem stärksten Modell
    assert.deepEqual(await p.evaluate(() => window.__kiLog.map((b) => b.tier)), ["best"]);
    await p.click("#mealForm button:not([type])");
    await p.waitForFunction(() => S.meals.length === 1);
    assert.deepEqual(a.errors, []);
  } finally { await a.close(); }
});

// Ein Squat-Training mit nur einem abgehakten Arbeitssatz pro Zeile, um die Zuordnung zu prüfen
const squatMit = (sets) => appMit({ workouts: [{ id: "alt", name: "A-Day", start: JETZT - 2 * 864e5, dur: 3600, prs: [], ex: [{ n: "Squat (Langhantel)", sets }] }] });
const s = (w, r, warm) => ({ w: String(w), r: String(r), warm: !!warm, done: true });
async function squatVorher(p) {
  await p.click("[data-start=A]");
  const ex = p.locator(".ex").nth(0);
  return { ex, vorher: await ex.locator(".prev").allTextContents() };
}

test("Punkt 12: Vorher ohne Aufwärmsatz beim letzten Mal: Arbeitssätze rücken nicht in die Aufwärmzeile", async () => {
  // Letztes Mal den Aufwärmsatz nicht abgehakt: gespeichert sind nur drei Arbeitssätze
  const a = await openApp({ fake: LOGGED_IN, app: squatMit([s(185, 10), s(185, 9), s(185, 8)]), clock: JETZT });
  const p = a.page;
  try {
    await angemeldet(p);
    const { ex, vorher } = await squatVorher(p);
    assert.deepEqual(vorher, ["–", "185 lbs × 10", "185 lbs × 9", "185 lbs × 8"]);
    assert.equal(await ex.locator("input[data-f=w]").nth(0).getAttribute("placeholder"), "");
    assert.equal(await ex.locator("input[data-f=w]").nth(1).getAttribute("placeholder"), "185");
    // Leerer Aufwärmsatz abgehakt: keine Werte aus einem Arbeitssatz
    await ex.locator("[data-chk]").nth(0).click();
    assert.deepEqual(await p.evaluate(() => [S.active.ex[0].sets[0].w, S.active.ex[0].sets[0].r]), ["", ""]);
    // Leerer Arbeitssatz 1 übernimmt den ersten Arbeitssatz von vorher
    await ex.locator("[data-chk]").nth(1).click();
    assert.deepEqual(await p.evaluate(() => [S.active.ex[0].sets[1].w, S.active.ex[0].sets[1].r]), ["185", "10"]);
    assert.deepEqual(a.errors, []);
  } finally { await a.close(); }
});

test("Punkt 12: Vorher nach Satzart, auch mit mehreren Aufwärmsätzen und zusätzlichen Sätzen", async () => {
  // Letztes Mal: zwei Aufwärmsätze, zwei Arbeitssätze
  const a = await openApp({ fake: LOGGED_IN, app: squatMit([s(45, 10, true), s(95, 5, true), s(185, 10), s(185, 9)]), clock: JETZT });
  const p = a.page;
  try {
    await angemeldet(p);
    const { ex, vorher } = await squatVorher(p);
    // Heute: ein Aufwärmsatz, drei Arbeitssätze. Der dritte Arbeitssatz hat kein Gegenstück.
    assert.deepEqual(vorher, ["45 lbs × 10", "185 lbs × 10", "185 lbs × 9", "–"]);
    await ex.locator("[data-chk]").nth(3).click();
    assert.deepEqual(await p.evaluate(() => [S.active.ex[0].sets[3].w, S.active.ex[0].sets[3].r]), ["", ""]);
    // Ein zusätzlicher Satz ist ein Arbeitssatz ohne Gegenstück
    await ex.locator("[data-add]").click();
    assert.equal(await p.locator(".ex").nth(0).locator(".prev").nth(4).textContent(), "–");
    // Abgehakter Aufwärmsatz übernimmt den Aufwärmsatz von vorher
    await p.locator(".ex").nth(0).locator("[data-chk]").nth(0).click();
    assert.deepEqual(await p.evaluate(() => [S.active.ex[0].sets[0].w, S.active.ex[0].sets[0].r]), ["45", "10"]);
    assert.deepEqual(a.errors, []);
  } finally { await a.close(); }
});

test("Punkt 2: \"Alle Einträge löschen\" nennt genau, was gelöscht wird, und behält Tagesziele und Coach-Zielgewichte", async () => {
  const app = appMit({
    activities: [{ id: "a1", sport: "Tennis", date: "2026-12-09", min: 60, note: "" }],
    meals: [{ id: "m1", date: "2026-12-10", text: "Müsli", kcal: "500", p: "20", c: "80", f: "10" }],
    supps: { "2026-12-10": ["Kreatin"] },
    goals: { kcal: 3300, p: 135, w: "165", wu: "lbs", h: "180", age: "17" },
    targets: { "bankdrücken (langhantel)": { n: "Bankdrücken (Langhantel)", w: 140, r: 8, date: "2026-12-09" } },
    partyImg: "data:image/jpeg;base64,AAAA"
  });
  const a = await openApp({ fake: LOGGED_IN, app, clock: JETZT });
  const p = a.page;
  try {
    await angemeldet(p);
    await p.click("nav [data-tab=profil]"); await p.click("[data-wipe]");
    assert.equal(await p.textContent("#confirmText"), "Wirklich alle Trainings, Aktivitäten, Mahlzeiten und abgehakten Supplements löschen?");
    // Abbrechen ändert nichts
    await p.click("#confirmNo");
    assert.equal(await p.evaluate(() => S.workouts.length), 1);
    await p.click("[data-wipe]"); await p.click("#confirmYes");
    const st = await p.evaluate(() => S);
    assert.deepEqual([st.workouts, st.activities, st.meals, st.supps, st.active], [[], [], [], undefined, null]);
    assert.deepEqual(st.goals, app.goals);
    assert.deepEqual(st.targets, app.targets);
    assert.deepEqual([st.unit, st.owner, st.partyImg], ["lbs", "nutzer-1", "data:image/jpeg;base64,AAAA"]);
    // Sichtbar: Ziele im Profil, Coach-Ziel beim nächsten Training
    assert.equal(await p.inputValue("#gK"), "3300");
    assert.equal(await p.inputValue("#gP"), "135");
    await p.click("nav [data-tab=training]"); await p.click("[data-start=A]");
    assert.match(await p.locator(".ex").nth(1).textContent(), /Ziel vom Coach: 140 lbs × 8/);
    // Und online gesichert
    await p.clock.runFor(2000);
    await p.waitForFunction(() => { const r = JSON.parse(localStorage.getItem("__fake_sb")).rows["nutzer-1"]; return r && r.core.workouts.length === 0 && r.core.goals && r.core.goals.kcal === 3300; });
    assert.deepEqual(a.errors, []);
  } finally { await a.close(); }
});
