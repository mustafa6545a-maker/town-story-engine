export default function Loading() {
  return (
    <div role="status" aria-label="Loading" className="animate-pulse space-y-4">
      <div className="h-6 w-40 rounded bg-raised" />
      <div className="h-28 rounded-lg bg-surface" />
      <div className="h-64 rounded-lg bg-surface" />
    </div>
  );
}
