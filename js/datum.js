// Kleine Datums-Helfer. Alles in lokaler Zeit gerechnet, gespeichert als "YYYY-MM-DD" bzw. "HH:MM".

export const WOCHENTAGE = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
const MONATE = ["Jan", "Feb", "März", "Apr", "Mai", "Juni", "Juli", "Aug", "Sep", "Okt", "Nov", "Dez"];

const zwei = (n) => String(n).padStart(2, "0");

export function isoTag(d) {
  return `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
}

export function heuteIso() {
  return isoTag(new Date());
}

export function plusTage(iso, n) {
  const d = ausIso(iso);
  d.setDate(d.getDate() + n);
  return isoTag(d);
}

export function ausIso(iso) {
  const [j, m, t] = iso.split("-").map(Number);
  return new Date(j, m - 1, t);
}

// "14:30" -> 870
export function zuMinuten(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + (m || 0);
}

// 870 -> "14:30"
export function ausMinuten(min) {
  return `${zwei(Math.floor(min / 60))}:${zwei(min % 60)}`;
}

export function istWochenende(iso) {
  const t = ausIso(iso).getDay();
  return t === 0 || t === 6;
}

// Überschrift für einen Tag: "Heute", "Morgen" oder "Mittwoch, 9. Dez"
export function tagLabel(iso) {
  const heute = heuteIso();
  if (iso === heute) return "Heute";
  if (iso === plusTage(heute, 1)) return "Morgen";
  const d = ausIso(iso);
  return `${WOCHENTAGE[d.getDay()]}, ${d.getDate()}. ${MONATE[d.getMonth()]}`;
}

export function dauerText(min) {
  if (min < 60) return `${min} Min`;
  const h = Math.floor(min / 60);
  const r = min % 60;
  return r ? `${h} Std ${r} Min` : `${h} Std`;
}

// Date-Objekt aus Tag + Uhrzeit (lokal)
export function zeitpunkt(iso, hhmm) {
  const d = ausIso(iso);
  const m = zuMinuten(hhmm);
  d.setHours(Math.floor(m / 60), m % 60, 0, 0);
  return d;
}
