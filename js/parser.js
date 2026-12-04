// Offline-Auswertung einer Sprachnotiz – ohne KI.
// Funktioniert gut für klar gesprochene Sätze wie
// "Morgen um 10 Uhr Zahnarzt anrufen, dann Wäsche waschen, dauert eine Stunde, und Freitag dringend die Steuer machen."
// Für längere, verschachtelte Notizen ist der KI-Modus deutlich besser.

import { heuteIso, plusTage, ausIso, isoTag, WOCHENTAGE } from "./datum.js";

const TRENNER = /(?:[.!?;\n]+|,\s*(?:und\s+)?(?:dann|danach|außerdem|ausserdem|anschließend|anschliessend|zusätzlich)\b|\b(?:und dann|und danach|außerdem|ausserdem|anschließend|anschliessend|als nächstes|zusätzlich noch)\b)/i;

const ZAHLWOERTER = {
  ein: 1, eine: 1, einer: 1, einen: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, fuenf: 5, sechs: 6,
  sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12, zwoelf: 12, zwanzig: 20, dreißig: 30, dreissig: 30,
};

function zahl(wort) {
  if (!wort) return null;
  const n = Number(wort.replace(",", "."));
  if (!Number.isNaN(n)) return n;
  return ZAHLWOERTER[wort.toLowerCase()] ?? null;
}

// Gibt { datum, rest } zurück. datum ist "YYYY-MM-DD" oder null.
function findeDatum(text) {
  const heute = heuteIso();
  let m;

  if ((m = text.match(/\bübermorgen\b/i))) return { datum: plusTage(heute, 2), rest: text.replace(m[0], "") };
  if ((m = text.match(/\bmorgen\b/i))) return { datum: plusTage(heute, 1), rest: text.replace(m[0], "") };
  if ((m = text.match(/\bheute(?:\s+abend|\s+mittag|\s+früh)?\b/i))) return { datum: heute, rest: text.replace(m[0], "") };

  // "am 12.12." oder "12.12.2026"
  if ((m = text.match(/\b(?:am\s+)?(\d{1,2})\.\s?(\d{1,2})\.(\d{2,4})?/))) {
    const jetzt = new Date();
    let jahr = m[3] ? Number(m[3].length === 2 ? "20" + m[3] : m[3]) : jetzt.getFullYear();
    let d = new Date(jahr, Number(m[2]) - 1, Number(m[1]));
    if (!m[3] && isoTag(d) < heute) d = new Date(jahr + 1, Number(m[2]) - 1, Number(m[1]));
    return { datum: isoTag(d), rest: text.replace(m[0], "") };
  }

  // "nächste Woche" -> Montag der nächsten Woche
  if ((m = text.match(/\bnächste[n]?\s+woche\b/i))) {
    const d = ausIso(heute);
    const bisMontag = ((8 - d.getDay()) % 7) || 7;
    return { datum: plusTage(heute, bisMontag), rest: text.replace(m[0], "") };
  }

  // "(am) (nächsten) Freitag"
  const tage = WOCHENTAGE.map((t) => t.toLowerCase()).join("|");
  const re = new RegExp(`\\b(?:am\\s+|bis\\s+)?(nächste[nm]?\\s+|kommende[nm]?\\s+)?(${tage})\\b`, "i");
  if ((m = text.match(re))) {
    const ziel = WOCHENTAGE.findIndex((t) => t.toLowerCase() === m[2].toLowerCase());
    const jetzt = ausIso(heute).getDay();
    let diff = (ziel - jetzt + 7) % 7;
    if (diff === 0 || m[1]) diff = diff === 0 ? 7 : diff; // "Freitag" am Freitag = nächste Woche
    return { datum: plusTage(heute, diff), rest: text.replace(m[0], "") };
  }

  return { datum: null, rest: text };
}

function findeUhrzeit(text) {
  let m;
  // "um 15:30", "um 15.30 Uhr", "15 Uhr 30", "um 9"
  if ((m = text.match(/\b(?:um|gegen|ab)?\s*(\d{1,2})(?:[:.](\d{2}))?\s*uhr(?:\s*(\d{2}))?\b/i)) ||
      (m = text.match(/\b(?:um|gegen)\s+(\d{1,2})(?:[:.](\d{2}))?\b/i))) {
    const h = Number(m[1]);
    const min = Number(m[2] || m[3] || 0);
    if (h <= 23 && min <= 59) {
      return { uhrzeit: `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`, rest: text.replace(m[0], "") };
    }
  }
  if ((m = text.match(/\bhalbe?\s+(\d{1,2})\b/i))) {
    const h = (Number(m[1]) + 23) % 24;
    return { uhrzeit: `${String(h).padStart(2, "0")}:30`, rest: text.replace(m[0], "") };
  }
  return { uhrzeit: null, rest: text };
}

