export function Legal({ title, sections }: { title: string; sections: [string, string][] }) {
  return (
    <article className="mx-auto max-w-2xl px-5 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
      <p role="note" className="mt-4 rounded-md border border-warn/30 bg-warn/10 p-3 text-sm text-warn">Draft template. Before launch, the operator must complete it with their company details and have it checked by a qualified adviser.</p>
      {sections.map(([h, p]) => (
        <section key={h} className="mt-8">
          <h2 className="font-semibold">{h}</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">{p}</p>
        </section>
      ))}
    </article>
  );
}
