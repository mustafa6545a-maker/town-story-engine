import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div>
        <h1 className="text-xl font-semibold">Page not found</h1>
        <p className="mt-2 text-sm text-muted">The page you asked for doesn&apos;t exist or has moved.</p>
        <Button asChild className="mt-6"><Link href="/">Go to the home page</Link></Button>
      </div>
    </main>
  );
}
