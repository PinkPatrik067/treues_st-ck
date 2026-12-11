// Durchlauf aller Bereiche im iPhone-Format (390 x 844) mit simuliertem Supabase und simulierter KI.
// Bildschirmfotos landen in test-results/durchlauf (oder im Ordner aus BILDER).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { openApp, LOGGED_IN } = require("./helfer/browser");
const { JETZT, appMit } = require("./helfer/daten");

const BILDER = process.env.BILDER || path.join(__dirname, "..", "test-results", "durchlauf");
fs.mkdirSync(BILDER, { recursive: true });
const foto = (page, name) => page.screenshot({ path: path.join(BILDER, name + ".png") });
const angemeldet = (p) => p.waitForFunction(() => typeof me !== "undefined" && me && !document.querySelector("#login").classList.contains("on"));
// Die Testuhr läuft weiter, daher darf die Anzeige eine Sekunde abweichen
const sek = (t) => { const [m, x] = t.split(":").map(Number); return m * 60 + x; };
const etwa = async (p, sel, soll) => { const ist = sek(await p.textContent(sel)); assert.ok(Math.abs(ist - soll) <= 1, sel + ": " + ist + " statt " + soll); };
const ICON = path.join(__dirname, "..", "icons", "icon-512.png");

test("Login: falsches Passwort, dann Anmelden", async () => {
  const a = await openApp({ fake: { accounts: { "test@example.org": "geheim1234" }, userId: "nutzer-1" } });
  const p = a.page;
  try {
    await p.waitForSelector("#login.on");
    await foto(p, "01-login");
    await p.fill("#lMail", "test@example.org"); await p.fill("#lPass", "kurz");
    await p.click("#lIn"); // das Formular selbst verhindert zu kurze Passwörter
    assert.equal(await p.$eval("#lPass", (el) => el.validity.valid), false);
    await p.fill("#lPass", "falsch12345"); await p.click("#lIn");
    await p.waitForFunction(() => /stimmt nicht/.test(document.querySelector("#loginMsg").textContent));
    await foto(p, "02-login-falsch");
    await p.fill("#lPass", "geheim1234"); await p.click("#lIn");
    await angemeldet(p);
    // Nach dem Anmelden wird der Stand online gesichert
    await p.waitForFunction(() => JSON.parse(localStorage.getItem("__fake_sb")).upserts >= 1);
    // Neu laden: Sitzung bleibt, kein Login mehr
    await p.reload(); await p.waitForTimeout(300);
    assert.equal(await p.isVisible("#login.on"), false);
    // Neues Konto: Hinweis auf Bestätigungs-Mail
    await p.click("nav [data-tab=profil]"); await p.click("[data-logout]"); await p.click("#confirmYes");
    await p.waitForSelector("#login.on");
    await p.fill("#lMail", "neu@example.org"); await p.fill("#lPass", "neuespasswort"); await p.click("#lNew");
    await p.waitForFunction(() => /E-Mail geschickt/.test(document.querySelector("#loginMsg").textContent));
    assert.deepEqual(a.errors, []); assert.deepEqual(a.external, []);
  } finally { await a.close(); }
});

