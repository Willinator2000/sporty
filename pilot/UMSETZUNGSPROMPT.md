# Sporty öffentlich erproben

Arbeite im bestehenden Sporty-Projekt. Setze den beschriebenen Ablauf um und prüfe ihn mit getrennten Browsersitzungen. Stelle das Ergebnis als öffentlichen Pilot auf einer bereitgestellten HTTPS-Adresse online. Die Website und die installierbare Web-App sollen dieselbe Adresse und dieselben Daten verwenden.

## Zielgruppe und erster Nutzen

Beginne mit Menschen, die in Berlin ein Anfänger-Doppel spielen oder als Gast an einer BJJ-Runde teilnehmen möchten. Eine Person erhält einen Terminlink, sieht auf dem Handy, ob der Termin passt, fragt einen Platz an und bekommt eine verbindliche Rückmeldung. Nach dem Termin kann sie die nächste Runde derselben Gruppe finden. Der Gastgeber behält die freien Plätze und Anfragen im Blick.

## Ablauf für Gastgeber

- Eine Gruppe mit Namen, Sportart und öffentlichem Gastgebernamen anlegen.
- Den ersten Termin mit Ort, Adresse, Datum und Uhrzeit, Dauer, Spiel- oder Trainingsniveau, freien Plätzen und Kosten pro Platz einstellen. Uhrzeiten auf Berlin beziehen. Kosten sind eine Information für Teilnehmer.
- Den Link zur Runde kopieren und über einen eigenen Kanal teilen können. Der Link öffnet die Teilnehmeransicht und enthält keinen Zugang zur Verwaltung.
- Anfragen sehen, einzeln annehmen oder ablehnen. Bei einer Absage die Runde für alle sichtbar als abgesagt markieren. Danach keine weiteren Plätze bestätigen.
- Für dieselbe Gruppe einen weiteren Termin einstellen können. Er bekommt einen eigenen Teilnehmerlink. Frühere Teilnahmen bleiben ihrem Termin zugeordnet.

## Ablauf für Teilnehmer

- Den Einladungslink auf einem anderen Gerät öffnen. Zeige Sportart, Gruppe, Termin, Niveau, Ort, Kosten und verfügbare Plätze vor der Anfrage.
- Mit einem Anzeigenamen eine Anfrage schicken. Zeige, ob sie offen, bestätigt, abgelehnt oder zurückgezogen ist. Der Teilnehmer kann seine eigene Anfrage zurückziehen.
- Nach einer Zusage den Termin in Apple Kalender oder Google Kalender übernehmen können. Bei einer späteren Absage zeigt Sporty die Änderung auf dem Termin an.
- Über die Gruppenseite zum nächsten Termin gelangen und dort erneut teilnehmen können.
- Bedienung ab 320 Pixeln Breite, gut erkennbare Statusmeldungen, klare Fehlertexte und bedienbare Formularbeschriftungen. Verwende die bestehende Sporty-Marke und die vorhandenen Sportbilder.

## Dauerhafte Daten und Zugriffe

Speichere Gruppen, Termine und Anfragen auf dem Server. Trenne die Rechte von Gastgebern, Teilnehmern und Besuchern im Servercode. Beschränke die öffentliche Ausgabe auf Terminangaben. Andere Anfragen und Teilnehmernamen gehören in die private Gastgeberansicht. Verwende getrennte, sichere Browsersitzungen und zufällige Einladungskennungen. Erkläre in der App, wo ein Nutzer seine Runde später verwaltet. Derselbe Datenstand muss nach einem Neuladen und auf dem zweiten Gerät sichtbar sein. Sichere die Anzahl freier Plätze auch gegen gleichzeitige Bestätigungen ab.

Die bestehende private Vorschau hat ihren eigenen Link und ihre eigenen Berechtigungen. Der öffentliche Pilot erhält eine neue Plattform-Adresse und eine getrennte Datenhaltung. Veröffentliche den Pilot ohne vorgetäuschte Runden. App-Manifest und Startbildschirm-Icon machen die Website als Web-App nutzbar.

## Abnahme vor dem Teilen

1. Öffne Website und einen Terminlink als ausgeloggter Besucher.
2. Erstelle eine künftige Runde in der Gastgeber-Sitzung. Öffne ihren Link in einer unabhängigen Teilnehmer-Sitzung.
3. Frage einen Platz an, bestätige ihn im Gastgeberfenster und prüfe Status, verfügbare Plätze und Kalender im Teilnehmerfenster.
4. Prüfe leere Formulare, ungültige oder abgelaufene Termine, unzulässige Zugriffe, doppelte Anfragen und zwei gleichzeitige Bestätigungen für den letzten Platz.
5. Lege für dieselbe Gruppe einen weiteren Termin an und prüfe den Übergang dorthin. Teste Absage und Rückzug getrennt.
6. Prüfe die Handyansicht, den Produktionsbuild, öffentliche Aufrufbarkeit und die installierbare Web-App. Zeige den Entwurf und nenne verbleibende Grenzen, etwa die Bindung der Verwaltung an denselben Browser.

Implementiere diesen Auftrag direkt. Halte den GitHub-Entwurf für die Designfreigabe offen.
