import { DAY_KEYS, DAY_NAMES } from "@/lib/domain/time";
import type { OpeningHours } from "@/lib/domain/types";

export function readHours(form: FormData): { hours: OpeningHours } | { error: string } {
  const hours = {} as OpeningHours;
  for (const d of DAY_KEYS) {
    const closed = form.get(`${d}_open_day`) !== "on";
    const open = String(form.get(`${d}_from`) || "09:00");
    const close = String(form.get(`${d}_to`) || "17:00");
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(open) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(close)) return { error: `Enter valid times for ${DAY_NAMES[d]}.` };
    if (!closed && close <= open) return { error: `${DAY_NAMES[d]}: closing time must be after opening time.` };
    hours[d] = { closed, open, close };
  }
  return { hours };
}
