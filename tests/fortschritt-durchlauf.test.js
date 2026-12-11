// Durchlauf der Fortschritts-Ansicht im iPhone-Format (390 x 844) mit simuliertem Supabase.
// Prüft nebenbei, dass die Ansicht nichts speichert und nichts hochlädt.
// Bildschirmfotos landen in test-results/fortschritt (oder im Ordner aus BILDER_FORTSCHRITT).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { openApp, LOGGED_IN } = require("./helfer/browser");
const { JETZT, TAG, satz, appMit } = require("./helfer/daten");
const { verlauf } = require("./helfer/verlauf");

const BILDER = process.env.BILDER_FORTSCHRITT || path.join(__dirname, "..", "test-results", "fortschritt");
fs.mkdirSync(BILDER, { recursive: true });
const foto = (page, name) => page.screenshot({ path: path.join(BILDER, name + ".jpg"), type: "jpeg", quality: 82 });
const angemeldet = (p) => p.waitForFunction(() => typeof me !== "undefined" && me && !document.querySelector("#login").classList.contains("on"));
// Scrollt den Inhalt so, dass das Element oben steht
const zeige = (p, sel) => p.$eval(sel, (el) => { const v = document.querySelector("#view"); v.scrollTop += el.getBoundingClientRect().top - v.getBoundingClientRect().top - 12; });
const upserts = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("__fake_sb")).upserts || 0);
const gespeichert = (p) => p.evaluate(() => localStorage.getItem("treues-stueck-v1"));

// Startet die App mit Daten und wartet, bis der erste Abgleich mit der (simulierten) Datenbank fertig ist
async function starte(daten, hash) {
  const a = await openApp({ fake: LOGGED_IN, app: appMit(daten), clock: JETZT, hash });
  await angemeldet(a.page);
  await a.page.waitForFunction(() => (JSON.parse(localStorage.getItem("__fake_sb")).upserts || 0) >= 1 && cloudState === "ok");
  await a.page.waitForTimeout(100);
  return Object.assign(a, { vorher: await gespeichert(a.page), hoch: await upserts(a.page) });
}
// Am Ende: keine Fehler, keine Verbindung nach außen, gespeicherte Daten unverändert, nichts hochgeladen
async function nichtsGeaendert(a) {
  await a.page.waitForTimeout(1700); // länger als die Wartezeit vor dem Hochladen (1,5 s)
  assert.equal(await gespeichert(a.page), a.vorher, "gespeicherte Daten unverändert");
  assert.equal(await upserts(a.page), a.hoch, "nichts hochgeladen");
  assert.deepEqual(a.errors, []); assert.deepEqual(a.external, []);
}
const tabs = (p) => p.$$eval("nav.tabs button", (bs) => bs.map((b) => [b.dataset.tab, b.getAttribute("aria-current")]));

