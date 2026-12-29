// Data point time travel, the pure part: how one record's versions become a story, a slider, two cards, a change list and
// the two-clocks grid. Nothing here fetches; the component feeds it what the service answered.
import { utcToZone, whenSaid, zoneName } from "./integration360Rewind.js";

export const KIND_WORD = {
  original: "original delivery", "re-delivery": "re-delivered", correction: "corrected", "change feed": "change feed",
  "change feed, no difference": "re-sent, no change",
};

/** "ACCOUNT_NUMBER=ACCT-2048;INSTRUMENT_ID=7711" -> { ACCOUNT_NUMBER: "ACCT-2048", INSTRUMENT_ID: "7711" } */
export function parseKey(text) {
  const out = {};
  String(text || "").split(";").forEach((part) => {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim().toUpperCase()] = part.slice(i + 1).trim();
  });
  return out;
}

export function keyText(obj, cols) {
  return (cols || Object.keys(obj || {})).filter((c) => obj && obj[c] !== undefined && obj[c] !== null && String(obj[c]) !== "").map((c) => `${c}=${obj[c]}`).join(";");
}

/** A value for the eye: thousands separators, up to four decimals, dates and text as they are. */
export function fmtVal(v) {
  if (v === null || v === undefined || v === "") return "·";
  if (typeof v === "number") {
    const s = Math.abs(v) >= 1 ? v.toLocaleString("en-US", { maximumFractionDigits: 4 }) : String(v);
    return s;
  }
  const t = String(v);
  return /^\d{4}-\d{2}-\d{2}T00:00:00$/.test(t) ? t.slice(0, 10) : t;
}

/** The colour family of a version, in the Rewind palette's words. */
export function versionTone(v) {
  if (!v) return "idle";
  if (v.kind === "correction") return "mark";
  if (v.kind === "original") return v.late ? "waiting" : "complete";
  if (v.kind === "re-delivery") return "landed";
  return "idle";
}

export function versionWord(v) {
  if (!v) return "";
  const parts = [KIND_WORD[v.kind] || v.kind];
  if (v.late) parts.push("late");
  if (v.backfill) parts.push("backfill");
  return parts.join(" · ");
}

/** The moments of the slider: one per version, on the zone's clock, then "now". */
export function moments(result, tz) {
  const vs = (result && result.versions) || [];
  const out = vs.map((v, i) => ({ i, at: utcToZone(v.known_at, tz), label: `v${v.n} · ${versionWord(v)}`, tone: versionTone(v), exact: v.known_at_exact !== false }));
  return out;
}

/** The values as the hub knew them at version index i (the latest version at or before it). */
export function standing(result, i) {
  const vs = (result && result.versions) || [];
  if (!vs.length) return null;
  const k = Math.max(0, Math.min(vs.length - 1, i == null ? vs.length - 1 : i));
  return vs[k];
}

/** Which measures differ between the standing version and the row now. */
export function nowDiffers(result, i) {
  const v = standing(result, i);
  const now = result && result.now && result.now.values;
  if (!v || !now) return [];
  return (result.measures || []).filter((m) => String(v.values[m] ?? "") !== String(now[m] ?? ""));
}

