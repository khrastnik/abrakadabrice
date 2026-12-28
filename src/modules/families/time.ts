/** Časi v Europe/Ljubljana (CLAUDE.md), z upoštevanjem poletnega in zimskega časa. */
export const TZ = "Europe/Ljubljana";

function parts(d: Date, tz: string) {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const o: Record<string, string> = {};
  for (const p of f.formatToParts(d)) o[p.type] = p.value;
  return o;
}

/** Datum (YYYY-MM-DD) v dani časovni coni. */
export function localDate(d: Date, tz = TZ): string {
  const p = parts(d, tz);
  return `${p.year}-${p.month}-${p.day}`;
}

/** Ura (HH:MM) v dani časovni coni. */
export function localTime(d: Date, tz = TZ): string {
  const p = parts(d, tz);
  return `${p.hour}:${p.minute}`;
}

function offsetMs(utcMs: number, tz: string): number {
  const p = parts(new Date(utcMs), tz);
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

/** Lokalni datum in ura → trenutek v UTC (ISO). */
export function zonedToUtc(date: string, hhmm: string, tz = TZ): string {
  const [y, m, d] = date.split("-").map(Number);
  const [h, mi] = hhmm.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  let utc = guess - offsetMs(guess, tz);
  utc = guess - offsetMs(utc, tz);
  return new Date(utc).toISOString();
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** „19.40“, „1940“, „20“, „ob 20h“ → „HH:MM“ ali null. */
export function parseTime(input: string): string | null {
  const m = input.trim().match(/^(?:ob\s+)?(\d{1,2})(?:\s?[.:h]?\s?(\d{2}))?\s*(?:h|ur|uri)?\.?$/i);
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2] ?? 0);
  if (h > 23 || mi > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(mi).padStart(2, "0")}`;
}

export const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** PRD: dostava nikoli pred 18:00 in nikoli po 21:45; izbira ure 18:00–21:30. */
export const EARLIEST = "18:00";
export const LATEST_SEND = "21:45";
export const LATEST_CHOICE = "21:30";

export function formatSlDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return `${d}. ${m}. ${y}`;
}
