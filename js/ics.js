// .ics-Datei: funktioniert ohne Anmeldung und ohne Internet.
// Outlook, Apple Kalender und Google Kalender können sie per Doppelklick importieren.

import { zeitpunkt } from "./datum.js";

function icsZeit(d) {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function icsText(s) {
  return String(s).replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/[,;]/g, (c) => "\\" + c);
}

export function icsErstellen(aufgaben, einst) {
  const zeilen = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//To-Do-Planer//DE", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
  for (const a of aufgaben) {
    if (!a.tag || !a.start) continue;
    zeilen.push(
      "BEGIN:VEVENT",
      `UID:${a.id}@todo-planer`,
      `DTSTAMP:${icsZeit(new Date())}`,
      `DTSTART:${icsZeit(zeitpunkt(a.tag, a.start))}`,
      `DTEND:${icsZeit(zeitpunkt(a.tag, a.ende))}`,
      `SUMMARY:${icsText(a.titel)}`,
      `DESCRIPTION:${icsText((a.stichpunkte || []).map((s) => "• " + s).join("\n"))}`,
      `CATEGORIES:${icsText(a.kategorie || "")}`,
      `PRIORITY:${a.prioritaet === "hoch" ? 1 : a.prioritaet === "niedrig" ? 9 : 5}`,
    );
    if (Number(einst.erinnerung) > 0) {
      zeilen.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsText(a.titel)}`, `TRIGGER:-PT${Number(einst.erinnerung)}M`, "END:VALARM");
    }
    zeilen.push("END:VEVENT");
  }
  zeilen.push("END:VCALENDAR");
  return zeilen.join("\r\n");
}