test("Gesamt: Karte im Start-Tab, Wochen im Vergleich, Zeiträume, Tooltip und Werte als Liste", async () => {
  const a = await starte(verlauf());
  const p = a.page;
  try {
    await p.click("nav [data-tab=start]");
    assert.match(await p.textContent("[data-prog-open]"), /Fortschritt ansehen/);
    await foto(p, "01-start-karte");
    await p.click("[data-prog-open]");
    assert.equal(await p.textContent("#view h2"), "Fortschritt");
    // Die Tab-Leiste bleibt bei fünf Einträgen, Start ist markiert
    assert.deepEqual(await tabs(p), [["start", "page"], ["training", null], ["profil", null], ["essen", null], ["ki", null]]);
    // Standard: Gesamt, 3 Monate (13 Wochen)
    assert.equal(await p.getAttribute("[data-prog-mode=gesamt]", "aria-pressed"), "true");
    assert.equal(await p.getAttribute("[data-prog-range='3m']", "aria-pressed"), "true");
    const T = await p.evaluate(() => { const t = progTotals("3m"); return { n: t.tot.n, vol: t.tot.vol, min: t.tot.min, nonzero: t.buckets.filter((b) => b.n > 0).length, weeks: t.buckets.length }; });
    assert.deepEqual(await p.$$eval(".stats .stat b", (bs) => bs.map((b) => b.textContent)), [String(T.n), T.vol.toLocaleString("de-DE"), T.min.toLocaleString("de-DE")]);
    assert.equal(T.weeks, 13);
    assert.equal(T.nonzero, 12, "eine Woche Urlaub ohne Training");
    assert.equal(await p.locator("svg[data-chart=g-n] .bar").count(), 12, "Wochen ohne Training zeichnen keinen Balken");
    assert.equal(await p.locator("svg[data-chart=g-n] .bar.cur").count(), 1, "laufende Woche heller");
    await foto(p, "02-gesamt-3-monate");
    // Tippen auf einen Balken zeigt die Woche
    await zeige(p, "svg[data-chart=g-vol]");
    await p.locator("svg[data-chart=g-vol] .bar").nth(7).tap();
    const tip = p.locator("svg[data-chart=g-vol] + .ctip");
    assert.equal(await tip.isVisible(), true);
    assert.match(await tip.textContent(), /lbs.*Woche ab/);
    await foto(p, "03-gesamt-tooltip");
    // Tippen daneben schließt den Tooltip
    await p.tap("#view h3"); assert.equal(await tip.isVisible(), false);
    // Werte als Liste: eine Zeile je Woche
    await p.click(".chart:has(svg[data-chart=g-n]) ~ details summary");
    assert.equal(await p.locator(".chart:has(svg[data-chart=g-n]) ~ details li").count(), 13);
    await zeige(p, "svg[data-chart=g-min]");
    assert.match(await p.textContent("svg[data-chart=g-min] >> xpath=ancestor::div[contains(@class,'card')]"), /Tennis.*Golf.*Laufen/s);
    await foto(p, "04-gesamt-aktivitaeten");
    await zeige(p, "#progRecAll");
    assert.ok(await p.locator("#progRecAll .prow").count() > 0);
    await foto(p, "05-gesamt-rekorde");
    // 4 Wochen: vier Balken-Plätze
    await p.click("[data-prog-range='4w']");
    assert.equal(await p.evaluate(() => progCharts["g-vol"].xs.length), 4);
    await p.evaluate(() => { document.querySelector("#view").scrollTop = 0; });
    await foto(p, "06-gesamt-4-wochen");
    // Alles: 41 Wochen, je Balken zwei Wochen als Schnitt
    await p.click("[data-prog-range=alles]");
    assert.equal(await p.evaluate(() => progCharts["g-vol"].xs.length), 21);
    assert.match(await p.textContent("#view"), /Je Balken 2 Wochen, gezeigt als Schnitt pro Woche/);
    await p.evaluate(() => { document.querySelector("#view").scrollTop = 0; });
    await foto(p, "07-gesamt-alles");
    // Zurück zum Start
    await p.click("[data-prog-back]");
    assert.match(await p.textContent("#view h2"), /Deine letzten 7 Tage/);
    await nichtsGeaendert(a);
  } finally { await a.close(); }
});

