# Fortschritts-Ansicht

Stand: 11. Dezember 2026, Branch `fortschritt` (abgezweigt von `main` bei `be85ba9`).

## Kurzfassung

- Neue Ansicht **Fortschritt**, erreichbar über eine Karte im Start-Tab (direkt unter „Deine letzten 7 Tage“). Die Tab-Leiste bleibt bei fünf Einträgen, in der Ansicht bleibt „Start“ markiert.
- Zwei Bereiche, umschaltbar oben: **Gesamt** (Volumen, Trainings und andere Aktivitäten pro Woche, neue Rekorde) und **Je Übung** (höchstes Gewicht, geschätztes 1RM und Volumen je Training, Rekorde markiert, Übung per Liste oder Suche).
- Zeitraum **4 Wochen / 3 Monate / Alles**, gilt für beide Bereiche.
- Die Ansicht liest nur `S.workouts` und `S.activities`. Sie ruft nie `save()` auf, legt nichts im Gerät oder online ab und ändert kein Datenformat. An `supabase/` und an Supabase selbst ist nichts geändert. Zwei Tests prüfen das: gespeicherter Stand byte-gleich, kein zusätzlicher Upload.
- Diagramme als eigenes SVG, keine Bibliotheken. Design wie die übrige App: Milchglas-Karten, Messing auf Tannengrün, Gewichte in lbs.
- Tests: 24 neue (19 Berechnungen, 5 Durchläufe im iPhone-Format 390 × 844). Alle bisherigen Tests unverändert grün: insgesamt 89, davon 88 grün, 1 wie bisher bewusst übersprungen.

Geändert sind nur `index.html` (ein neuer Abschnitt „Fortschritt“ plus vier kleine Anschlüsse) und neue Dateien unter `tests/`. Keine bisherige Testdatei ist verändert.

## Bildschirmfotos

Alle im iPhone-Format 390 × 844, mit erfundenen Beispieldaten aus `tests/helfer/verlauf.js`: gut drei Monate A-, B- und C-Day mit Steigerung und einer Woche Urlaub, Tennis und Golf, dazu ältere Trainings wie aus einem Hevy-Import (März bis Mai). „Heute“ ist Donnerstag, 10. Dezember 2026.

### Einstieg und Gesamt

| | | |
|---|---|---|
| ![](fortschritt/01-start-karte.jpg) | ![](fortschritt/02-gesamt-3-monate.jpg) | ![](fortschritt/03-gesamt-tooltip.jpg) |
| Karte im Start-Tab mit den letzten 8 Wochen als Mini-Balken | Gesamt, 3 Monate: Summen, Volumen pro Woche mit Schnitt | Tippen auf einen Balken zeigt die Woche |
| ![](fortschritt/04-gesamt-aktivitaeten.jpg) | ![](fortschritt/05-gesamt-rekorde.jpg) | ![](fortschritt/06-gesamt-4-wochen.jpg) |
| Andere Aktivitäten in Minuten, aufgeteilt nach Sportart | Neue Rekorde im Zeitraum, Tippen öffnet die Übung | 4 Wochen |
| ![](fortschritt/07-gesamt-alles.jpg) | | |
| Alles: 41 Wochen, je Balken zwei Wochen als Schnitt | | |

### Je Übung

| | | |
|---|---|---|
| ![](fortschritt/08-uebung-verlauf.jpg) | ![](fortschritt/09-uebung-volumen.jpg) | ![](fortschritt/10-uebung-rekorde.jpg) |
| Höchstes Gewicht mit Rekorden, Tooltip auf einem Rekord | Volumen je Training | Rekorde der Übung und Bestwerte |
| ![](fortschritt/11-uebung-liste.jpg) | ![](fortschritt/12-uebung-suche.jpg) | ![](fortschritt/13-uebung-ohne-gewicht.jpg) |
| Übung wählen: Liste | Suche „bankdrucken lang“ (ohne Umlaut) | Übung ohne Gewicht: Wiederholungen |

### Leere und dünne Zustände

| | | |
|---|---|---|
| ![](fortschritt/14-uebung-nicht-im-zeitraum.jpg) | ![](fortschritt/15-uebung-ein-training.jpg) | ![](fortschritt/16-leer.jpg) |
| Übung im Zeitraum nicht trainiert | Nur ein Training im Zeitraum: Werte statt Diagramm | Neues Konto ohne Einträge |
| ![](fortschritt/17-nur-aktivitaeten.jpg) | ![](fortschritt/18-pause.jpg) | |
| Nur andere Aktivitäten, noch kein Krafttraining | Lange Pause: in 4 Wochen nichts, Knopf „Alles zeigen“ | |

