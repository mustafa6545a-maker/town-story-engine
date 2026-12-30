"use client";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export type Series = { key: string; label: string; color: string };
const day = (d: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));
const axis = { stroke: "var(--color-line-strong)", tick: { fill: "#9a9fa9", fontSize: 12 }, tickLine: false };
const tip = {
  contentStyle: { background: "#17181b", border: "1px solid #33363d", borderRadius: 8, fontSize: 13 },
  labelStyle: { color: "#eef0f3" }, itemStyle: { color: "#eef0f3" },
};

export function TimeChart({ title, data, series}: { title: string; data: Record<string, string | number>[]; series: Series[] }) {
  const common = (
    <>
      <CartesianGrid vertical={false} stroke="var(--color-line)" />
      <XAxis dataKey="date" tickFormatter={day} minTickGap={32} {...axis} />
      <YAxis allowDecimals={false} width={32} axisLine={false} {...axis} />
      <Tooltip {...tip} labelFormatter={(d) => day(String(d))} cursor={{ fill: "#ffffff0d" }} />
    </>
  );
  return (
    <figure className="p-5">
      {series.length > 1 && (
        <ul className="mb-3 flex gap-4 text-xs text-muted">
          {series.map((s) => <li key={s.key} className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-sm" style={{ background: s.color }} />{s.label}</li>)}
        </ul>
      )}
      <div className="h-56" role="img" aria-label={`${title}. A table of the same figures follows.`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ left: -8, right: 4, top: 4 }} barGap={2}>
            {common}
            {series.map((s) => <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />)}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-xs text-faint hover:text-fg">Show as table</summary>
        <div className="mt-2 max-h-48 overflow-auto">
          <table className="w-full text-left text-xs tabular-nums">
            <thead className="text-faint"><tr><th className="py-1 font-medium">Date</th>{series.map((s) => <th key={s.key} className="font-medium">{s.label}</th>)}</tr></thead>
            <tbody>{data.filter((d) => series.some((s) => d[s.key])).map((d) => <tr key={String(d.date)} className="border-t border-line"><td className="py-1">{day(String(d.date))}</td>{series.map((s) => <td key={s.key}>{d[s.key]}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
