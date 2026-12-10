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
