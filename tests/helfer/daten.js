// Beispieldaten für die Tests. Alle Gewichte in lbs.
"use strict";
const JETZT = new Date("2026-12-10T18:00:00-05:00").getTime(); // Donnerstag, 18 Uhr in New York
const TAG = 864e5;
const satz = (w, r, warm) => ({ w: String(w), r: String(r), warm: !!warm, done: true });

// Ein A-Day vor zwei Tagen als Vergleichsbasis für Rekorde und die Spalte "Vorher"
const A_DAY_ALT = {
  id: "alt-a", name: "A-Day", start: JETZT - 2 * TAG, dur: 3600, prs: [],
  ex: [
    { n: "Squat (Langhantel)", sets: [satz(95, 10, true), satz(185, 10), satz(185, 9), satz(185, 8), satz(185, 8)] },
    { n: "Bankdrücken (Langhantel)", sets: [satz(65, 10, true), satz(135, 10), satz(135, 9), satz(135, 8), satz(135, 8)] },
    { n: "Plank-Liegestütz", sets: [satz("", 2), satz("", 2), satz("", 2)] }
  ]
};
const appMit = (extra) => Object.assign({ workouts: [JSON.parse(JSON.stringify(A_DAY_ALT))], activities: [], meals: [], active: null, unit: "lbs", owner: "nutzer-1", ts: JETZT - TAG }, extra || {});

module.exports = { JETZT, TAG, satz, A_DAY_ALT, appMit };