test("Je Übung: Vorauswahl, drei Verläufe mit Rekorden, Suche, Liste, ohne Gewicht, leere Zustände", async () => {
  const a = await starte(verlauf(), "fortschritt");
  const p = a.page;
  try {
    // Über #fortschritt direkt geöffnet
    assert.equal(await p.textContent("#view h2"), "Fortschritt");
    await p.click("[data-prog-mode=uebung]");
    // Vorauswahl: die am häufigsten trainierte Übung
    assert.equal(await p.textContent("#progExName"), "Squat (Langhantel)");
    assert.deepEqual(await p.$$eval("[data-metric]", (cs) => cs.map((c) => c.dataset.metric)), ["top", "rm", "vol"]);
    // Rekord-Punkte im Diagramm = Trainings mit Gewichts-Rekord im Zeitraum
    const recTop = await p.evaluate(() => { const s = progSeries("Squat (Langhantel)"), f = progFrom("3m", Date.now()); return s.pts.filter((x) => x.t >= f && x.rec.includes("top")).length; });
    assert.ok(recTop > 0);
    assert.equal(await p.locator("svg[data-chart=e-top] .rec").count(), recTop);
    assert.match(await p.textContent("[data-metric=top] .delta"), /Zuletzt 185 lbs · \+\d+ lbs seit/);
    // Letzten Rekord antippen: Tooltip mit Wert, Datum und "Neuer Rekord"
    await p.locator("svg[data-chart=e-top] .rec").last().tap();
    const tip = p.locator("svg[data-chart=e-top] + .ctip");
    assert.match(await tip.textContent(), /lbs.*Arbeitssätze.*Neuer Rekord/);
    await foto(p, "08-uebung-verlauf");
    // Tastatur: Pfeil nach links wählt das Training davor
    await p.focus("svg[data-chart=e-rm]"); await p.keyboard.press("End"); await p.keyboard.press("ArrowLeft");
    const n = await p.evaluate(() => progCharts["e-rm"].xs.length);
    assert.equal(await p.getAttribute("svg[data-chart=e-rm]", "data-i"), String(n - 2));
    // Werte als Liste markiert Rekorde
    await p.click("[data-metric=top] details summary");
    assert.ok(await p.locator("[data-metric=top] details li", { hasText: "Rekord" }).count() >= recTop);
    await zeige(p, "[data-metric=vol]");
    await foto(p, "09-uebung-volumen");
    await zeige(p, "#progRecs");
    await foto(p, "10-uebung-rekorde");
    // Übung wechseln: Liste aller Übungen, Suche filtert ohne Umlaute
    await p.click("[data-prog-pick]");
    const alle = await p.evaluate(() => progExercises().length);
    assert.equal(await p.locator("#progList .prow:visible").count(), alle);
    await foto(p, "11-uebung-liste");
    await p.fill("#progQ", "bankdrucken lang");
    assert.deepEqual(await p.locator("#progList .prow:visible").evaluateAll((bs) => bs.map((b) => b.dataset.name)), ["Bankdrücken (Langhantel)"]);
    await foto(p, "12-uebung-suche");
    await p.fill("#progQ", "xyz");
    assert.equal(await p.isVisible("#progNone"), true);
    await p.fill("#progQ", "bank lang");
    await p.locator("#progList .prow:visible").first().tap();
    assert.equal(await p.textContent("#progExName"), "Bankdrücken (Langhantel)");
    // Ohne Gewicht: Wiederholungen statt Gewicht
    await p.click("[data-prog-pick]"); await p.fill("#progQ", "klimm"); await p.locator("#progList .prow:visible").first().tap();
    assert.equal(await p.textContent("#progExName"), "Klimmzug");
    assert.deepEqual(await p.$$eval("[data-metric]", (cs) => cs.map((c) => c.dataset.metric)), ["reps", "repsTot"]);
    assert.match(await p.textContent("#view"), /ohne Gewicht trainiert, darum zählen hier Wiederholungen/);
    await foto(p, "13-uebung-ohne-gewicht");
    // Nur vor dem Zeitraum trainiert: Hinweis und "Alles zeigen"
    await p.click("[data-prog-pick]"); await p.fill("#progQ", "beinpresse"); await p.locator("#progList .prow:visible").first().tap();
    assert.match(await p.textContent("#view"), /In den letzten 3 Monaten hast du diese Übung nicht trainiert/);
    await foto(p, "14-uebung-nicht-im-zeitraum");
    await p.click("#view .card [data-prog-range=alles]");
    assert.equal(await p.getAttribute(".seg [data-prog-range=alles]", "aria-pressed"), "true");
    assert.equal(await p.locator("[data-metric]").count(), 3);
    // Nur ein Training im Zeitraum: Werte ohne Diagramm
    await p.click("[data-prog-range='4w']");
    await p.click("[data-prog-pick]"); await p.fill("#progQ", "face"); await p.locator("#progList .prow:visible").first().tap();
    assert.match(await p.textContent("#view"), /Ab dem zweiten Training im Zeitraum siehst du hier einen Verlauf/);
    assert.equal(await p.locator("[data-metric]").count(), 0);
    await foto(p, "15-uebung-ein-training");
    // Ein Tipp auf Start in der Tab-Leiste führt zurück
    await p.click("nav [data-tab=start]");
    assert.match(await p.textContent("#view h2"), /Deine letzten 7 Tage/);
    await nichtsGeaendert(a);
  } finally { await a.close(); }
});

