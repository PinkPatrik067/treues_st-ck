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