## Was berechnet wird

**Gesamt, pro Woche (Montag bis Sonntag, Ortszeit):**

- *Volumen*: Gewicht × Wiederholungen aller Arbeitssätze, Aufwärmsätze zählen nicht. Das ist dieselbe Rechnung wie „lbs bewegt“ im Start-Tab und im Profil.
- *Trainings*: Anzahl der gespeicherten Krafttrainings, auch reine Körpergewichts-Trainings.
- *Andere Aktivitäten*: Summe der Minuten, dazu die Aufteilung nach Sportart.
- *Ø pro Woche*: Schnitt über die abgeschlossenen Wochen des Zeitraums, als gestrichelte Linie im Diagramm.

**Je Übung, ein Punkt pro Training:**

- *Höchstes Gewicht*: schwerster Arbeitssatz mit mindestens einer Wiederholung.
- *Geschätztes 1RM*: bester Satz nach Epley (Gewicht × (1 + Wdh./30)), mit derselben Funktion wie bei den Rekorden im Training und im Profil.
- *Volumen*: Gewicht × Wiederholungen aller Arbeitssätze dieser Übung in diesem Training.
- Übungen, die nie mit Gewicht gemacht wurden (Klimmzug, Plank-Liegestütz): *meiste Wiederholungen in einem Satz* und *Wiederholungen insgesamt*.

**Rekord**: Ein Training ist ein Rekord für eine Kennzahl, wenn es jedes frühere Training dieser Übung übertrifft. Verglichen wird mit der ganzen Geschichte, auch vor dem gewählten Zeitraum. Das erste Training einer Übung ist der Ausgangswert, Gleichstand ist kein Rekord. Aufwärmsätze und Sätze ohne Wiederholungen zählen nie, weder im Volumen noch bei Rekorden.

## Getroffene Entscheidungen

### Aufbau und Bedienung

1. **Unteransicht statt sechster Tab.** Die Karte „Fortschritt“ im Start-Tab öffnet die Ansicht im Inhaltsbereich. Zurück geht es mit „‹ Start“ oben oder mit „Start“ in der Tab-Leiste. Die Adresse `#fortschritt` öffnet die Ansicht direkt, so wie `#essen` usw. es für die Tabs tun.
2. **Gesamt und Je Übung als Umschalter** im Stil von „Tag / Woche / Monat“ im KI-Tab, der Zeitraum darunter gilt für beide Bereiche. So bleibt jede Ansicht kurz genug fürs Handy, statt sechs Diagramme untereinander.
3. **Start in „Gesamt“ mit 3 Monaten.** 4 Wochen sind für Verläufe oft zu wenig Punkte, „Alles“ kann bei langer Geschichte grob werden.
4. **Auswahl wird nicht gespeichert.** Bereich, Zeitraum und gewählte Übung liegen nur im Speicher und sind nach dem Neuladen wieder auf Standard. Sie zu merken hätte einen neuen Eintrag in den gespeicherten Daten bedeutet, und genau das sollte nicht passieren.
5. **Die Karte im Start-Tab hat eine eigene Klasse** (`prog-link`) statt `.card`, sieht aber genauso aus. Ein bestehender Test erwartet, dass die erste `.card` im Start-Tab das jüngste Training ist. So musste ich keinen bisherigen Test ändern. Die Karte zeigt als kleinen Anreiz das Volumen der letzten 8 Wochen als Mini-Balken.

### Zeiträume und Wochen

6. **Zeiträume sind ganze Kalenderwochen bis einschließlich der laufenden.** „4 Wochen“ sind 4 Kalenderwochen, „3 Monate“ 13 Kalenderwochen (also ungefähr, nicht genau drei Kalendermonate), „Alles“ beginnt mit der Woche des ersten Eintrags. So sind alle Balken echte Wochen und nicht angeschnitten.
7. **Die laufende Woche ist heller** und in der Legende als „Laufende Woche“ erklärt, weil sie noch nicht fertig ist. Aus demselben Grund zählt sie beim Schnitt pro Woche nicht mit (außer es gibt nur sie).
8. **Mehr als 26 Wochen: mehrere Wochen je Balken.** Bei „Alles“ mit langer Geschichte werden Balken sonst zu dünn. Dann fasst ein Balken je 2, 3 … Wochen zusammen und zeigt den **Schnitt pro Woche**, damit die Einheit „pro Woche“ stimmt. Gezählt wird von heute rückwärts, die älteste Gruppe kann kürzer sein. In der jüngsten Gruppe steckt dann auch die angefangene Woche; sie wird in diesem Fall nicht extra hervorgehoben. Unter dem Diagramm steht „Je Balken 2 Wochen, gezeigt als Schnitt pro Woche.“
9. **Wochen in Ortszeit ab Montag 0 Uhr**, gerechnet in Kalendertagen, damit die Zeitumstellung nichts verschiebt (eigener Test). Aktivitäten tragen nur ein Datum und zählen zu der Woche, in der dieses Datum liegt, auch wenn es heute ist.

