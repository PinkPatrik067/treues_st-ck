// Gesamtgewicht pro Training: Summe aus Gewicht × Wiederholungen über alle Arbeitssätze, Aufwärmsätze zählen nicht.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { openApp, LOGGED_IN } = require("./helfer/browser");
const { satz, appMit, JETZT, TAG } = require("./helfer/daten");

let app;
test.before(async () => { app = await openApp(); await app.page.waitForFunction(() => typeof volume === "function"); });
test.after(() => app.close());
const vol = (ex) => app.page.evaluate((e) => volume({ ex: e }), ex);

test("Summe aus Gewicht × Wiederholungen über alle Übungen", async () => {
  assert.equal(await vol([{ n: "A", sets: [satz(100, 10), satz(100, 8)] }, { n: "B", sets: [satz(50, 12)] }]), 1000 + 800 + 600);
});

test("Aufwärmsätze zählen nicht", async () => {
  assert.equal(await vol([{ n: "A", sets: [satz(45, 10, true), satz(135, 5)] }]), 675);
});

test("Übungen ohne Gewicht und leere Felder zählen 0", async () => {
  assert.equal(await vol([{ n: "Plank", sets: [satz("", 3)] }, { n: "A", sets: [satz(100, ""), satz("", "")] }]), 0);
});

test("Dezimalzahlen mit Komma oder Punkt (auch aus Hevy)", async () => {
  assert.equal(await vol([{ n: "A", sets: [satz("22,5", 10), satz("125.5", 8)] }]), 225 + 1004);
});

test("leeres Training ergibt 0", async () => {
  assert.equal(await vol([]), 0);
});

test("Anzeige: Verlauf, 7-Tage-Summe, Profil und KI-Überblick in lbs", async () => {
  const alt = { id: "alt", name: "B-Day", start: JETZT - 10 * TAG, dur: 1800, ex: [{ n: "Face Pull", sets: [satz(40, 15)] }] };
  const b = await openApp({ fake: LOGGED_IN, app: appMit({ workouts: [appMit().workouts[0], alt] }), clock: JETZT });
  try {
    await b.page.waitForFunction(() => typeof me !== "undefined" && me);
    await b.page.click("nav [data-tab=start]");
    const stats = await b.page.locator(".stats").first().textContent();
    assert.match(stats, /11\.200lbs bewegt/); // nur die letzten 7 Tage: 185×(10+9+8+8) + 135×(10+9+8+8)
    assert.match(await b.page.locator(".card").first().textContent(), /11\.200lbs insgesamt/);
    await b.page.click("nav [data-tab=profil]");
    assert.match(await b.page.locator(".stats").first().textContent(), /11\.800lbs bewegt/); // + 40 × 15
    await b.page.click("nav [data-tab=ki]"); await b.page.click("[data-range=monat]");
    assert.match(await b.page.locator(".stats").first().textContent(), /11\.800lbs bewegt/);
    assert.deepEqual(b.errors, []);
  } finally { await b.close(); }
});
