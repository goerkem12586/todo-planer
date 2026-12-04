// To-Do Planer – Sprachnotiz rein, Plan raus, ab in den Kalender.

import { lokalAuswerten } from "./parser.js";
import { planen, nachTagen } from "./planer.js";
import { icsErstellen } from "./ics.js";
import { heuteIso, tagLabel, dauerText, ausIso, WOCHENTAGE, zuMinuten, ausMinuten } from "./datum.js";

// KI und Outlook werden erst geladen, wenn man sie braucht –
// so startet die App auch offline und ohne Einrichtung.
const ki = () => import("./ki.js");
const outlook = () => import("./outlook.js");

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

// ---------------------------------------------------------------- Speicher

const STANDARD = {
  tagStart: "08:00", tagEnde: "20:00",
  pauseAn: true, pauseStart: "12:30", pauseEnde: "13:15",
  puffer: "10", wochenende: false, erinnerung: "15",
  apiKey: "", ueberMich: "",
  clientId: "", outlookLesen: true, autoOutlook: false,
  zeitzone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Berlin",
};

const laden = (k, fallback) => {
  try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; }
};

let einst = { ...STANDARD, ...laden("todo.einst", {}) };
let aufgaben = laden("todo.aufgaben", []);
let letzteAuswertung = laden("todo.letzte", null);

function speichern() {
  localStorage.setItem("todo.einst", JSON.stringify(einst));
  localStorage.setItem("todo.aufgaben", JSON.stringify(aufgaben));
  localStorage.setItem("todo.letzte", JSON.stringify(letzteAuswertung));
}

const neueId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

// ---------------------------------------------------------------- Kleinkram

let toastTimer;
function toast(text, fehler = false) {
  const t = $("#toast");
  t.textContent = text;
  t.classList.toggle("fehler", fehler);
  t.classList.add("zeigen");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("zeigen"), fehler ? 6000 : 3200);
}

async function mitLadeanzeige(btn, arbeit) {
  btn.classList.add("laedt");
  btn.disabled = true;
  try { return await arbeit(); }
  finally { btn.classList.remove("laedt"); btn.disabled = false; }
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function fehlerText(e) {
  const m = e?.message || String(e);
  if (/401|authentication|invalid x-api-key/i.test(m)) return "Der API-Schlüssel stimmt nicht. Prüfe ihn in den Einstellungen.";
  if (/credit|billing|balance/i.test(m)) return "Dein Claude-Konto hat kein Guthaben. Lade es auf platform.claude.com auf.";
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return "Keine Verbindung. Bist du online?";
  if (/user_cancelled|popup_window_error|cancel/i.test(m)) return "Anmeldung abgebrochen.";
  return m;
}

// ---------------------------------------------------------------- Navigation

function gehZu(name) {
  $$(".view").forEach((v) => v.classList.toggle("on", v.id === "v-" + name));
  $$(".tab").forEach((t) => t.classList.toggle("on", t.dataset.geh === name));
  window.scrollTo({ top: 0 });
  if (name === "plan") zeichnePlan();
}

document.addEventListener("click", (e) => {
  const ziel = e.target.closest("[data-geh]");
  if (ziel) gehZu(ziel.dataset.geh);
});

// ---------------------------------------------------------------- Spracheingabe

const Erkennung = window.SpeechRecognition || window.webkitSpeechRecognition;
let erkennung = null;
let nimmtAuf = false;

function micStatus(text) { $("#mic-status").textContent = text; }

function aufnahmeStarten() {
  const feld = $("#notiz");
  const vorher = feld.value.trim();
  let fertig = "";

  erkennung = new Erkennung();
  erkennung.lang = "de-DE";
  erkennung.continuous = true;
  erkennung.interimResults = true;

  erkennung.onresult = (ev) => {
    let zwischen = "";
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      const r = ev.results[i];
      if (r.isFinal) fertig += r[0].transcript.trim() + ". ";
      else zwischen += r[0].transcript;
    }
    feld.value = [vorher, fertig + zwischen].filter(Boolean).join(vorher ? "\n" : "");
    feld.scrollTop = feld.scrollHeight;
  };

  erkennung.onerror = (ev) => {
    if (ev.error === "not-allowed") toast("Bitte erlaube den Mikrofonzugriff im Browser.", true);
    else if (ev.error !== "no-speech" && ev.error !== "aborted") toast("Spracherkennung: " + ev.error, true);
  };

  // Manche Browser (v. a. Safari) beenden die Aufnahme nach Sprechpausen von selbst.
  erkennung.onend = () => {
    if (nimmtAuf) {
      try { erkennung.start(); return; } catch { /* dann eben stoppen */ }
    }
    aufnahmeStoppen();
  };

  erkennung.start();
  nimmtAuf = true;
  $("#mic").classList.add("an");
  $("#mic").setAttribute("aria-label", "Aufnahme beenden");
  micStatus("Ich höre zu … tippe zum Beenden");
}