### Je Übung

10. **Vorauswahl ist die am häufigsten trainierte Übung** (bei Gleichstand die zuletzt trainierte). Die Liste zum Wechseln ist nach „zuletzt trainiert“ sortiert und zeigt Anzahl und Datum.
11. **Suche ohne Umlaute, ohne Groß-/Kleinschreibung, Wörter in beliebiger Folge**: „bankdrucken lang“ findet „Bankdrücken (Langhantel)“. Die Suche filtert, ohne die Ansicht neu zu zeichnen, damit die Tastatur offen bleibt. Beim Öffnen der Liste geht die Tastatur bewusst nicht von selbst auf, weil man meist eher scrollt als tippt.
12. **Namen werden zusammengefasst wie bei den Rekorden** (ohne Groß-/Kleinschreibung und doppelte Leerzeichen). Angezeigt wird die Schreibweise aus dem jüngsten Training.
13. **Rekorde werden aus den Sätzen neu berechnet**, nicht aus der gespeicherten Rekordliste eines Trainings (`prs`). Hevy-Importe haben keine solche Liste, und so gelten für alle Trainings dieselben Regeln. Gewicht und 1RM folgen denselben Regeln wie die Rekorde im Training. Neu ist der **Volumen-Rekord je Training**; der „bester Satz“-Rekord aus dem Training bezieht sich auf einen einzelnen Satz und erscheint hier nicht.
14. **Übungen mit und ohne Gewicht gemischt** (z. B. Klimmzug mal mit Zusatzgewicht): Dann zählen Gewicht, 1RM und Volumen, und Trainings ohne Gewicht fehlen im Diagramm. Darüber steht, wie viele das sind. Ohne diese Regel würde die Linie auf 0 fallen.
15. **Ein Training im Zeitraum**: Werte als Kacheln statt eines Diagramms mit einem einzelnen Punkt, dazu der Hinweis, dass ab dem zweiten Training ein Verlauf erscheint.

### Diagramme

16. **Eine Farbe für alle Datenreihen: Messing.** Jedes Diagramm zeigt nur eine Reihe, der Titel sagt, was es ist. Ein zweiter Farbton (Mint) für Aktivitäten war mit dem Farbprüfer zu nah an Messing, also habe ich ihn weggelassen.
17. **Andere Aktivitäten als ein Balken pro Woche**, nicht nach Sportart gestapelt. Acht Sportarten bräuchten acht gut unterscheidbare Farben, die zur Messing-Tannengrün-Optik nicht passen. Die Aufteilung steht in der Liste darunter und im Tooltip jeder Woche.
18. **Rekorde sind größer und hell gefüllt**, nicht nur anders gefärbt, und stehen auch in den Listen.
19. **Zeit-Achse**: Die Abstände zwischen Trainings entsprechen der echten Zeit. Bei Pausen über 4 Wochen ist die Linie unterbrochen (Legende: „Lücke“), damit eine Pause nicht wie ein gleichmäßiger Anstieg aussieht.
20. **Linien beginnen nicht bei 0**, damit Steigerungen von 5 lbs sichtbar sind. Balken beginnen immer bei 0.
21. **Bei mehr als 24 Trainings im Diagramm** zeigen nur noch Rekorde, das letzte Training und einzelne Trainings zwischen Pausen einen Punkt, damit die Linie lesbar bleibt. Der Tooltip erreicht trotzdem jedes Training.
22. **Tooltip per Tippen** auf ein Diagramm (nächstes Training bzw. nächste Woche), Tippen daneben schließt ihn. Mit Tastatur: Diagramm fokussieren, Pfeiltasten, Pos1/Ende, Esc.
23. **„Werte als Liste“ unter jedem Diagramm**, eingeklappt. So sind alle Zahlen auch ohne Tooltip lesbar, etwa mit VoiceOver.
24. **Rekordliste in „Gesamt“ je Übung und Training zusammengefasst** („7. Dez. · Gewicht, 1RM, Volumen“), höchstens sechs Zeilen. Bei stetiger Steigerung bricht fast jedes Training mehrere Rekorde; einzeln aufgelistet waren das in den Beispieldaten 140 Zeilen.
25. **Einheit** ist die der App (`lbs`). Umgerechnet wird nichts, so wie in der übrigen App.