test("Leere Zustände: neues Konto ohne Einträge", async () => {
  const a = await starte({ workouts: [], activities: [] });
  const p = a.page;
  try {
    await p.click("nav [data-tab=start]");
    assert.match(await p.textContent("[data-prog-open]"), /Sobald du trainierst/);
    await p.click("[data-prog-open]");
    assert.match(await p.textContent("#view"), /Noch nichts auszuwerten/);
    assert.equal(await p.locator(".seg").count(), 0, "ohne Daten keine Umschalter");
    await foto(p, "16-leer");
    await p.click("#view [data-tab-go=training]");
    assert.match(await p.textContent("#view"), /Deine Pläne/);
    await nichtsGeaendert(a);
  } finally { await a.close(); }
});

test("Leere Zustände: nur andere Aktivitäten, noch kein Krafttraining", async () => {
  const acts = [{ id: "1", sport: "Tennis", date: "2026-12-05", min: 90, note: "" }, { id: "2", sport: "Golf", date: "2026-11-29", min: 160, note: "" }];
  const a = await starte({ workouts: [], activities: acts }, "fortschritt");
  const p = a.page;
  try {
    const txt = await p.textContent("#view");
    assert.match(txt, /Noch kein Training gespeichert/);
    assert.equal(await p.locator("svg[data-chart=g-min]").count(), 1);
    assert.equal(await p.locator("svg[data-chart=g-vol]").count(), 0);
    await zeige(p, "svg[data-chart=g-min]");
    await foto(p, "17-nur-aktivitaeten");
    await p.click("[data-prog-mode=uebung]");
    assert.match(await p.textContent("#view"), /Noch keine Übungen/);
    await nichtsGeaendert(a);
  } finally { await a.close(); }
});

test("Leere Zustände: lange Pause, in den letzten 4 Wochen nichts", async () => {
  const alt = (id, tage, w) => ({ id, name: "A-Day", start: JETZT - tage * TAG, dur: 3600, prs: [], ex: [{ n: "Squat (Langhantel)", sets: [satz(95, 10, true), satz(w, 8), satz(w, 8)] }] });
  const a = await starte({ workouts: [alt("1", 70, 165), alt("2", 63, 170), alt("3", 56, 175)], activities: [] }, "fortschritt");
  const p = a.page;
  try {
    await p.click("[data-prog-range='4w']");
    const txt = await p.textContent("#view");
    assert.match(txt, /In den letzten 4 Wochen kein Training/);
    assert.match(txt, /Noch keine eingetragen/);
    await foto(p, "18-pause");
    // "Alles zeigen" wechselt den Zeitraum
    await p.locator("#view .card [data-prog-range=alles]").first().click();
    assert.equal(await p.locator("svg[data-chart=g-vol]").count(), 1);
    // "Aktivität eintragen" öffnet das Formular im Training-Tab
    await p.click("[data-prog-act]");
    assert.equal(await p.isVisible("#actForm"), true);
    assert.deepEqual((await tabs(p)).find((t) => t[1]), ["training", "page"]);
    await nichtsGeaendert(a);
  } finally { await a.close(); }
});
