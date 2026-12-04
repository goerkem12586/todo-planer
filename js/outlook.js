// Outlook-Kalender über Microsoft Graph.
// Braucht eine (kostenlose) App-Registrierung in Microsoft Entra / Azure – siehe ANLEITUNG.md.
// Ohne Registrierung bleibt der .ics-Export (unten), den Outlook per Doppelklick importiert.

import { PublicClientApplication } from "https://esm.sh/@azure/msal-browser@3.30.0";
import { zeitpunkt, isoTag } from "./datum.js";

const SCOPES = ["Calendars.ReadWrite"];
const GRAPH = "https://graph.microsoft.com/v1.0";

let msal = null;
let msalFuer = null;

async function app(clientId) {
  if (!clientId) throw new Error("Für Outlook fehlt noch die Client-ID (Einstellungen → Outlook).");
  if (msal && msalFuer === clientId) return msal;
  msal = new PublicClientApplication({
    auth: {
      clientId,
      authority: "https://login.microsoftonline.com/common",
      // Eigene leere Seite für das Login-Popup, damit dort nicht die ganze App startet.
      redirectUri: new URL("auth.html", location.href).href,
    },
    cache: { cacheLocation: "localStorage" },
  });
  await msal.initialize();
  await msal.handleRedirectPromise().catch(() => null);
  msalFuer = clientId;
  return msal;
}

async function token(clientId) {
  const m = await app(clientId);
  let konto = m.getAllAccounts()[0];
  if (!konto) {
    const login = await m.loginPopup({ scopes: SCOPES, prompt: "select_account" });
    konto = login.account;
  }
  try {
    return (await m.acquireTokenSilent({ scopes: SCOPES, account: konto })).accessToken;
  } catch {
    return (await m.acquireTokenPopup({ scopes: SCOPES, account: konto })).accessToken;
  }
}

export async function outlookKonto(clientId) {
  if (!clientId) return null;
  try {
    return (await app(clientId)).getAllAccounts()[0]?.username ?? null;
  } catch {
    return null;
  }
}

export async function outlookAnmelden(clientId) {
  await token(clientId);
  return outlookKonto(clientId);
}

export async function outlookAbmelden(clientId) {
  const m = await app(clientId);
  const konto = m.getAllAccounts()[0];
  if (konto) await m.logoutPopup({ account: konto });
}

async function graph(clientId, pfad, optionen = {}) {
  const res = await fetch(GRAPH + pfad, {
    ...optionen,
    headers: {
      Authorization: `Bearer ${await token(clientId)}`,
      "Content-Type": "application/json",
      Prefer: `outlook.timezone="${Intl.DateTimeFormat().resolvedOptions().timeZone}"`,
      ...optionen.headers,
    },
  });
  if (res.status === 204) return null;
  const daten = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(daten.error?.message || `Outlook antwortet mit Fehler ${res.status}`);
  return daten;
}

function lokalOhneZone(d) {
  // Graph will "2026-12-04T09:30:00" + timeZone separat
  return `${isoTag(d)}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:00`;
}

function eventAus(a, einst) {
  const html = a.stichpunkte?.length
    ? `<ul>${a.stichpunkte.map((s) => `<li>${s.replace(/</g, "&lt;")}</li>`).join("")}</ul>`
    : "";
  return {
    subject: a.titel,
    body: { contentType: "HTML", content: `${html}<p style="color:#888">Priorität: ${a.prioritaet} · aus der To-Do-App</p>` },
    start: { dateTime: lokalOhneZone(zeitpunkt(a.tag, a.start)), timeZone: einst.zeitzone },
    end: { dateTime: lokalOhneZone(zeitpunkt(a.tag, a.ende)), timeZone: einst.zeitzone },
    categories: [a.kategorie].filter(Boolean),
    importance: a.prioritaet === "hoch" ? "high" : a.prioritaet === "niedrig" ? "low" : "normal",
    isReminderOn: Number(einst.erinnerung) > 0,
    reminderMinutesBeforeStart: Number(einst.erinnerung) || 0,
    showAs: "busy",
  };
}

// Legt den Termin an oder aktualisiert ihn, wenn er schon in Outlook ist. Gibt die Outlook-ID zurück.
export async function inOutlookEintragen(a, einst) {
  const body = JSON.stringify(eventAus(a, einst));
  if (a.outlookId) {
    try {
      await graph(einst.clientId, `/me/events/${a.outlookId}`, { method: "PATCH", body });
      return a.outlookId;
    } catch {
      // Termin wurde in Outlook gelöscht -> neu anlegen
    }
  }
  const neu = await graph(einst.clientId, "/me/events", { method: "POST", body });
  return neu.id;
}

export async function ausOutlookLoeschen(a, einst) {
  if (!a.outlookId) return;
  await graph(einst.clientId, `/me/events/${a.outlookId}`, { method: "DELETE" }).catch(() => null);
}

// Belegte Zeiten der nächsten Tage, damit der Planer nicht in bestehende Termine plant.
// Eigene, schon eingetragene To-Dos werden übersprungen (die kennt der Planer selbst).
export async function belegteZeiten(einst, vonIso, tage, eigeneIds) {
  const von = zeitpunkt(vonIso, "00:00");
  const bis = new Date(von);
  bis.setDate(bis.getDate() + tage);

  const q = `startDateTime=${von.toISOString()}&endDateTime=${bis.toISOString()}&$select=subject,start,end,showAs,isAllDay&$top=500`;
  const daten = await graph(einst.clientId, `/me/calendarView?${q}`);

  const belegt = {};
  for (const e of daten.value || []) {
    if (eigeneIds.has(e.id) || e.showAs === "free" || e.isAllDay) continue;
    // Graph liefert "2026-12-04T09:00:00.0000000" in lokaler Zeit (siehe Prefer-Header)
    const s = new Date(e.start.dateTime.slice(0, 19));
    const en = new Date(e.end.dateTime.slice(0, 19));
    const tag = isoTag(s);
    const ende = isoTag(en) === tag ? en.getHours() * 60 + en.getMinutes() : 24 * 60;
    (belegt[tag] ||= []).push([s.getHours() * 60 + s.getMinutes(), ende]);
  }
  return belegt;
}
