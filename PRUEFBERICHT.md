# Prüfbericht Nachtlauf

Stand: 10. Dezember 2026, Branch `nachtlauf-pruefung` (abgezweigt von `main` bei `9d0ada6`). Nachtrag vom selben Tag: vier offene Punkte umgesetzt, siehe [Nachträglich umgesetzt](#nachträglich-umgesetzt).

## Kurzfassung

- Alle Bereiche im iPhone-Format (390 × 844) mit Playwright durchgespielt: Login, Training mit Pausentimer und Abschluss-Animation, andere Aktivität, Essen mit Foto und Supplements, KI-Tab mit Coach, Hevy-Import, Profil.
- 65 automatische Tests, davon 64 grün und 1 bewusst übersprungen (offener Punkt, siehe unten). `npm test` läuft in etwa 20 Sekunden.
- 5 eindeutige Fehler gefunden und behoben, jeder in einem eigenen Commit mit eigenem Regressionstest.
- 20 Punkte zunächst nur aufgelistet, weil sie Geschmackssache sind oder das Verhalten ändern würden. Vier davon sind auf Wunsch nachträglich umgesetzt (je ein Commit mit Test), 16 bleiben offen.
- Design, Funktionsumfang, gespeicherte Daten und die Einheit lbs sind unverändert. An Supabase und an `supabase/` wurde nichts geändert, es stehen keine neuen Schlüssel im Code.

## So laufen die Tests

```bash
npm install
```

```bash
npx playwright install chromium
```

```bash
npm test
```

Nötig ist Node 22.13 oder neuer. Die Tests sprechen nie mit dem echten Supabase: `vendor/supabase.js` wird im Test durch `tests/helfer/fake-supabase.js` ersetzt, alle anderen Verbindungen nach außen sind gesperrt, und jeder Durchlauf-Test prüft, dass keine versucht wurde. Die KI wird simuliert, auch der Coach mit Werkzeugaufrufen und Vorschlägen. Mit `SCHRIFTEN=1` werden für schönere Bildschirmfotos die Google-Schriften geladen; die Fotos landen in `test-results/durchlauf/`.

| Datei | Inhalt | Tests |
|---|---|---|
| `tests/durchlauf.test.js` | Durchlauf aller Bereiche im iPhone-Format | 9 |
| `tests/rekorde.test.js` | Rekord-Erkennung: Gewicht, bester Satz, 1RM, Wiederholungen | 15 |
| `tests/hevy.test.js` | Hevy-CSV-Import | 9 (1 übersprungen) |
| `tests/gesamtgewicht.test.js` | Gesamtgewicht pro Training und Anzeigen | 6 |
| `tests/erinnerung.test.js` | Essens-Erinnerung um 20 Uhr in der Supabase-Funktion `push` | 13 |
| `tests/behobene-fehler.test.js` | Regressionstests für die behobenen Fehler | 7 |
| `tests/nachtraeglich.test.js` | Tests für die nachträglich umgesetzten Punkte | 6 |

Die Erinnerungs-Tests laden `supabase/functions/push/index.ts` unverändert in Node, entfernen nur die Typangaben und ersetzen Datenbank, Web-Push und Uhr. Getestet wird also der Code, der in Supabase läuft, ohne dass er dafür umgebaut wurde.

## Durchlauf im iPhone-Format

| | | |
|---|---|---|
| ![Login](pruefbericht/durchlauf/01-login.jpg) | ![Training läuft](pruefbericht/durchlauf/03-training-laeuft.jpg) | ![Pausentimer](pruefbericht/durchlauf/04-pausentimer.jpg) |
| Login | Training mit Vorher-Werten | Pausentimer |
| ![Pause vorbei](pruefbericht/durchlauf/05-pause-vorbei.jpg) | ![Rekord](pruefbericht/durchlauf/06-rekord.jpg) | ![Abschluss](pruefbericht/durchlauf/07-abschluss.jpg) |
| Pause vorbei | Rekord-Anzeige im Training | Abschluss-Animation |
| ![Start](pruefbericht/durchlauf/08-start-nach-training.jpg) | ![Aktivität](pruefbericht/durchlauf/10-start-mit-aktivitaet.jpg) | ![Essen](pruefbericht/durchlauf/11-essen-formular.jpg) |
| Verlauf nach dem Training | Andere Aktivität | Essen mit Fotos und KI-Schätzung |
| ![Coach](pruefbericht/durchlauf/13-coach.jpg) | ![Hevy](pruefbericht/durchlauf/14-hevy-import.jpg) | ![Profil](pruefbericht/durchlauf/16-profil.jpg) |
| Coach mit Vorschlägen | Hevy-Import | Profil |

Geprüft wurde dabei unter anderem:

- **Login**: zu kurzes Passwort wird vom Formular abgefangen, falsches Passwort zeigt „E-Mail oder Passwort stimmt nicht“, Anmelden sichert den Stand, die Sitzung übersteht ein Neuladen, Abmelden, neues Konto zeigt den Hinweis auf die Bestätigungs-Mail.
- **Training**: A-Day starten, Aufwärmsatz als „W“, Spalte „Vorher“, Abhaken ohne Eingabe übernimmt die Werte von vorher, Pausentimer mit 1:30, +15, −15, „Weiter“, Signal nach Ablauf, Leiste verschwindet 6 s danach. Rekorde im Training, Beenden mit Rückfrage, Bild, Konfetti, „3.300 lbs insgesamt“ und „2 neue Rekorde“, danach „Training gespeichert“. Verwerfen und Beenden ohne abgehakten Satz.
- **Aktivität**: Tennis, 75 Minuten, Notiz, erscheint im Verlauf und in der 7-Tage-Summe.
- **Essen**: zwei Fotos, KI-Schätzung (beide Fotos gehen an die KI, stärkstes Modell), Speichern mit Vorschaubildern, Supplements je Tag, Tageswechsel, gespeicherte Mahlzeit neu schätzen.
- **KI**: Wochen-Überblick mit den richtigen Daten, Coach schlägt Übersicht und Übungsverlauf nach, macht zwei Vorschläge, Übernehmen setzt das Zielgewicht, das danach im Training unter der Übung steht, Ablehnen ändert nichts. Fehlermeldung bei zu vielen Anfragen, Chat bleibt danach sauber.
- **Hevy**: Import über die Dateiauswahl im Profil (auch mit BOM am Dateianfang), zweiter Import legt nichts doppelt an.
- **Profil**: Tagesziele aus Gewicht in lbs, Größe und Alter berechnen und speichern, Abschlussbild wählen, Rekordliste.

In keinem Durchlauf gab es JavaScript-Fehler in der Konsole.

## Behobene Fehler

### Fehler 1: Essens-Formular verliert Eingaben, Fotos hängen unsichtbar an der nächsten Mahlzeit

Bei offenem Essens-Formular genügte es, ein Supplement abzuhaken, den Tag zu wechseln oder eine andere Mahlzeit schätzen zu lassen: Text und Nährwerte waren weg, die Fotovorschau leer. Die Fotos blieben aber im Speicher und wurden beim nächsten Speichern an die Mahlzeit gehängt. Im Test bekam „Nur ein Apfel“ so das Foto vom Hähnchen.

| Ausgefüllt | Nach Tipp auf „Kreatin“ (Fehler) | Behoben |
|---|---|---|
| ![](pruefbericht/fehler-1-a-ausgefuellt.jpg) | ![](pruefbericht/fehler-1-b-nach-supplement.jpg) | ![](pruefbericht/fehler-1-c-behoben.jpg) |

Behebung: Beim Neuzeichnen behält ein offenes Formular seine Eingaben und zeigt die gewählten Fotos wieder an. Commit „Essen: offenes Formular behält Eingaben und Fotovorschau beim Neuzeichnen“.

### Fehler 2: Nach Mitternacht gilt noch der Vortag

Bleibt die App über Nacht offen oder im Hintergrund (bei Web-Apps auf dem Home-Bildschirm häufig), zeigte sie am Morgen in der Kopfzeile noch das gestrige Datum, und im Essen stand der Vortag statt „Heute“. Frühstück und abgehakte Supplements wurden beim Vortag gespeichert. Die Erinnerung um 20 Uhr hätte dann fälschlich gemeldet, dass für heute nichts eingetragen ist.

| Fehler: Freitag 7:58 Uhr, die App zeigt Donnerstag | Behoben |
|---|---|
| ![](pruefbericht/fehler-2-a-morgens.jpg) | ![](pruefbericht/fehler-2-b-behoben.jpg) |

Behebung: Beim Zurückkehren in die App und bei jedem Neuzeichnen wird das Datum geprüft. Kopfzeile und Essens-Tag springen auf heute. Wer im Essen bewusst einen anderen Tag geöffnet hat, bleibt dort. Commit „Datum: nach Mitternacht gelten Kopfzeile und Essens-Tag von heute“.

### Fehler 3: Coach-Vorschlag zeigt nach dem Übernehmen falsche „bisher“-Werte

Nach „Übernehmen“ eines Tagesziel-Vorschlags stand auf der Karte „3.200 kcal und 150 g Eiweiß pro Tag (bisher 3.200 kcal, 150 g)“, weil „bisher“ immer aus den aktuellen Zielen berechnet wurde.

| Fehler | Behoben |
|---|---|
| ![](pruefbericht/fehler-3-a-uebernommen.jpg) | ![](pruefbericht/fehler-3-b-behoben.jpg) |

Behebung: Der Vorschlag merkt sich die Ziele von dem Moment, in dem er gemacht wurde. Commit „Coach: Vorschlagskarte zeigt nach dem Übernehmen die alten Tagesziele als "bisher"“.

### Fehler 4: Trainingsuhr und Pausentimer laufen mehrfach

Jeder Satz, der während einer laufenden Pause abgehakt wurde, startete eine weitere Schleife für die Pausenanzeige. Nach drei Sätzen lief sie dreifach (gemessen: 11 bis 12 statt 4 Aufrufe pro Sekunde). Wird ein laufendes Training beim Start der App doppelt geöffnet (zuerst aus dem Gerät, dann nach dem Abgleich mit der Datenbank), lief die Trainingsuhr zweimal. Sichtbar war das nicht, es kostet aber unnötig Akku. Kein Bildschirmfoto möglich, der Nachweis steht im Regressionstest.

Behebung: Je nur ein Zeitgeber für Trainingsuhr und Pause. Commit „Training: Trainingsuhr und Pausentimer laufen nur einmal“.

### Fehler 5: „1 Trainings aus Hevy übernommen“

![](pruefbericht/fehler-5.jpg)

Behebung: Einzahl „1 Training aus Hevy übernommen.“ Commit „Hevy-Import: Meldung "1 Training" statt "1 Trainings"“.

## Nachträglich umgesetzt

Diese vier Punkte standen zuerst unter „Offen“ und sind auf Wunsch umgesetzt, jeder in einem eigenen Commit mit eigenem Test in `tests/nachtraeglich.test.js`. Die Nummern sind die aus der ursprünglichen Liste.

### Punkt 15: Rückfrage vor dem Beenden

„Beenden“ fragt jetzt „Training beenden?“ mit den Knöpfen **Abbrechen** und **Beenden**, im selben Dialog wie Verwerfen und Löschen. Gespeichert wird erst nach der Bestätigung, erst dann kommt die Abschluss-Animation. Abbrechen lässt das Training mit allen Eingaben weiterlaufen. Ist noch kein Satz abgehakt, kommt wie bisher nur der Hinweis „Hake zuerst mindestens einen Satz ab“ und keine Rückfrage. Alle anderen Rückfragen behalten ihren Knopf „Ja“.

![Rückfrage vor dem Beenden](pruefbericht/durchlauf/07a-beenden-dialog.jpg)

Commit „Training: Rückfrage vor dem Beenden“.

### Punkt 18: „Modelle vergleichen (Test)“ entfernt

Knopf, Ergebnisfeld und die Vergleichsfunktion sind aus der App entfernt. Mit entfernt habe ich zwei kleine Teile im KI-Anschluss der App, die nur das Testwerkzeug brauchte: das Auslesen des Modellnamens aus der Antwort und die eigene Antwortlänge für das schnelle Modell. Schätzen, neu Schätzen, Überblick und Coach funktionieren unverändert. Commit „Essen: Testwerkzeug "Modelle vergleichen" entfernt“.

Die Supabase-Funktion `ki` ist nicht angefasst. Zwei Teile darin werden von der App jetzt nicht mehr genutzt:

- das Feld `model` in der Antwort (`return json({ text, model, … })`), das mit dem Testwerkzeug eingeführt wurde,
- die Stufe `quick` (Haiku) samt der Zeile, die dort die Nachdenkphase abschaltet. Sie wurde früher für die Essens-Schätzung genutzt, die inzwischen das stärkste Modell nimmt, und zuletzt nur noch vom Testwerkzeug.

Beides schadet nicht und kann bei Gelegenheit in Supabase entfernt werden. Nötig ist das nicht.

### Punkt 12: Spalte „Vorher“ nach Satzart

„Vorher“ ordnet jetzt Aufwärmsatz zu Aufwärmsatz und Arbeitssatz zu Arbeitssatz, jeweils in ihrer Reihenfolge, statt nach Zeilennummer. War beim letzten Mal der Aufwärmsatz nicht abgehakt, bleibt „Vorher“ in der Aufwärmzeile leer, und Satz 1 zeigt den ersten Arbeitssatz von damals. Gibt es zu einem Satz kein Gegenstück (zum Beispiel ein zusätzlicher Satz), bleibt „Vorher“ leer. Wer einen leeren Satz abhakt, bekommt nur Werte derselben Satzart, ein leerer Aufwärmsatz also nie Werte eines Arbeitssatzes. Commit „Training: Spalte "Vorher" nach Satzart statt nach Zeilennummer“.

### Punkt 2: „Alle Einträge löschen“

Die Rückfrage lautet jetzt „Wirklich alle Trainings, Aktivitäten, Mahlzeiten und abgehakten Supplements löschen?“ und nennt damit genau, was gelöscht wird. Tagesziele (samt Gewicht, Größe, Alter) und Zielgewichte vom Coach bleiben erhalten, wie bisher auch Einheit und Abschlussbild. Commit „Profil: "Alle Einträge löschen" behält Tagesziele und Coach-Zielgewichte“.

Die Mahlzeiten werden weiterhin mit gelöscht, so wie vorher. Die Aufgabe nannte nur Trainings und Aktivitäten, sollte die bisherige Rückfrage aber um die Supplements *ergänzen*, und die nannte schon die Mahlzeiten. Ich habe das als „Mahlzeiten bleiben wie bisher dabei“ gelesen. Sollen Mahlzeiten künftig erhalten bleiben, ist das eine Änderung an einer Zeile.

## Offen: nur aufgelistet, nicht geändert

Diese Punkte sind Geschmackssache, ändern das Verhalten oder sind nicht sicher als Fehler belegt. Ich habe sie bewusst nicht angefasst. Die Nummern sind die der ursprünglichen Liste. Die Punkte 2, 12, 15 und 18 sind umgesetzt (siehe oben).

### Daten und Abgleich

- **1.** **Zwei Geräte überschreiben sich gegenseitig.** Gespeichert wird immer der ganze Stand, und der zuletzt hochgeladene gewinnt. Trägt man auf dem iPhone offline etwas ein und auf einem zweiten Gerät online etwas anderes, verschwindet beim nächsten Hochladen der Eintrag des einen Geräts. Bei einem einzigen Gerät tritt das nicht auf. Eine Lösung bräuchte ein Zusammenführen pro Eintrag und ist eine Verhaltensänderung.
- **3.** **Mahlzeit löschen ohne Rückfrage**, während Training und Aktivität nachfragen.

### Essens-Erinnerung um 20 Uhr

- **4.** **90-%-Schwelle.** Ab 90 % beider Tagesziele kommt keine Erinnerung, obwohl dann bei den Standardzielen noch bis zu 300 kcal oder 13 g Eiweiß fehlen. Im Profil steht „nur wenn zum Tagesziel noch etwas fehlt“. Ob die Schwelle gewollt ist, entscheidest du. Die Tests halten das jetzige Verhalten fest.
- **5.** **Wortlaut bei fehlendem Eiweiß.** Sind die Kalorien erreicht, fehlt aber viel Eiweiß, heißt die Mitteilung „Dringend: Du hast heute deutlich zu wenig gegessen“.
- **6.** **Mahlzeit mit 0 kcal** (zum Beispiel schwarzer Kaffee) zählt als „noch ohne Werte“.
- **7.** **Fällt der Zeitplan zwischen 20:00 und 20:59 Uhr ganz aus**, kommt an diesem Tag keine Erinnerung. Das ist so gebaut (eine Stunde Spielraum) und nur der Vollständigkeit halber erwähnt.

### Hevy-Import

- **8.** **Uhrzeiten mit AM/PM** wie „7 Mar 2026, 6:45 PM“ werden als 6:45 Uhr morgens gelesen. Ob Hevy überhaupt so exportiert, konnte ich ohne echte Exportdatei nicht klären. Der Test dafür liegt übersprungen in `tests/hevy.test.js`.
- **9.** **Ein Export in kg stellt die ganze App auf kg um**, ohne vorhandene lbs-Werte umzurechnen. Da du in lbs trainierst und exportierst, betrifft dich das nur bei einem versehentlichen kg-Export.
- **10.** **Erkennung doppelter Trainings** über Titel und Startzeit als Text. Exportiert Hevy nach einer Sprach- oder Formatänderung die Zeit anders, werden dieselben Trainings ein zweites Mal angelegt.
- **11.** **Die Einheit wird schon umgestellt, bevor geprüft ist, ob die Datei ein Hevy-Export ist.** Nur bei fremden CSV-Dateien mit einer Spalte `weight_kg` relevant.

### Training

- **13.** **Satzzahl in den Plänen zählt den Aufwärmsatz mit.** „Squat 4 × 8–14“ sind ein Aufwärmsatz und drei Arbeitssätze. Im Verlauf steht „5 × Squat“ ebenfalls mit Aufwärmsatz, daneben aber „Arbeitssätze“ ohne.
- **14.** **Kein Rekord beim allerersten Training einer Übung.** Wohl gewollt, damit es beim ersten Mal keine Flut an Rekorden gibt.
- **16.** **Pausentimer übersteht kein Neuladen**, das Training selbst schon.
- **17.** **Fortschrittsbalken der Pause** ist nach „+15“ und „−15“ nicht mehr ganz voll. Rein optisch.

### KI und Coach

- **19.** **Der Coach-Chat geht beim Neuladen verloren**, offene Vorschläge damit auch.
- **20.** **Coach-Werkzeug mit leerem Übungsnamen** liefert die erste Übung der Liste statt „nicht gefunden“. Das passiert nur, wenn die KI den Namen leer lässt.

## Nicht geprüft oder nicht prüfbar

- **Echtes Supabase**: Login, Zeilenschutz (RLS), Speichern und Abgleich wurden nur gegen die Nachbildung getestet, mit Absicht, damit keine echten Daten berührt werden.
- **Echte KI**: Antwortqualität, Modellnamen und das Verhalten der echten Schnittstelle bei Werkzeugaufrufen sind simuliert. Die Funktion `supabase/functions/ki` wurde nicht ausgeführt.
- **Mitteilungen auf dem iPhone**: Einschalten, Testmitteilung, Pausen-Mitteilung bei gesperrtem Bildschirm, der Zeitplan in Supabase (pg_cron) und der Versand mit Web-Push. Getestet ist nur die Entscheidungslogik der Funktion `push` (wann, an wen, welcher Text).
- **Safari und iOS**: Getestet wurde mit Chromium im iPhone-Format. Nicht geprüft sind iOS-Eigenheiten wie Ränder für Notch und Home-Balken, die Höhe als Home-Bildschirm-App, Kamera-Auswahl, Tastatur, Vibration und Ton am Pausenende sowie die Datumserkennung von Safari beim Hevy-Import.
- **Echte Hevy-Exportdatei**: Das Format in `tests/daten/hevy-beispiel.csv` ist aus dem bekannten Hevy-Exportformat nachgebaut. Eine echte Datei von dir wäre der beste Test.
- **Offline-Betrieb und Service Worker** sind in den Tests abgeschaltet.
- Das Abschlussbild mit einem echten Foto vom iPhone wurde nicht getestet.

## Entscheidungen, die ich allein getroffen habe

- **Branch**: Wie gewünscht `nachtlauf-pruefung`, abgezweigt vom aktuellen `main`. Nichts wurde auf `main` gepusht.
- **Keine Umbauten für die Testbarkeit**: Die App bleibt eine einzelne `index.html`, die Supabase-Funktion bleibt unverändert. Die Tests holen sich die Funktionen direkt aus dem laufenden Code. So muss in Supabase nichts neu eingespielt werden.
- **Kein automatischer Testlauf auf GitHub (Actions)**: Er würde zusätzliche Einstellungen im Repository brauchen und war nicht verlangt. Er lässt sich später leicht ergänzen.
- **Nachtrag, „Alle Einträge löschen“**: Mahlzeiten werden weiter mit gelöscht (Begründung unter Punkt 2 oben).
- **Nachtrag, „Modelle vergleichen“**: In der App sind auch die zwei Hilfsteile entfernt, die nur das Testwerkzeug brauchte. In der Supabase-Funktion `ki` habe ich nichts angefasst.
- **Grenzfälle der Behebungen**: Bei Fehler 2 bleibt ein bewusst gewählter anderer Tag im Essen stehen. Bei Fehler 1 bleiben die Eingaben auch beim Tageswechsel im Formular, gespeichert wird beim gerade angezeigten Tag.
- **Neue Dateien im Projekt**: `package.json`, `.gitignore`, `tests/`, `pruefbericht/` (Bildschirmfotos, etwa 1 MB) und dieser Bericht. Nach dem Zusammenführen liegen sie wie der übrige Code auch auf der GitHub-Pages-Seite. Sie enthalten keine persönlichen Daten, nur erfundene Beispieldaten.
