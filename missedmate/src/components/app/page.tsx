export function PageHeader({ title, description, children }: { title: string; description?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

/** One panel of figures divided by hairlines, rather than a row of separate cards. */
export function Stats({ items }: { items: { label: string; value: React.ReactNode; hint?: string }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line lg:grid-cols-3">
      {items.map((s) => (
        <div key={s.label} className="bg-surface p-4 sm:p-5">
          <dt className="text-sm text-muted">{s.label}</dt>
          <dd className="mt-1 text-2xl font-semibold tracking-tight">{s.value}</dd>
          {s.hint && <dd className="mt-1 text-xs text-faint">{s.hint}</dd>}
        </div>
      ))}
    </dl>
  );
}
