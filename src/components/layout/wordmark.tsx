import Link from "next/link";
import { routes } from "@/lib/routes";

/** Live typographic wordmark: white letters, violet period. Never an image. */
export function Wordmark({ className = "text-2xl" }: { className?: string }) {
  return (
    <Link
      href={routes.home}
      aria-label="VENTORA home"
      className={`font-display font-bold tracking-tight text-text-primary ${className}`}
    >
      VENTORA<span aria-hidden="true" className="text-primary">.</span>
    </Link>
  );
}
