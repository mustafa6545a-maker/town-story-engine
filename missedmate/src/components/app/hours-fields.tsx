import { DAY_KEYS, DAY_NAMES } from "@/lib/domain/time";
import type { OpeningHours } from "@/lib/domain/types";

export function HoursFields({ hours }: { hours: OpeningHours }) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-sm font-medium">Opening hours (UK time)</legend>
      {DAY_KEYS.map((d) => (
        <div key={d} className="group grid grid-cols-[1fr_auto_1fr] items-center gap-x-2 text-sm sm:grid-cols-[7.5rem_1fr_auto_1fr]">
          <label className="col-span-3 flex min-h-9 cursor-pointer items-center gap-2 sm:col-span-1">
            <input type="checkbox" name={`${d}_open_day`} defaultChecked={!hours[d].closed} className="size-4 accent-[var(--color-accent-strong)]" />
            {DAY_NAMES[d]}
          </label>
          <input type="time" name={`${d}_from`} defaultValue={hours[d].open} aria-label={`${DAY_NAMES[d]} opens`} className="field min-w-0 group-has-[input[type=checkbox]:not(:checked)]:opacity-40" />
          <span className="text-faint">to</span>
          <input type="time" name={`${d}_to`} defaultValue={hours[d].close} aria-label={`${DAY_NAMES[d]} closes`} className="field min-w-0 group-has-[input[type=checkbox]:not(:checked)]:opacity-40" />
        </div>
      ))}
    </fieldset>
  );
}