test("Training: starten, Sätze, Pausentimer, Rekord, beenden mit Abschluss-Animation", async () => {
  const a = await openApp({ fake: LOGGED_IN, app: appMit(), clock: JETZT });
  const p = a.page;
  try {
    await angemeldet(p);
    await p.click("[data-start=A]");
    await p.waitForSelector("#workout.on");
    assert.equal(await p.textContent("#wName"), "A-Day");
    // Squat: Aufwärmsatz W, dann Satz 1 mit Vorher-Werten
    const squat = p.locator(".ex").nth(0);
    assert.equal(await squat.locator(".no").nth(0).textContent(), "W");
    assert.match(await squat.locator(".prev").nth(1).textContent(), /185 lbs × 10/);
    await foto(p, "03-training-laeuft");
    // Satz abhaken ohne Eingabe übernimmt die Werte von vorher und startet die Pause
    await squat.locator("[data-chk]").nth(1).click();
    assert.equal(await squat.locator("input[data-f=w]").nth(1).inputValue(), "185");
    await p.waitForSelector("#rest.on");
    await etwa(p, "#restTime", 90);
    await p.click("[data-rest='15']"); await p.clock.runFor(300);
    await etwa(p, "#restTime", 105);
    await p.click("[data-rest='-15']"); await p.clock.runFor(300);
    await etwa(p, "#restTime", 90);
    await foto(p, "04-pausentimer");
    await p.clock.runFor(91000);
    await p.waitForSelector("#rest.done");
    assert.match(await p.textContent("#restLabel"), /Pause vorbei/);
    await foto(p, "05-pause-vorbei");
    await p.clock.runFor(6500);
    assert.equal(await p.isVisible("#rest.on"), false, "Pausenleiste verschwindet 6 s nach dem Ende");
    // Bankdrücken: 145 x 10 ist ein neuer Rekord (Gewicht, bester Satz, 1RM)
    const bank = p.locator(".ex").nth(1);
    await bank.locator("input[data-f=w]").nth(1).fill("145");
    await bank.locator("input[data-f=r]").nth(1).fill("10");
    await bank.locator("[data-chk]").nth(1).click();
    assert.match(await bank.locator(".pr").first().textContent(), /Gewicht, bester Satz, 1RM/);
    await p.click("[data-rest=skip]");
    assert.equal(await p.isVisible("#rest.on"), false);
    // Plank: Wiederholungs-Rekord ohne Gewicht
    const plank = p.locator(".ex").nth(5);
    await plank.locator("input[data-f=r]").nth(0).fill("3");
    await plank.locator("[data-chk]").nth(0).click();
    assert.match(await plank.locator(".pr").first().textContent(), /Wiederholungen/);
    await bank.scrollIntoViewIfNeeded(); await foto(p, "06-rekord");
    // Beenden: Abschluss-Animation mit Gesamtgewicht und Rekorden
    await p.clock.runFor(10 * 60000);
    await p.click("#wFinish");
    assert.equal(await p.textContent("#confirmText"), "Training beenden?");
    await foto(p, "07a-beenden-dialog");
    await p.click("#confirmYes");
    await p.waitForSelector("#party.on");
    await p.clock.runFor(1200);
    const note = await p.textContent("#partyNote");
    assert.match(note, /3\.300 lbs insgesamt/); // 185*10 + 145*10, Plank ohne Gewicht zählt 0
    assert.match(note, /2 neue Rekorde/);
    await foto(p, "07-abschluss");
    await p.clock.runFor(6000);
    assert.equal(await p.isVisible("#party.on"), false);
    assert.match(await p.textContent("#toast"), /Training gespeichert/);
    const saved = await p.evaluate(() => S.workouts[S.workouts.length - 1]);
    assert.equal(saved.ex.length, 3);
    assert.equal(saved.prs.length, 2);
    assert.equal(Math.round(saved.dur / 60), 12);
    await foto(p, "08-start-nach-training");
    assert.deepEqual(a.errors, []); assert.deepEqual(a.external, []);
  } finally { await a.close(); }
});

test("Training verwerfen und Pause mit Weiter überspringen", async () => {
  const a = await openApp({ fake: LOGGED_IN, app: appMit(), clock: JETZT });
  const p = a.page;
  try {
    await angemeldet(p);
    await p.click("[data-start=B]"); await p.waitForSelector("#workout.on");
    await p.locator(".ex").nth(0).locator("[data-chk]").nth(1).click();
    await p.waitForSelector("#rest.on");
    await p.click("#wDiscard"); await p.click("#confirmYes");
    assert.equal(await p.isVisible("#workout.on"), false);
    assert.equal(await p.isVisible("#rest.on"), false);
    assert.equal(await p.evaluate(() => S.active), null);
    assert.equal(await p.evaluate(() => S.workouts.length), 1);
    // Beenden ohne abgehakten Satz geht nicht
    await p.click("[data-start=C]"); await p.click("#wFinish");
    assert.match(await p.textContent("#toast"), /mindestens einen Satz/);
    assert.equal(await p.isVisible("#workout.on"), true);
    assert.deepEqual(a.errors, []);
  } finally { await a.close(); }
});

test("Andere Aktivität eintragen", async () => {
  const a = await openApp({ fake: LOGGED_IN, app: appMit(), clock: JETZT });
  const p = a.page;
  try {
    await angemeldet(p);
    await p.click("[data-act-toggle]");
    await p.selectOption("#aSport", "Tennis");
    await p.fill("#aMin", "75"); await p.fill("#aNote", "Doppel");
    await foto(p, "09-aktivitaet");
    await p.click("#actForm button:not([type])");
    assert.match(await p.textContent("#toast"), /Aktivität gespeichert/);
    assert.match(await p.textContent("#view"), /Tennis/);
    assert.match(await p.textContent(".stats"), /75/);
    const akt = await p.evaluate(() => S.activities[0]);
    assert.equal(akt.date, "2026-12-10"); assert.equal(akt.min, 75); assert.equal(akt.note, "Doppel");
    await foto(p, "10-start-mit-aktivitaet");
    assert.deepEqual(a.errors, []);
  } finally { await a.close(); }
});

