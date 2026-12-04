// Verteilt Aufgaben auf freie Zeitfenster.
// Feste Termine (Datum + Uhrzeit) bleiben, wo sie sind. Der Rest wird nach
// Wunschtag und Priorität in die Lücken der Arbeitszeit gelegt.

import { heuteIso, plusTage, zuMinuten, ausMinuten, istWochenende } from "./datum.js";

const PRIO = { hoch: 0, mittel: 1, niedrig: 2 };
const MAX_TAGE = 30;

// belegt: { "2026-12-04": [[540, 600], ...] } in Minuten ab Mitternacht
function belegen(belegt, tag, von, bis) {
  (belegt[tag] ||= []).push([von, bis]);
  belegt[tag].sort((a, b) => a[0] - b[0]);
}

function freiesFenster(belegt, tag, dauer, einst, abMin) {
  const start = Math.max(zuMinuten(einst.tagStart), abMin);
  const ende = zuMinuten(einst.tagEnde);
  const puffer = Number(einst.puffer) || 0;

  const blockiert = [...(belegt[tag] || [])];
  if (einst.pauseAn) blockiert.push([zuMinuten(einst.pauseStart), zuMinuten(einst.pauseEnde)]);
  blockiert.sort((a, b) => a[0] - b[0]);

  let t = start;
  for (const [von, bis] of blockiert) {
    if (bis + puffer <= t) continue;
    if (von - puffer >= t + dauer) break;
    t = Math.max(t, bis + puffer);
  }
  return t + dauer <= ende ? t : null;
}

// Nächste Viertelstunde ab jetzt, damit heute nichts in der Vergangenheit landet.
function jetztGerundet() {
  const d = new Date();
  return Math.ceil((d.getHours() * 60 + d.getMinutes() + 5) / 15) * 15;
}

/**
 * @param aufgaben  alle Aufgaben (bereits geplante werden als belegt behandelt)
 * @param einst     Einstellungen (Arbeitszeit, Puffer, Pause, Wochenende)
 * @param fremd     belegte Zeiten aus Outlook, gleiche Form wie `belegt`
 * @returns neue Liste, jede offene Aufgabe hat `tag`, `start`, `ende` (oder `ungeplant: true`)
 */
export function planen(aufgaben, einst, fremd = {}) {
  const heute = heuteIso();
  const belegt = structuredClone(fremd);
  const ergebnis = aufgaben.map((a) => ({ ...a }));

  // 1. Was schon im Plan steht (erledigt oder manuell fixiert), bleibt.
  //    Feste Termine kommen genau dahin, wo sie hingehören.
  for (const a of ergebnis) {
    if (a.tag && a.start && (a.fixiert || a.erledigt)) {
      belegen(belegt, a.tag, zuMinuten(a.start), zuMinuten(a.ende));
    } else if (a.datum && a.uhrzeit) {
      a.tag = a.datum;
      a.start = a.uhrzeit;
      a.ende = ausMinuten(Math.min(zuMinuten(a.uhrzeit) + a.dauer_minuten, 24 * 60 - 1));
      a.ungeplant = false;
      belegen(belegt, a.tag, zuMinuten(a.start), zuMinuten(a.ende));
    }
  }

  // 2. Alles ohne feste Zeit: erst Aufgaben mit Datum, dann nach Priorität, dann lange zuerst.
  const offen = ergebnis
    .filter((a) => !a.erledigt && !a.fixiert && !(a.datum && a.uhrzeit))
    .sort((a, b) =>
      (a.datum || "9999").localeCompare(b.datum || "9999") ||
      PRIO[a.prioritaet] - PRIO[b.prioritaet] ||
      b.dauer_minuten - a.dauer_minuten);

  for (const a of offen) {
    a.tag = a.start = a.ende = null;
    a.ungeplant = true;

    const ersterTag = a.datum && a.datum > heute ? a.datum : heute;
    for (let i = 0; i < MAX_TAGE; i++) {
      const tag = plusTage(ersterTag, i);
      // Wochenende nur, wenn erlaubt – oder wenn der Nutzer den Tag ausdrücklich genannt hat.
      if (!einst.wochenende && istWochenende(tag) && tag !== a.datum) continue;

      const ab = tag === heute ? jetztGerundet() : 0;
      const t = freiesFenster(belegt, tag, a.dauer_minuten, einst, ab);
      if (t != null) {
        a.tag = tag;
        a.start = ausMinuten(t);
        a.ende = ausMinuten(t + a.dauer_minuten);
        a.ungeplant = false;
        belegen(belegt, tag, t, t + a.dauer_minuten);
        break;
      }
    }
  }

  return ergebnis;
}

// Gruppiert nach Tag, sortiert nach Uhrzeit. Ungeplantes landet unter "ohne".
export function nachTagen(aufgaben) {
  const gruppen = {};
  for (const a of aufgaben) (gruppen[a.tag || "ohne"] ||= []).push(a);
  for (const liste of Object.values(gruppen)) liste.sort((a, b) => (a.start || "").localeCompare(b.start || ""));
  return Object.keys(gruppen)
    .sort((a, b) => (a === "ohne" ? 1 : b === "ohne" ? -1 : a.localeCompare(b)))
    .map((tag) => ({ tag, aufgaben: gruppen[tag] }));
}
