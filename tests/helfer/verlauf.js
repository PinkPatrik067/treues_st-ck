// Ein erfundener, aber realistischer Trainingsverlauf für die Fortschritts-Ansicht. Alle Gewichte in lbs.
// Heute ist Donnerstag, 10.12.2026, 18 Uhr in New York (JETZT aus daten.js).
// - Wochen 0 bis 13 vor heute: A-, B- und C-Day (Mo, Mi, Fr), Woche 6 fällt aus (Urlaub). In der laufenden Woche nur Mo und Mi.
// - Wochen 30 bis 40 vor heute: ältere Trainings wie aus einem Hevy-Import, zweimal pro Woche.
// - Tennis an den meisten Samstagen, Golf an manchen Sonntagen, einmal Laufen.
"use strict";
const { JETZT, TAG, satz } = require("./daten");

const MONTAG = Date.parse("2026-12-07T18:00:00-05:00"); // Montag der laufenden Woche
const WOCHE = 7 * TAG;
const tag = (wochenZurueck, wochentag) => MONTAG - wochenZurueck * WOCHE + wochentag * TAG; // wochentag 0 = Montag
const iso = (t) => new Date(t - 5 * 3600e3).toISOString().slice(0, 10); // Datum in New York (Winterzeit reicht für 12 Uhr Mittag)

// Arbeitssätze mit kleinen Schwankungen der Wiederholungen
const arbeit = (w, reps) => reps.map((r) => satz(w, r));

function verlauf() {
  const workouts = [], activities = [];
  let n = 0;
  const add = (name, t, ex) => workouts.push({ id: "v" + (++n), name, start: t, dur: 3300 + (n % 5) * 240, prs: [], ex });
  for (let wz = 13; wz >= 0; wz--) {
    if (wz === 6) continue; // Urlaub
    const fort = 13 - wz; // 0 … 13 Wochen Fortschritt
    // Leichte Rückschritte in Woche 9 und 3 vor heute, damit nicht jedes Training ein Rekord ist
    const dip = wz === 9 || wz === 3 ? 10 : 0;
    const squat = 155 + Math.floor(fort / 2) * 5 - dip, bank = 115 + Math.floor(fort / 2) * 5 - dip / 2;
    add("A-Day", tag(wz, 0), [
      { n: "Squat (Langhantel)", sets: [satz(95, 10, true)].concat(arbeit(squat, [10, 9, 8, 8])) },
      { n: "Bankdrücken (Langhantel)", sets: [satz(65, 10, true)].concat(arbeit(bank, fort % 3 === 0 ? [10, 10, 9, 8] : [10, 9, 8, 7])) },
      { n: "Latzug (Kabelzug)", sets: arbeit(100 + fort * 2.5, [11, 10, 9]) },
      { n: "Plank-Liegestütz", sets: [satz("", 2), satz("", 2), satz("", 3)] }
    ]);
    if (wz === 0) { add("B-Day", tag(0, 2), [{ n: "Kreuzheben (Trap Bar)", sets: [satz(135, 8, true)].concat(arbeit(245, [9, 8, 8, 8])) }, { n: "Face Pull", sets: arbeit(40, [15, 14, 12]) }]); continue; }
    add("B-Day", tag(wz, 2), [
      { n: "Kreuzheben (Trap Bar)", sets: [satz(135, 8, true)].concat(arbeit(185 + fort * 5, [10, 9, 8, 8])) },
      { n: "Schrägbankdrücken (Kurzhantel)", sets: arbeit(45 + Math.floor(fort / 3) * 5, [10, 9, 8]) }
    ]);
    add("C-Day", tag(wz, 4), [
      { n: "Klimmzug", sets: [satz("", 4 + Math.floor(fort / 3)), satz("", 3 + Math.floor(fort / 3)), satz("", 3 + Math.floor(fort / 4))] },
      { n: "Bankdrücken (Kurzhantel)", sets: arbeit(50 + Math.floor(fort / 4) * 5, [8, 8, 7]) },
      { n: "Seitheben (Kurzhantel)", sets: arbeit(15 + Math.floor(fort / 5) * 2.5, [12, 11, 10]) }
    ]);
    if (wz % 4 !== 2) activities.push({ id: "t" + wz, sport: "Tennis", date: iso(tag(wz, 5)), min: 60 + (wz % 3) * 15, note: wz % 2 ? "Doppel" : "" });
    if (wz % 3 === 0) activities.push({ id: "g" + wz, sport: "Golf", date: iso(tag(wz, 6)), min: 150 + (wz % 2) * 30, note: "" });
  }
  activities.push({ id: "l1", sport: "Laufen", date: iso(tag(0, 1)), min: 35, note: "locker" });
  activities.push({ id: "t-heute", sport: "Tennis", date: iso(JETZT), min: 90, note: "" });
  // Ältere Trainings wie aus Hevy (Wochen 40 bis 30 vor heute), zweimal pro Woche
  for (let wz = 40; wz >= 30; wz--) {
    const f = 40 - wz;
    add("Ganzkörper", tag(wz, 1), [
      { n: "Squat (Langhantel)", sets: [satz(65, 10, true)].concat(arbeit(115 + f * 3, [10, 10, 9])) },
      { n: "Bankdrücken (Langhantel)", sets: [satz(45, 10, true)].concat(arbeit(95 + f * 2, [10, 9, 8])) },
      { n: "Beinpresse (Maschine)", sets: arbeit(180 + f * 10, [12, 12, 10]) }
    ]);
    add("Ganzkörper", tag(wz, 4), [
      { n: "Squat (Langhantel)", sets: arbeit(115 + f * 3, [8, 8, 8]) },
      { n: "Rudern (Langhantel)", sets: arbeit(85 + f * 2.5, [10, 10, 10]) }
    ]);
  }
  workouts.sort((a, b) => a.start - b.start);
  return { workouts, activities };
}

module.exports = { verlauf, MONTAG, WOCHE, tag, iso };
