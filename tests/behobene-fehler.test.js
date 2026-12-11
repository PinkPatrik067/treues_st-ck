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

// Zählt, wie oft eine Funktion der App in fünf Sekunden Testzeit aufgerufen wird, und teilt durch fünf
async function aufrufeProSekunde(p, name) {
  await p.evaluate((n) => { window.__z = 0; const o = window[n]; window[n] = function () { window.__z++; return o.apply(this, arguments); }; }, name);
  await p.clock.runFor(5000);
  return p.evaluate(() => window.__z / 5);
}

test("Fehler 4: Pausentimer läuft nur einmal, auch wenn während der Pause weitere Sätze abgehakt werden", async () => {
  const a = await openApp({ fake: LOGGED_IN, app: appMit(), clock: JETZT });
  const p = a.page;
  try {
    await angemeldet(p);
    await p.click("[data-start=A]");
    const ex = p.locator(".ex").nth(0);
    for (const i of [1, 2, 3]) await ex.locator("[data-chk]").nth(i).click();
    const n = await aufrufeProSekunde(p, "restTick");
    assert.ok(n <= 4.4, n + " Aufrufe pro Sekunde statt 4 (alle 250 ms)");
    await p.clock.runFor(90000);
    assert.match(await p.textContent("#restLabel"), /Pause vorbei/);
  } finally { await a.close(); }
});

test("Fehler 4: Trainingsuhr läuft nur einmal, wenn ein laufendes Training beim Start doppelt geöffnet wird", async () => {
  const active = { name: "A-Day", start: JETZT - 600e3, ex: [{ n: "Squat (Langhantel)", note: "", reps: "", rest: 90, sets: [{ w: "", r: "", done: false, warm: false }] }] };
  const lokal = appMit({ active, ts: JETZT - 5000 });
  const online = Object.assign({}, lokal, { ts: JETZT - 1000 }); delete online.meals;
  const fake = Object.assign({}, LOGGED_IN, { rows: { "nutzer-1": { user_id: "nutzer-1", core: online, meals: [], img: "", ts: JETZT - 1000 } } });
  const a = await openApp({ fake, app: lokal, clock: JETZT });
  const p = a.page;
  try {
    await angemeldet(p);
    await p.waitForSelector("#workout.on");
    await p.waitForFunction(() => cloudState === "ok");
    const n = await aufrufeProSekunde(p, "tick");
    assert.ok(n <= 1.2, n + " Aufrufe pro Sekunde statt 1");
    assert.match(await p.textContent("#wTime"), /^10:0\d$/);
  } finally { await a.close(); }
});

test("Fehler 5: Meldung nach dem Hevy-Import in der Einzahl", async () => {
  const a = await openApp({ fake: LOGGED_IN, app: appMit(), clock: JETZT });
  const p = a.page;
  try {
    await angemeldet(p);
    await p.click("nav [data-tab=profil]");
    await p.setInputFiles("#csv", path.join(__dirname, "daten", "hevy-ein-training.csv"));
    await p.waitForFunction(() => /Hevy/.test(document.querySelector("#toast").textContent));
    assert.equal(await p.textContent("#toast"), "1 Training aus Hevy übernommen.");
  } finally { await a.close(); }
});