function aufnahmeStoppen() {
  nimmtAuf = false;
  try { erkennung?.stop(); } catch {}
  $("#mic").classList.remove("an");
  $("#mic").setAttribute("aria-label", "Aufnahme starten");
  micStatus($("#notiz").value.trim() ? "Fertig? Dann „Plan erstellen“ – oder weitersprechen." : "Tippen und sprechen");
}

if (Erkennung) {
  $("#mic").addEventListener("click", () => (nimmtAuf ? aufnahmeStoppen() : aufnahmeStarten()));
} else {
  $(".mic-box").classList.add("aus");
  micStatus("");
  $("#kein-mic").hidden = false;
}

$("#notiz").addEventListener("input", () => localStorage.setItem("todo.entwurf", $("#notiz").value));
$("#notiz").value = localStorage.getItem("todo.entwurf") || "";

$("#leeren").addEventListener("click", () => {
  $("#notiz").value = "";
  localStorage.removeItem("todo.entwurf");
  $("#notiz").focus();
});

function modusHinweis() {
  $("#modus-hinweis").innerHTML = einst.apiKey
    ? "Auswertung mit KI (Claude)."
    : 'Offline-Auswertung. Für bessere Ergebnisse den <a href="#" data-geh="einst">Claude-Schlüssel eintragen</a>.';
}

// ---------------------------------------------------------------- Plan erstellen

async function outlookBelegt() {
  if (!einst.clientId || !einst.outlookLesen) return {};
  try {
    const { belegteZeiten } = await outlook();
    const eigene = new Set(aufgaben.map((a) => a.outlookId).filter(Boolean));
    return await belegteZeiten(einst, heuteIso(), 30, eigene);
  } catch (e) {
    toast("Outlook-Termine konnten nicht gelesen werden: " + fehlerText(e), true);
    return {};
  }
}

async function neuVerteilen() {
  aufgaben = planen(aufgaben, einst, await outlookBelegt());
  speichern();
}

$("#planen").addEventListener("click", (e) => mitLadeanzeige(e.currentTarget, async () => {
  const notiz = $("#notiz").value.trim();
  if (!notiz) { toast("Sprich oder schreib erst ein paar To-Dos."); return; }
  if (nimmtAuf) aufnahmeStoppen();

  let ergebnis;
  try {
    if (einst.apiKey) {
      const { kiAuswerten } = await ki();
      ergebnis = await kiAuswerten(notiz, einst);
    } else {
      ergebnis = lokalAuswerten(notiz);
    }
  } catch (err) {
    toast(fehlerText(err) + " – ich werte stattdessen offline aus.", true);
    ergebnis = lokalAuswerten(notiz);
  }

  if (!ergebnis.aufgaben?.length) { toast("Ich konnte keine Aufgaben erkennen. Versuch es etwas ausführlicher."); return; }

  const neue = ergebnis.aufgaben.map((a) => ({
    ...a,
    id: neueId(),
    dauer_minuten: Math.max(5, Number(a.dauer_minuten) || 30),
    erledigt: false,
    fixiert: false,
    outlookId: null,
    erstellt: new Date().toISOString(),
  }));

  aufgaben = [...aufgaben, ...neue];
  letzteAuswertung = { zusammenfassung: ergebnis.zusammenfassung, rueckfragen: ergebnis.rueckfragen || [] };
  await neuVerteilen();

  $("#notiz").value = "";
  localStorage.removeItem("todo.entwurf");
  micStatus("Tippen und sprechen");
  gehZu("plan");
  toast(`${neue.length} Aufgabe${neue.length === 1 ? "" : "n"} eingeplant.`);

  if (einst.autoOutlook && einst.clientId) alleNachOutlook(neue.map((a) => a.id));
}));

// ---------------------------------------------------------------- Plan anzeigen

