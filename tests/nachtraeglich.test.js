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
