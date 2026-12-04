// KI-Auswertung über die Claude API (Anthropic).
// Der API-Schlüssel liegt nur im localStorage dieses Geräts und geht direkt an api.anthropic.com.

import Anthropic from "https://esm.sh/@anthropic-ai/sdk@1.17.0";
import { heuteIso, WOCHENTAGE, ausIso } from "./datum.js";

const MODELL = "claude-opus-5-5";

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["zusammenfassung", "aufgaben", "rueckfragen"],
  properties: {
    zusammenfassung: { type: "string" },
    aufgaben: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["titel", "stichpunkte", "prioritaet", "dauer_minuten", "datum", "uhrzeit", "kategorie"],
        properties: {
          titel: { type: "string" },
          stichpunkte: { type: "array", items: { type: "string" } },
          prioritaet: { type: "string", enum: ["hoch", "mittel", "niedrig"] },
          dauer_minuten: { type: "integer" },
          datum: { anyOf: [{ type: "string" }, { type: "null" }] },
          uhrzeit: { anyOf: [{ type: "string" }, { type: "null" }] },
          kategorie: { type: "string" },
        },
      },
    },
    rueckfragen: { type: "array", items: { type: "string" } },
  },
};

function systemText(einst) {
  const heute = heuteIso();
  const tag = WOCHENTAGE[ausIso(heute).getDay()];
  return `Du bist ein persönlicher Planungsassistent. Der Nutzer diktiert dir eine Sprachnotiz mit seinen To-Dos (Spracherkennung, also evtl. mit Tippfehlern, Füllwörtern und ohne Satzzeichen).

Heute ist ${tag}, der ${heute}. Zeitzone: ${einst.zeitzone}. Arbeitszeit des Nutzers: ${einst.tagStart}–${einst.tagEnde} Uhr.
${einst.ueberMich ? `Infos über den Nutzer: ${einst.ueberMich}\n` : ""}
Deine Aufgabe:
- Zerlege die Notiz in einzelne, konkrete Aufgaben. Eine Aufgabe = eine Sache, die man abhaken kann.
- titel: kurz und mit Verb, z. B. "Zahnarzt anrufen und Termin vereinbaren".
- stichpunkte: 1–5 knappe, hilfreiche Stichpunkte (Details aus der Notiz, sinnvolle Teilschritte, was mitzunehmen/vorzubereiten ist). Nichts erfinden, was der Nutzer nicht meinen könnte.
- prioritaet: "hoch" bei Fristen, "dringend", "wichtig"; "niedrig" bei "irgendwann"; sonst "mittel".
- dauer_minuten: genannte Dauer übernehmen, sonst realistisch schätzen (in 15-Minuten-Schritten, mindestens 15).
- datum: "YYYY-MM-DD", wenn ein Tag genannt oder eindeutig gemeint ist ("morgen", "Freitag", "bis Ende der Woche" = letzter Werktag dieser Woche). Sonst null.
- uhrzeit: "HH:MM" nur bei fester Uhrzeit (Termin). Sonst null.
- kategorie: ein Wort, z. B. Arbeit, Haushalt, Einkauf, Gesundheit, Finanzen, Privat, Uni.
- Einkäufe für denselben Laden zu einer Aufgabe zusammenfassen, die einzelnen Artikel als Stichpunkte.
- zusammenfassung: 1–2 Sätze, was ansteht.
- rueckfragen: kurze Fragen, wenn etwas wirklich unklar ist (z. B. fehlende Uhrzeit bei einem Termin). Sonst leere Liste.
Antworte auf Deutsch.`;
}

function client(apiKey) {
  return new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
}

function textAus(antwort) {
  if (antwort.stop_reason === "refusal") {
    throw new Error("Die KI hat diese Anfrage abgelehnt. Formuliere die Notiz bitte etwas anders.");
  }
  return antwort.content.filter((b) => b.type === "text").map((b) => b.text).join("");
}

export async function kiAuswerten(notiz, einst) {
  const antwort = await client(einst.apiKey).beta.messages.create({
    model: MODELL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
    system: systemText(einst),
    messages: [{ role: "user", content: notiz }],
  });
  return JSON.parse(textAus(antwort));
}

// Freie Frage an den Assistenten, mit dem aktuellen Plan als Kontext.
export async function kiFragen(frage, plan, einst) {
  const antwort = await client(einst.apiKey).beta.messages.create({
    model: MODELL,
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low" },
    system: `${systemText(einst)}

Jetzt stellt der Nutzer dir eine Frage zu seinem Plan oder zur App. Antworte kurz, freundlich und konkret (max. 6 Sätze oder eine kurze Liste). Kein Markdown außer "- " für Listen.

Aktueller Plan (JSON):
${JSON.stringify(plan)}`,
    messages: [{ role: "user", content: frage }],
  });
  return textAus(antwort);
}
