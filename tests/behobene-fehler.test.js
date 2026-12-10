// Regressionstests für die im Nachtlauf behobenen Fehler (siehe PRUEFBERICHT.md).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { openApp, LOGGED_IN } = require("./helfer/browser");
const { appMit, JETZT } = require("./helfer/daten");

const ICON = path.join(__dirname, "..", "icons", "icon-512.png");
const angemeldet = (p) => p.waitForFunction(() => typeof me !== "undefined" && me);

test("Fehler 1: Essens-Formular verliert beim Abhaken eines Supplements weder Eingaben noch sichtbare Fotos", async () => {
  const a = await openApp({ fake: LOGGED_IN, app: appMit(), clock: JETZT });
  const p = a.page;
  try {
    await angemeldet(p);
    await p.click("nav [data-tab=essen]"); await p.click("[data-meal-toggle]");
    await p.setInputFiles("#mPhoto", [ICON]);
    await p.fill("#mText", "Hähnchen mit Reis"); await p.fill("#mK", "650");
    await p.click("[data-supp=Kreatin]");
    assert.equal(await p.inputValue("#mText"), "Hähnchen mit Reis");
    assert.equal(await p.inputValue("#mK"), "650");
    assert.equal(await p.locator("#mPrev img").count(), 1, "das gewählte Foto bleibt sichtbar");
    // Foto entfernen geht weiterhin, danach wird ohne Foto gespeichert
    await p.click("[data-rm-photo='0']");
    await p.click("[data-supp=D3]");
    assert.equal(await p.locator("#mPrev img").count(), 0);
    await p.click("#mealForm button:not([type])");
    await p.waitForFunction(() => S.meals.length === 1);
    assert.deepEqual(await p.evaluate(() => [S.meals[0].text, S.meals[0].kcal, S.meals[0].imgs]), ["Hähnchen mit Reis", "650", undefined]);
    // Nach dem Speichern ist das nächste Formular leer
    await p.click("[data-meal-toggle]");
    assert.equal(await p.inputValue("#mText"), "");
    assert.deepEqual(a.errors, []);
  } finally { await a.close(); }
});

test("Fehler 2: App bleibt über Nacht offen, am Morgen gelten Datum und Essens-Tag von heute", async () => {
  const a = await openApp({ fake: LOGGED_IN, app: appMit(), clock: new Date("2026-12-10T23:58:00-05:00").getTime() });
  const p = a.page;
  try {
    await angemeldet(p);
    await p.click("nav [data-tab=essen]");
    assert.equal(await p.textContent("#view h2"), "Heute");
    await p.clock.runFor(8 * 3600e3);
    // Zurückkehren in die App zeichnet neu
    await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    assert.equal(await p.textContent("#today"), "Freitag, 11. Dezember");
    assert.equal(await p.textContent("#view h2"), "Heute");
    await p.click("[data-supp=Kreatin]");
    await p.click("[data-meal-toggle]"); await p.fill("#mText", "Frühstück"); await p.click("#mealForm button:not([type])");
    await p.waitForFunction(() => S.meals.length === 1);
    assert.equal(await p.evaluate(() => S.meals[0].date), "2026-12-11");
    assert.deepEqual(await p.evaluate(() => S.supps), { "2026-12-11": ["Kreatin"] });
    assert.deepEqual(a.errors, []);
  } finally { await a.close(); }
});

test("Fehler 2: ein bewusst gewählter anderer Tag im Essen bleibt nach Mitternacht stehen", async () => {
  const a = await openApp({ fake: LOGGED_IN, app: appMit(), clock: new Date("2026-12-10T23:58:00-05:00").getTime() });
  const p = a.page;
  try {
    await angemeldet(p);
    await p.click("nav [data-tab=essen]"); await p.click("[data-day='-1']");
    await p.clock.runFor(10 * 60e3);
    await p.click("nav [data-tab=start]"); await p.click("nav [data-tab=essen]");
    assert.equal(await p.textContent("#view h2"), "Mi., 9. Dez.");
    assert.equal(await p.textContent("#today"), "Freitag, 11. Dezember");
  } finally { await a.close(); }
});

test("Fehler 3: übernommener Tagesziel-Vorschlag zeigt bei \"bisher\" weiter die alten Ziele", async () => {
  const a = await openApp({ fake: LOGGED_IN, app: appMit(), clock: JETZT });
  const p = a.page;
  try {
    await angemeldet(p);
    await p.click("nav [data-tab=ki]"); await p.click("[data-coach-q]");
    await p.waitForSelector("[data-prop-ok]");
    const karte = p.locator(".prbox").nth(1);
    assert.match(await karte.textContent(), /3\.200 kcal und 150 g Eiweiß pro Tag \(bisher 3\.000 kcal, 130 g\)/);
    await karte.locator("[data-prop-ok]").click();
    assert.match(await p.locator(".prbox").nth(1).textContent(), /\(bisher 3\.000 kcal, 130 g\).*Übernommen/);
    assert.deepEqual(await p.evaluate(() => [S.goals.kcal, S.goals.p]), [3200, 150]);
  } finally { await a.close(); }
});