test("Essen mit Foto, KI-Schätzung und Supplements", async () => {
  const a = await openApp({ fake: LOGGED_IN, app: appMit(), clock: JETZT });
  const p = a.page;
  try {
    await angemeldet(p);
    await p.click("nav [data-tab=essen]");
    await p.click("[data-supp=Kreatin]"); await p.click("[data-supp='D3']");
    assert.equal(await p.getAttribute("[data-supp=Kreatin]", "aria-pressed"), "true");
    assert.match(await p.textContent("#view .card .row"), /2 von 4/);
    await p.click("[data-meal-toggle]");
    await p.setInputFiles("#mPhoto", [ICON, ICON]);
    assert.equal(await p.locator("#mPrev img").count(), 2);
    await p.fill("#mText", "Hähnchen mit Reis");
    await p.click("[data-est]");
    await p.waitForFunction(() => document.querySelector("#mK") && document.querySelector("#mK").value === "650");
    assert.equal(await p.inputValue("#mP"), "48");
    const ki = await p.evaluate(() => window.__kiLog[window.__kiLog.length - 1]);
    assert.equal(ki.tier, "best");
    assert.equal(ki.messages[0].content.filter((b) => b.type === "image").length, 2, "beide Fotos gehen an die KI");
    await foto(p, "11-essen-formular");
    await p.click("#mealForm button:not([type])");
    await p.waitForSelector("#view .meal-imgs img");
    const meal = await p.evaluate(() => S.meals[0]);
    assert.equal(meal.kcal, "650"); assert.equal(meal.imgs.length, 2); assert.equal(meal.date, "2026-12-10");
    assert.match(await p.textContent(".stats"), /650/);
    // Supplements: an einem anderen Tag nicht abgehakt
    await p.click("[data-day='-1']");
    assert.equal(await p.getAttribute("[data-supp=Kreatin]", "aria-pressed"), "false");
    await p.click("[data-day='1']");
    await foto(p, "12-essen-tag");
    // Gespeicherte Mahlzeit neu schätzen
    await p.click("[data-re-m]");
    await p.waitForFunction(() => /Geschätzt: 650 kcal/.test(document.querySelector("#toast").textContent));
    assert.equal(await p.evaluate(() => S.meals[0].est), true);
    assert.deepEqual(a.errors, []);
  } finally { await a.close(); }
});

test("KI-Tab: Überblick und Coach mit Werkzeugen und Vorschlägen", async () => {
  const a = await openApp({ fake: LOGGED_IN, app: appMit({ meals: [{ id: "m1", date: "2026-12-10", text: "Müsli", kcal: "500", p: "20", c: "80", f: "10" }] }), clock: JETZT });
  const p = a.page;
  try {
    await angemeldet(p);
    await p.click("nav [data-tab=ki]");
    await p.click("[data-range=woche]");
    assert.match(await p.textContent(".stats"), /11\.200/);
    await p.click("[data-ai]");
    await p.waitForSelector("#ai-woche");
    await p.waitForFunction(() => /Simulierter Überblick/.test(document.querySelector("#ai-woche").textContent));
    const ueb = await p.evaluate(() => window.__kiLog[0].messages[0].content);
    assert.match(ueb, /KRAFTTRAINING \(1\)/); assert.match(ueb, /Müsli/);
    await p.click("[data-coach-q]");
    await p.waitForFunction(() => /Simulierter Coach/.test(document.querySelector("#view").textContent));
    await p.waitForSelector("[data-prop-ok]");
    assert.equal(await p.locator(".prbox").count(), 2);
    assert.match(await p.textContent("#view"), /Nachgeschlagen: Überblick, Verlauf Bankdrücken \(Langhantel\), Vorschlag Zielgewicht/);
    // Werkzeug-Ergebnisse enthalten echte Daten aus der App
    const tool = await p.evaluate(() => window.__kiLog.find((b) => b.tools && b.messages.length === 3).messages[2].content);
    assert.match(tool[1].content, /135x10/);
    await foto(p, "13-coach");
    await p.locator("[data-prop-ok]").first().click();
    assert.deepEqual(await p.evaluate(() => S.targets["bankdrücken (langhantel)"].w), 140);
    await p.locator("[data-prop-no]").first().click();
    assert.equal(await p.evaluate(() => S.goals), undefined);
    // Das Zielgewicht steht beim nächsten Training unter der Übung
    await p.click("nav [data-tab=training]"); await p.click("[data-start=A]");
    assert.match(await p.locator(".ex").nth(1).textContent(), /Ziel vom Coach: 140 lbs × 8/);
    assert.deepEqual(a.errors, []);
  } finally { await a.close(); }
});

