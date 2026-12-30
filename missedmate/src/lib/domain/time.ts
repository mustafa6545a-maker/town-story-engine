import type { DayKey, OpeningHours } from "./types";

export const TZ = "Europe/London";
export const DAY_KEYS: DayKey[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
export const DAY_NAMES: Record<DayKey, string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };

export const DEFAULT_HOURS: OpeningHours = {
  mon: { closed: false, open: "08:00", close: "18:00" }, tue: { closed: false, open: "08:00", close: "18:00" },
  wed: { closed: false, open: "08:00", close: "18:00" }, thu: { closed: false, open: "08:00", close: "18:00" },
  fri: { closed: false, open: "08:00", close: "18:00" }, sat: { closed: true, open: "09:00", close: "13:00" },
  sun: { closed: true, open: "09:00", close: "13:00" },
};

function londonParts(at: Date) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "short", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(at).map((x) => [x.type, x.value]),
  );
  return { day: p.weekday.toLowerCase().slice(0, 3) as DayKey, date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

export const londonDate = (at: Date | string) => londonParts(new Date(at)).date;

export function isOpen(hours: OpeningHours, at: Date = new Date()): boolean {
  const { day, time } = londonParts(at);
  const h = hours[day];
  return !!h && !h.closed && time >= h.open && time < h.close;
}

/** Automated follow-ups go out only while the business is open, and never before 8am or after 8pm. */
export function canSendFollowUp(hours: OpeningHours, at: Date = new Date()): boolean {
  const { time } = londonParts(at);
  return isOpen(hours, at) && time >= "08:00" && time < "20:00";
}

/** Turn a London wall-clock "YYYY-MM-DDTHH:mm" (from a datetime-local input) into an ISO instant. */
export function londonToIso(local: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return null;
  const guess = new Date(local + ":00Z");
  if (Number.isNaN(guess.getTime())) return null;
  const shown = londonParts(guess);
  const offset = new Date(`${shown.date}T${shown.time}:00Z`).getTime() - guess.getTime();
  return new Date(guess.getTime() - offset).toISOString();
}

const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: TZ, ...o });
export const formatDateTime = (iso: string) => fmt({ day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
export const formatDate = (iso: string) => fmt({ day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));
export const formatSlot = (iso: string) => fmt({ weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d ago`;
  return formatDate(iso);
}