function zeichnePlan() {
  const offen = aufgaben.filter((a) => !a.erledigt);
  const heute = heuteIso();

  $("#plan-leer").hidden = aufgaben.length > 0;
  $("#frage-box").hidden = aufgaben.length === 0;
  $("#erledigte-weg").hidden = !aufgaben.some((a) => a.erledigt);
  $$("#alle-outlook, #ics, #neu-planen").forEach((b) => (b.hidden = aufgaben.length === 0));
  $("#stats").hidden = aufgaben.length === 0;

  $("#plan-titel").textContent = aufgaben.length
    ? offen.length ? `${offen.length} offen` : "Alles erledigt 🎉"
    : "Noch nichts geplant";

  $("#zusammenfassung").textContent = letzteAuswertung?.zusammenfassung || "";
  const fragen = letzteAuswertung?.rueckfragen || [];
  $("#rueckfragen").hidden = !fragen.length;
  $("#rueckfragen-liste").innerHTML = fragen.map((f) => `<li>${esc(f)}</li>`).join("");

  const heuteMin = offen.filter((a) => a.tag === heute).reduce((s, a) => s + a.dauer_minuten, 0);
  $("#stats").innerHTML = `
    <div class="stat"><b>${offen.filter((a) => a.tag === heute).length}</b><span>heute</span></div>
    <div class="stat"><b>${heuteMin ? dauerText(heuteMin) : "–"}</b><span>Zeit heute</span></div>
    <div class="stat"><b>${offen.filter((a) => a.prioritaet === "hoch").length}</b><span>dringend</span></div>`;

  $("#tage").innerHTML = nachTagen(aufgaben).map(({ tag, aufgaben: liste }) => {
    const summe = liste.filter((a) => !a.erledigt).reduce((s, a) => s + a.dauer_minuten, 0);
    const kopf = tag === "ohne" ? "Noch ohne Platz" : tagLabel(tag);
    const unter = tag === "ohne" ? "kein freies Zeitfenster in den nächsten 30 Tagen" : summe ? dauerText(summe) : "";
    return `
      <div class="tag-kopf"><h2>${esc(kopf)}</h2><span>${unter}</span></div>
      <div class="group">${liste.map(zeile).join("")}</div>`;
  }).join("");

  const anzahlHeute = offen.filter((a) => a.tag === heute).length;
  $("#badge").hidden = !anzahlHeute;
  $("#badge").textContent = anzahlHeute;
}