function findeDauer(text) {
  let m;
  if ((m = text.match(/\b(?:dauert\s+)?(?:etwa\s+|ca\.?\s+|ungefähr\s+)?(?:eine\s+)?halbe\s+stunde\b/i))) {
    return { dauer: 30, rest: text.replace(m[0], "") };
  }
  if ((m = text.match(/\b(?:dauert\s+)?(?:etwa\s+|ca\.?\s+|ungefähr\s+|für\s+)?(\w+(?:,\d)?)\s*(?:und\s+eine?\s+halbe\s+)?(stunden?|std\.?|h|minuten|min\.?)\b/i))) {
    const n = zahl(m[1]);
    if (n != null) {
      let dauer = /^(stunde|std|h)/i.test(m[2]) ? n * 60 : n;
      if (/und\s+eine?\s+halbe/i.test(m[0])) dauer += 30;
      return { dauer: Math.round(dauer), rest: text.replace(m[0], "") };
    }
  }
  return { dauer: null, rest: text };
}

function findePrioritaet(text) {
  if (/\b(dringend|sofort|asap|unbedingt|super wichtig|sehr wichtig|auf jeden fall|deadline)\b/i.test(text)) return "hoch";
  if (/\b(irgendwann|wenn zeit ist|wenn ich zeit habe|optional|nicht so wichtig|bei gelegenheit)\b/i.test(text)) return "niedrig";
  if (/\bwichtig\b/i.test(text)) return "hoch";
  return "mittel";
}

const KATEGORIEN = [
  ["Arbeit", /\b(meeting|kunde|büro|chef|präsentation|bericht|projekt|mail|e-mail|kollege|arbeit)\b/i],
  ["Gesundheit", /\b(arzt|zahnarzt|apotheke|training|gym|sport|joggen|termin beim)\b/i],
  ["Haushalt", /\b(wäsche|putzen|aufräumen|staubsaugen|spülen|müll|kochen|bad)\b/i],
  ["Einkauf", /\b(einkaufen|kaufen|besorgen|supermarkt|bestellen|rewe|edeka|aldi|lidl|dm)\b/i],
  ["Finanzen", /\b(steuer|rechnung|bank|überweisen|überweisung|versicherung|konto)\b/i],
  ["Privat", /\b(mama|papa|freund|geburtstag|anrufen|treffen|familie)\b/i],
];

function findeKategorie(text) {
  for (const [name, re] of KATEGORIEN) if (re.test(text)) return name;
  return "Allgemein";
}

// Füllwörter am Anfang weg, ersten Buchstaben groß.
function aufraeumen(text) {
  let t = text
    .replace(/\b(dauert|dringend|unbedingt|sofort|wichtig|bitte|noch|auch|irgendwann|ich muss|ich sollte|ich will|ich möchte|muss ich|sollte ich|nicht vergessen|und|dann|danach)\b/gi, " ")
    .replace(/\b(am|um|bis|ab|gegen)\s*(?=[,.]|$)/gi, " ")
    .replace(/\s{2,}/g, " ")
    .replace(/^[\s,–-]+|[\s,–-]+$/g, "")
    .replace(/^(die|der|das|den)\s+/i, "");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function lokalAuswerten(notiz) {
  const teile = notiz.split(TRENNER).map((s) => (s || "").trim()).filter((s) => s.length > 2);

  const aufgaben = teile.map((satz) => {
    let rest = satz;
    const d = findeDatum(rest); rest = d.rest;
    const u = findeUhrzeit(rest); rest = u.rest;
    const dz = findeDauer(rest); rest = dz.rest;
    const titel = aufraeumen(rest) || aufraeumen(satz);

    return {
      titel,
      stichpunkte: [satz.charAt(0).toUpperCase() + satz.slice(1)],
      prioritaet: findePrioritaet(satz),
      dauer_minuten: dz.dauer ?? 30,
      datum: d.datum ?? (u.uhrzeit ? heuteIso() : null),
      uhrzeit: u.uhrzeit,
      kategorie: findeKategorie(satz),
    };
  });

  return {
    zusammenfassung: `${aufgaben.length} Aufgabe${aufgaben.length === 1 ? "" : "n"} erkannt (Offline-Auswertung ohne KI).`,
    aufgaben,
    rueckfragen: aufgaben.some((a) => a.dauer_minuten === 30 && !/30|halbe/.test(a.stichpunkte[0]))
      ? ["Bei einigen Aufgaben habe ich keine Dauer gehört und 30 Minuten angenommen – pass sie bei Bedarf an."]
      : [],
  };
}