/** One sentence that reads the whole history, measure-first. */
export function sentence(result, tz) {
  if (!result) return "";
  const vs = result.versions || [];
  const key = Object.entries(result.key || {}).map(([k, v]) => `${k.toLowerCase().replace(/_/g, " ")} ${v}`).join(", ");
  const m = (result.measures || [])[0];
  if (!vs.length) return `${result.name || result.dataset} · ${key} · ${result.business_date}: no version in the files for this key. ${result.now && result.now.values ? "Stage 2 holds a row the files do not explain." : "Nothing in stage 2 either."}`;
  const first = vs[0];
  const parts = [`${vs.length} version${vs.length === 1 ? "" : "s"}.`];
  parts.push(`${KIND_WORD[first.kind] || first.kind} ${m ? fmtVal(first.values[m]) + " " + m.toLowerCase().replace(/_/g, " ") : ""} from ${first.feed || first.table}${first.file && first.file.row != null ? ` row ${fmtVal(first.file.row)}` : ""}, known ${whenSaid(utcToZone(first.known_at, tz))}${first.late ? " (late)" : ""}.`);
  vs.slice(1).forEach((v) => {
    const ch = v.changes.find((c) => c.column === m) || v.changes[0];
    if (v.kind === "correction" && !ch && v.adjustment && v.adjustment.type) parts.push(`the file states it corrected ${v.adjustment.type.toLowerCase().replace(/_/g, " ")} ${fmtVal(v.adjustment.from)} → ${fmtVal(v.adjustment.to)} (${v.feed || v.table}, file of ${v.row_business_date}), known ${whenSaid(utcToZone(v.known_at, tz))}.`);
    else if (v.kind === "correction" && ch) parts.push(`${ch.column.toLowerCase().replace(/_/g, " ")} ${fmtVal(ch.from)} → ${fmtVal(ch.to)} by ${v.feed || v.table} (file of ${v.row_business_date}), known ${whenSaid(utcToZone(v.known_at, tz))}${v.backfill ? ", a backfill" : ""}.`);
    else parts.push(`${versionWord(v)} ${whenSaid(utcToZone(v.known_at, tz))}.`);
  });
  if (result.now) {
    if (!result.now.values) parts.push("Stage 2 has no row for this key on the date.");
    else parts.push(result.now.differs_from_latest ? "Stage 2 now differs from the latest file: something else wrote it." : "Stage 2 now agrees with the latest file.");
  }
  return parts.join(" ");
}

/** Every change, flattened for a table: version, when, file, column, from, to. */
export function changeRows(result, tz) {
  const out = [];
  ((result && result.versions) || []).forEach((v) => {
    const base = { n: v.n, kind: v.kind, word: versionWord(v), at: utcToZone(v.known_at, tz), feed: v.feed || v.table, file: v.file && v.file.name, row: v.file && v.file.row, business_date: v.row_business_date };
    v.changes.forEach((c) => out.push({ ...base, column: c.column, from: c.from, to: c.to, stated: false }));
    // what the file itself says it corrected (ADJUSTMENT_TYPE, old, new), when that is not already a measured change
    if (v.adjustment && v.adjustment.type && !v.changes.some((c) => c.column === v.adjustment.type)) {
      out.push({ ...base, column: v.adjustment.type, from: v.adjustment.from, to: v.adjustment.to, stated: true });
    }
  });
  return out;
}

/** The two clocks: columns are business dates (one result per date), rows are the days the hub knew something; a cell is the
 *  value of `measure` as known at the end of that day, marked when it differs from the day before. */
export function twoClocks(resultsByDate, measure, tz) {
  const dates = Object.keys(resultsByDate || {}).sort();
  const days = new Set();
  dates.forEach((d) => ((resultsByDate[d] && resultsByDate[d].versions) || []).forEach((v) => days.add(String(utcToZone(v.known_at, tz)).slice(0, 10))));
  const rows = [...days].sort();
  const grid = rows.map((day) => ({
    day,
    cells: dates.map((d) => {
      const vs = ((resultsByDate[d] && resultsByDate[d].versions) || []).filter((v) => String(utcToZone(v.known_at, tz)).slice(0, 10) <= day);
      const v = vs[vs.length - 1];
      return v ? { value: v.values[measure], n: v.n, kind: v.kind } : null;
    }),
  }));
  grid.forEach((r, i) => r.cells.forEach((c, j) => {
    if (!c) return;
    const prev = i > 0 ? grid[i - 1].cells[j] : null;
    c.changed = !!prev && String(prev.value ?? "") !== String(c.value ?? "");
    c.first = !prev;
  }));
  return { dates, rows: grid, zone: zoneName(tz) };
}