test("Hevy-Import über das Profil", async () => {
  const a = await openApp({ fake: LOGGED_IN, app: appMit(), clock: JETZT });
  const p = a.page;
  try {
    await angemeldet(p);
    await p.click("nav [data-tab=profil]");
    await p.setInputFiles("#csv", path.join(__dirname, "daten", "hevy-beispiel.csv"));
    await p.waitForFunction(() => /aus Hevy übernommen/.test(document.querySelector("#toast").textContent));
    assert.match(await p.textContent("#toast"), /^2 Trainings aus Hevy übernommen/);
    await foto(p, "14-hevy-import");
    // Zweiter Import legt nichts doppelt an
    await p.setInputFiles("#csv", []);
    await p.setInputFiles("#csv", path.join(__dirname, "daten", "hevy-beispiel.csv"));
    await p.waitForFunction(() => /^0 Trainings/.test(document.querySelector("#toast").textContent));
    assert.equal(await p.evaluate(() => S.workouts.length), 3);
    assert.equal(await p.evaluate(() => S.unit), "lbs");
    await p.click("nav [data-tab=start]");
    await foto(p, "15-start-nach-hevy");
    assert.deepEqual(a.errors, []);
  } finally { await a.close(); }
});

test("Profil: Tagesziele berechnen und speichern, Abschlussbild wählen, Rekorde", async () => {
  const a = await openApp({ fake: LOGGED_IN, app: appMit(), clock: JETZT });
  const p = a.page;
  try {
    await angemeldet(p);
    await p.click("nav [data-tab=profil]");
    assert.match(await p.textContent("#view"), /Bankdrücken \(Langhantel\)135 lbs · 1RM 180/);
    assert.match(await p.textContent("#view"), /Plank-Liegestütz2 Wdh\./);
    await p.fill("#gW", "165"); await p.selectOption("#gU", "lbs"); await p.fill("#gH", "180"); await p.fill("#gA", "17");
    await p.click("[data-goal-calc]");
    // 165 lbs = 74,8 kg: Grundumsatz 10·74,8 + 6,25·180 − 5·17 + 5 = 1793 → ×1,7 + 250 = 3300 kcal; Eiweiß 1,8 g/kg = 135 g
    assert.equal(await p.inputValue("#gK"), "3300"); assert.equal(await p.inputValue("#gP"), "135");
    await p.click("#goalForm button:not([type])");
    assert.match(await p.textContent("#toast"), /Ziele gespeichert: 3300 kcal, 135 g Eiweiß/);
    assert.equal(await p.evaluate(() => S.goals.wu), "lbs");
    await p.setInputFiles("#partyFile", ICON);
    await p.waitForFunction(() => /Abschlussbild gespeichert/.test(document.querySelector("#toast").textContent));
    assert.match(await p.evaluate(() => S.partyImg), /^data:image\/jpeg;base64,/);
    assert.match(await p.textContent("#view"), /online gesichert|wird geladen/);
    await foto(p, "16-profil");
    assert.deepEqual(a.errors, []);
  } finally { await a.close(); }
});

test("KI-Fehler werden verständlich gemeldet und der Chat bleibt sauber", async () => {
  const a = await openApp({ fake: Object.assign({ kiError: "rate_limited" }, LOGGED_IN), app: appMit(), clock: JETZT });
  const p = a.page;
  try {
    await angemeldet(p);
    await p.click("nav [data-tab=ki]");
    await p.click("[data-ai]");
    await p.waitForFunction(() => /Zu viele Anfragen/.test(document.querySelector("#view").textContent));
    await p.fill("#chatIn", "Wie läuft Bankdrücken?"); await p.click("#chatForm button");
    await p.waitForFunction(() => /Zu viele Anfragen/.test(document.querySelector("#toast").textContent));
    assert.equal(await p.locator(".bubble").count(), 0, "keine halbe Unterhaltung im Chat");
    assert.equal(await p.isEnabled("#chatIn"), true);
    assert.deepEqual(a.errors, []);
  } finally { await a.close(); }
});