### Leere Zustände

26. Ohne jeden Eintrag: eine Karte „Noch nichts auszuwerten“ mit „Zum Training“, ohne Umschalter.
27. Nur Aktivitäten: die Trainings-Diagramme sagen „Noch kein Training gespeichert“, „Je Übung“ sagt „Noch keine Übungen“.
28. Im Zeitraum nichts, aber früher schon: „In den letzten 4 Wochen kein Training.“ mit Knopf „Alles zeigen“. Gleiches je Übung, mit dem Datum des letzten Trainings.
29. Noch nie eine andere Aktivität: Hinweis, wo man sie einträgt, und ein Knopf „Aktivität eintragen“, der das Formular im Training-Tab öffnet.
30. Nur Aufwärmsätze für eine Übung: Hinweis, dass diese nicht zählen.

## Tests

```bash
npm test
```

| Datei | Inhalt | Tests |
|---|---|---|
| `tests/fortschritt.test.js` | Wochenbeginn, Zeitumstellung, Zeiträume, Summen pro Woche, Gruppen über 26 Wochen, Verlauf je Übung, Aufwärmsätze, Rekord-Regeln, Übungen ohne Gewicht, Übereinstimmung mit den Profil-Rekorden, Übungsliste, Suche, Rekordliste, Achsen, „zeichnet ohne zu speichern“ | 19 |
| `tests/fortschritt-durchlauf.test.js` | Durchlauf im iPhone-Format: Karte, Gesamt mit allen Zeiträumen, Tooltip, Werte-Liste, Je Übung mit Rekorden, Tastatur, Liste, Suche, ohne Gewicht, alle leeren Zustände, Rückweg, Tab-Leiste mit fünf Einträgen; am Ende jeweils keine Konsolenfehler, keine Verbindung nach außen, gespeicherter Stand unverändert, kein zusätzlicher Upload | 5 |
| `tests/helfer/verlauf.js` | Beispieldaten für Durchlauf und Bildschirmfotos | – |

Ergebnis: 89 Tests, 88 grün, 1 übersprungen (der schon vorher bewusst übersprungene Hevy-Test). Die Bildschirmfotos entstehen beim Durchlauf in `test-results/fortschritt/`; mit `SCHRIFTEN=1` werden die Google-Schriften geladen, so sind die Fotos oben entstanden.

Hinweis zur Testumgebung: Lokal lief Playwright 1.63, passend zum dort vorinstallierten Chromium (ohne `package.json` zu ändern). Mit `npx playwright install chromium` wie im Prüfbericht beschrieben passt es überall.

## Was ich nicht prüfen konnte

- **Echtes iPhone und Safari.** Alles lief in Chromium mit iPhone-Größe, Touch und iPhone-Kennung. Nicht geprüft: das Milchglas (`backdrop-filter`) auf den neuen Karten in Safari, wie sich Tippen auf ein Diagramm und senkrechtes Scrollen auf echtem Touch vertragen, und wie die iOS-Tastatur mit dem Suchfeld umgeht.
- **Deine echten Daten.** Getestet ist mit erfundenen Daten. Besondere Schreibweisen von Übungen aus Hevy, sehr alte oder sehr viele Trainings, Trainings mit Uhrzeit kurz vor Mitternacht oder auf Reisen in anderen Zeitzonen habe ich nur so weit abgedeckt, wie die Tests oben es tun.
- **Geschwindigkeit auf dem iPhone.** Gemessen auf dem Rechner der Testumgebung mit 624 Trainings (drei Jahre, viermal pro Woche) und 300 Aktivitäten: höchstens 61 ms je Ansicht. Auf dem iPhone dürfte es etwas länger dauern, gemessen habe ich das nicht.
- **VoiceOver.** Diagramme haben eine Beschriftung, sind per Tastatur bedienbar und haben die Werte-Liste. Mit einem echten Bildschirmleser habe ich das nicht ausprobiert.
- **Breitere Bildschirme und Querformat.** Die Diagramme passen sich der Kartenbreite an (die App ist höchstens 480 px breit), Bildschirmfotos gibt es nur im iPhone-Format.
- **Echtes Supabase.** Bewusst nicht angefasst. Dass die Ansicht nichts hochlädt, ist nur gegen das simulierte Supabase der Tests geprüft.
- **Inhaltliche Grenzfälle der 1RM-Schätzung.** Epley ist bei sehr vielen Wiederholungen (über etwa 12) ungenau. Das gilt genauso für die bestehenden Rekorde in der App; ich habe die Formel bewusst nicht geändert.
