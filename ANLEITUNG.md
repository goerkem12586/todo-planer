# To-Do Planer – Anleitung

Sprachnotiz aufnehmen → die App macht daraus Stichpunkte und einen Zeitplan → die Termine landen in deinem Outlook-Kalender.

**Adresse der App:** https://goerkem12586.github.io/todo-planer/
(Am Handy im Browser öffnen und „Zum Home-Bildschirm“ wählen, dann verhält sie sich wie eine normale App.)

---

## 1. Sofort loslegen (ohne Einrichtung)

1. App öffnen, auf das grüne Mikrofon tippen und deine To-Dos aufsprechen.
2. Nochmal tippen zum Beenden, dann **Plan erstellen**.
3. Im Tab **Plan** siehst du alles nach Tagen sortiert. Mit **.ics-Datei** lädst du den Plan herunter; ein Doppelklick darauf öffnet ihn in Outlook.

So funktioniert schon alles, nur mit einer einfacheren Auswertung (feste Regeln statt KI) und ohne automatischen Kalendereintrag.

**Spracherkennung:** funktioniert in Chrome, Edge und Safari. In Firefox nicht – dort einfach die Diktier-Taste der Tastatur benutzen.

### So sprichst du am besten

| Was                | Beispiel                                    |
|--------------------|---------------------------------------------|
| Tag                | „morgen“, „Freitag“, „am 12.12.“, „nächste Woche“ |
| Feste Uhrzeit      | „um 15 Uhr“, „um halb 3“                     |
| Dauer              | „dauert eine Stunde“, „ca. 20 Minuten“      |
| Wichtigkeit        | „dringend“, „wichtig“, „irgendwann“         |
| Trennen            | „…, dann …“, „außerdem …“ oder kurz Pause machen |

Beispiel:
> „Morgen um 10 Uhr Zahnarzt anrufen. Dann Wäsche waschen, dauert eine Stunde. Freitag dringend die Steuer machen, dauert zwei Stunden. Beim Rewe Milch, Eier und Brot holen. Irgendwann noch den Keller aufräumen.“

---

## 2. KI-Auswertung einschalten (empfohlen)

Mit KI versteht die App auch lange, durcheinander gesprochene Notizen, schreibt sinnvolle Stichpunkte, schätzt Dauern realistisch und stellt Rückfragen, wenn etwas unklar ist. Außerdem kannst du im Plan **„Frag den Assistenten“** benutzen.

1. Auf **https://platform.claude.com** ein Konto anlegen.
2. Unter **Billing** ein kleines Guthaben aufladen (5 € reichen für sehr viele Notizen).
3. Unter **API Keys** → **Create Key**, den Schlüssel (`sk-ant-…`) kopieren.
4. In der App: **Einstellungen → KI-Auswertung → Claude API-Schlüssel** einfügen.

Der Schlüssel wird nur auf deinem Gerät gespeichert und direkt an Anthropic geschickt. Gib das Gerät nicht unentsperrt weiter, und teile den Schlüssel mit niemandem. Wenn er doch mal irgendwo landet: auf platform.claude.com löschen und einen neuen erstellen.

Kurz zur Technik: Die App nutzt das Modell Claude Opus 5.5. Lehnt es eine Anfrage ab, springt automatisch ein Ersatzmodell ein (Fallback).

---

## 3. Outlook-Kalender verbinden (einmalig, ca. 10 Minuten)

Damit die App direkt in deinen Kalender schreiben darf, braucht sie bei Microsoft eine „App-Registrierung“. Das ist kostenlos und muss nur einmal gemacht werden.

1. Öffne **https://entra.microsoft.com** und melde dich mit deinem Microsoft-Konto an.
   - Mit einem **Arbeits- oder Schulkonto** braucht dein Konto die Berechtigung, Apps zu registrieren. Falls das gesperrt ist, muss die IT es freigeben.
   - Mit einem **privaten Konto** (outlook.com, hotmail.de, live.de) brauchst du ein kostenloses Azure-Konto: https://azure.microsoft.com/free – danach geht's genauso weiter.
2. Links **Anwendungen → App-Registrierungen → Neue Registrierung**.
3. Ausfüllen:
   - **Name:** `To-Do Planer`
   - **Unterstützte Kontotypen:** *Konten in einem beliebigen Organisationsverzeichnis und persönliche Microsoft-Konten*
   - **Umleitungs-URI:** Plattform **Single-Page-Webanwendung (SPA)**, Adresse:
     `https://goerkem12586.github.io/todo-planer/auth.html`
4. **Registrieren** klicken.
5. Auf der Übersichtsseite die **Anwendungs-ID (Client-ID)** kopieren.
6. Links **API-Berechtigungen → Berechtigung hinzufügen → Microsoft Graph → Delegierte Berechtigungen** → `Calendars.ReadWrite` anhaken → **Berechtigungen hinzufügen**.
7. In der App: **Einstellungen → Outlook-Kalender → Client-ID** einfügen und **Mit Outlook verbinden** tippen. Im Popup anmelden und den Zugriff erlauben.

Fertig. Ab jetzt:
- **In Outlook eintragen** (oben im Plan) trägt alle offenen Aufgaben ein, **→ Outlook** bei einer Aufgabe nur diese eine.
- **Nach dem Planen automatisch eintragen** in den Einstellungen macht das ganz ohne Klick.
- **Bestehende Termine berücksichtigen:** Die App liest deine Outlook-Termine und plant nur in freie Lücken.
- Änderst du eine eingetragene Aufgabe in der App, wird der Outlook-Termin mit aktualisiert.

> Tipp: Wenn das Anmelde-Popup nicht aufgeht, erlaube Popups für die Seite (Symbol rechts in der Adressleiste).

---

## 4. So plant die App

- **Feste Termine** („um 15 Uhr“) kommen genau dorthin.
- Alles andere wird in freie Lücken deiner **Arbeitszeit** gelegt: erst Aufgaben mit Tag, dann nach Wichtigkeit, lange Aufgaben zuerst.
- Mittagspause, Puffer zwischen den Aufgaben und Wochenenden stellst du in den Einstellungen ein.
- Was schon in Outlook steht oder was du von Hand auf eine Uhrzeit gesetzt hast, wird beim **Neu verteilen** nicht verschoben.

---

## 5. Probleme?

| Problem | Lösung |
|--------|--------|
| Mikrofon reagiert nicht | Mikrofonzugriff im Browser erlauben (Schloss-Symbol in der Adressleiste). Firefox kann keine Spracherkennung. |
| „API-Schlüssel stimmt nicht“ | Schlüssel neu kopieren, ohne Leerzeichen am Anfang oder Ende. |
| „Kein Guthaben“ | Auf platform.claude.com unter Billing aufladen. |
| Outlook: „redirect_uri mismatch“ | Die Umleitungs-URI in der App-Registrierung muss **genau** die Adresse sein, die in der App unter Einstellungen angezeigt wird, und der Typ muss **SPA** sein. |
| Outlook: „Need admin approval“ | Dein Firmenkonto erlaubt das nicht. IT fragen oder ein privates Konto nehmen. |
| Daten weg? | Alles liegt im Browser des Geräts. Unter Einstellungen → **Backup speichern** regelmäßig sichern. |