function zeile(a) {
  const zeit = a.start
    ? `${a.start}<small>${a.ende}</small>`
    : "–";
  const punkte = (a.stichpunkte || []).filter((p) => p && p.toLowerCase() !== a.titel.toLowerCase());
  return `
    <div class="aufgabe ${a.erledigt ? "erledigt" : ""}" data-id="${a.id}">
      <div class="links">
        <span class="prio-strich ${a.prioritaet}"></span>
        <input type="checkbox" data-aktion="erledigt" ${a.erledigt ? "checked" : ""} aria-label="Erledigt">
      </div>
      <div>
        <h4>${esc(a.titel)}</h4>
        ${punkte.length ? `<ul>${punkte.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}
        <div class="meta">
          <span class="pill">${dauerText(a.dauer_minuten)}</span>
          ${a.prioritaet === "hoch" ? '<span class="pill hoch">dringend</span>' : ""}
          ${a.prioritaet === "niedrig" ? '<span class="pill niedrig">kann warten</span>' : ""}
          ${a.kategorie ? `<span class="pill">${esc(a.kategorie)}</span>` : ""}
          ${a.uhrzeit ? '<span class="pill">fester Termin</span>' : ""}
          ${a.outlookId ? '<span class="pill outlook">in Outlook</span>' : ""}
        </div>
      </div>
      <div class="rechts">
        <span class="zeit">${zeit}</span>
        <button class="icon-btn" data-aktion="bearbeiten" aria-label="Bearbeiten">Bearbeiten</button>
        ${a.tag && !a.erledigt ? `<button class="icon-btn" data-aktion="outlook" aria-label="In Outlook eintragen">${a.outlookId ? "Aktualisieren" : "→ Outlook"}</button>` : ""}
      </div>
    </div>`;
}

$("#tage").addEventListener("click", async (e) => {
  const knopf = e.target.closest("[data-aktion]");
  if (!knopf) return;
  const a = aufgaben.find((x) => x.id === knopf.closest(".aufgabe").dataset.id);
  if (!a) return;

  if (knopf.dataset.aktion === "erledigt") {
    a.erledigt = knopf.checked;
    speichern();
    zeichnePlan();
  } else if (knopf.dataset.aktion === "bearbeiten") {
    bearbeiten(a);
  } else if (knopf.dataset.aktion === "outlook") {
    await mitLadeanzeige(knopf, () => nachOutlook([a]));
  }
});

// ---------------------------------------------------------------- Bearbeiten

let inBearbeitung = null;

function bearbeiten(a) {
  inBearbeitung = a;
  const f = $("#dlg-form");
  f.titel.value = a.titel;
  f.stichpunkte.value = (a.stichpunkte || []).join("\n");
  f.tag.value = a.tag || "";
  f.start.value = a.start || "";
  f.dauer_minuten.value = a.dauer_minuten;
  f.prioritaet.value = a.prioritaet;
  f.kategorie.value = a.kategorie || "";
  $("#dlg").showModal();
}

$("#dlg").addEventListener("close", async () => {
  const a = inBearbeitung;
  const wahl = $("#dlg").returnValue;
  inBearbeitung = null;
  if (!a) return;

  if (wahl === "loeschen") {
    if (a.outlookId && confirm("Auch den Termin in Outlook löschen?")) {
      try { await (await outlook()).ausOutlookLoeschen(a, einst); } catch {}
    }
    aufgaben = aufgaben.filter((x) => x.id !== a.id);
  } else if (wahl === "speichern") {
    const f = $("#dlg-form");
    a.titel = f.titel.value.trim() || a.titel;
    a.stichpunkte = f.stichpunkte.value.split("\n").map((s) => s.trim()).filter(Boolean);
    a.dauer_minuten = Math.max(5, Number(f.dauer_minuten.value) || a.dauer_minuten);
    a.prioritaet = f.prioritaet.value;
    a.kategorie = f.kategorie.value.trim();
    if (f.tag.value && f.start.value) {
      // Von Hand gesetzte Zeit bleibt beim Neu-Verteilen stehen.
      a.tag = f.tag.value;
      a.start = f.start.value;
      a.ende = ausMinuten(Math.min(zuMinuten(a.start) + a.dauer_minuten, 24 * 60 - 1));
      a.fixiert = true;
      a.ungeplant = false;
    } else {
      a.fixiert = false;
      a.datum = f.tag.value || null;
      a.uhrzeit = null;
      await neuVerteilen();
    }
    if (a.outlookId) nachOutlook([a], true);
  } else {
    return;
  }
  speichern();
  zeichnePlan();
});

// ---------------------------------------------------------------- Outlook & Export

async function nachOutlook(liste, leise = false) {
  if (!einst.clientId) {
    toast("Outlook ist noch nicht eingerichtet – ich lade dir stattdessen eine .ics-Datei herunter.");
    icsHerunterladen(liste);
    return;
  }
  try {
    const { inOutlookEintragen } = await outlook();
    let ok = 0;
    for (const a of liste) {
      if (!a.tag || !a.start || a.erledigt) continue;
      a.outlookId = await inOutlookEintragen(a, einst);
      a.fixiert = true; // steht jetzt im Kalender, also nicht mehr verschieben
      ok++;
      speichern();
    }
    zeichnePlan();
    if (!leise) toast(ok ? `${ok} Termin${ok === 1 ? "" : "e"} in Outlook eingetragen.` : "Nichts zum Eintragen.");
  } catch (e) {
    toast("Outlook: " + fehlerText(e), true);
  }
}

function alleNachOutlook(ids) {
  const liste = aufgaben.filter((a) => !a.erledigt && a.tag && (!ids || ids.includes(a.id)));
  return nachOutlook(liste);
}

$("#alle-outlook").addEventListener("click", (e) => mitLadeanzeige(e.currentTarget, () => alleNachOutlook()));

async function icsHerunterladen(liste) {
  const ics = icsErstellen(liste.filter((a) => !a.erledigt), einst);
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: `todo-plan-${heuteIso()}.ics` });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

$("#ics").addEventListener("click", () => icsHerunterladen(aufgaben).catch((e) => toast(fehlerText(e), true)));

$("#neu-planen").addEventListener("click", (e) => mitLadeanzeige(e.currentTarget, async () => {
  await neuVerteilen();
  zeichnePlan();
  toast("Offene Aufgaben neu verteilt. Bereits eingetragene Termine bleiben, wo sie sind.");
}));

$("#erledigte-weg").addEventListener("click", () => {
  aufgaben = aufgaben.filter((a) => !a.erledigt);
  speichern();
  zeichnePlan();
});

// ---------------------------------------------------------------- Assistent

$("#frage-los").addEventListener("click", (e) => mitLadeanzeige(e.currentTarget, async () => {
  const frage = $("#frage").value.trim();
  if (!frage) return;
  const box = $("#antwort");
  if (!einst.apiKey) {
    box.hidden = false;
    box.textContent = "Für Fragen an den Assistenten brauche ich einen Claude API-Schlüssel (Einstellungen → KI-Auswertung).";
    return;
  }
  try {
    const { kiFragen } = await ki();
    const plan = aufgaben.filter((a) => !a.erledigt).map(({ titel, tag, start, ende, prioritaet, dauer_minuten, stichpunkte }) =>
      ({ titel, tag, start, ende, prioritaet, dauer_minuten, stichpunkte }));
    box.textContent = await kiFragen(frage, plan, einst);
    box.hidden = false;
    $("#frage").value = "";
  } catch (err) {
    toast(fehlerText(err), true);
  }
}));
$("#frage").addEventListener("keydown", (e) => { if (e.key === "Enter") $("#frage-los").click(); });

// ---------------------------------------------------------------- Einstellungen

function einstellungenFuellen() {
  $$("[data-e]").forEach((el) => {
    const wert = einst[el.dataset.e];
    if (el.type === "checkbox") el.checked = !!wert;
    else el.value = wert ?? "";
  });
  $("#redirect-uri").textContent = new URL("auth.html", location.href).href;
}

$$("[data-e]").forEach((el) => el.addEventListener("change", () => {
  einst[el.dataset.e] = el.type === "checkbox" ? el.checked : el.value.trim();
  speichern();
  modusHinweis();
  if (el.dataset.e === "clientId") outlookStatus();
}));

async function outlookStatus() {
  const s = $("#outlook-status");
  if (!einst.clientId) { s.textContent = "Noch nicht eingerichtet."; $("#outlook-login").textContent = "Mit Outlook verbinden"; return; }
  const konto = await (await outlook()).outlookKonto(einst.clientId).catch(() => null);
  s.textContent = konto ? `Verbunden als ${konto}.` : "Client-ID gespeichert – jetzt verbinden.";
  $("#outlook-login").textContent = konto ? "Abmelden" : "Mit Outlook verbinden";
  $("#outlook-login").dataset.verbunden = konto ? "1" : "";
}

$("#outlook-login").addEventListener("click", (e) => mitLadeanzeige(e.currentTarget, async () => {
  if (!einst.clientId) { toast("Trag zuerst die Client-ID ein (siehe Anleitung)."); return; }
  try {
    const o = await outlook();
    if (e.currentTarget.dataset.verbunden) await o.outlookAbmelden(einst.clientId);
    else toast(`Verbunden als ${await o.outlookAnmelden(einst.clientId)}.`);
  } catch (err) {
    toast("Outlook: " + fehlerText(err), true);
  }
  outlookStatus();
}));

$("#export").addEventListener("click", () => {
  // Schlüssel bleiben draußen, damit das Backup gefahrlos geteilt werden kann.
  const { apiKey, clientId, ...rest } = einst;
  const daten = JSON.stringify({ version: 1, einst: rest, aufgaben }, null, 2);
  const url = URL.createObjectURL(new Blob([daten], { type: "application/json" }));
  Object.assign(document.createElement("a"), { href: url, download: `todo-backup-${heuteIso()}.json` }).click();
});

$("#import").addEventListener("change", async (e) => {
  const datei = e.target.files[0];
  if (!datei) return;
  try {
    const daten = JSON.parse(await datei.text());
    if (!Array.isArray(daten.aufgaben)) throw new Error();
    aufgaben = daten.aufgaben;
    einst = { ...einst, ...daten.einst };
    speichern();
    einstellungenFuellen();
    toast(`${aufgaben.length} Aufgaben geladen.`);
  } catch {
    toast("Das ist keine gültige Backup-Datei.", true);
  }
  e.target.value = "";
});

$("#alles-weg").addEventListener("click", () => {
  if (!confirm("Wirklich alle Aufgaben löschen? Termine in Outlook bleiben bestehen.")) return;
  aufgaben = [];
  letzteAuswertung = null;
  speichern();
  zeichnePlan();
  toast("Alles gelöscht.");
});

// ---------------------------------------------------------------- Start

{
  const d = ausIso(heuteIso());
  $("#heute").textContent = `${WOCHENTAGE[d.getDay()]}, ${d.toLocaleDateString("de-DE", { day: "numeric", month: "long" })}`;
}
einstellungenFuellen();
modusHinweis();
zeichnePlan();
if (einst.clientId) outlookStatus(); else $("#outlook-status").textContent = "Noch nicht eingerichtet.";
if (aufgaben.some((a) => !a.erledigt)) gehZu("plan");

if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
