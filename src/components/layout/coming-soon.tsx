import { DemoBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { routes } from "@/lib/routes";

/**
 * Honest placeholder for routes whose milestone has not been built yet.
 * Navigation stays real; nothing pretends to work before it does.
 */
export function ComingSoon({
  title,
  milestone,
  description,
}: {
  title: string;
  milestone: string;
  description: string;
}) {
  return (
    <section className="mx-auto w-full max-w-[1440px] px-4 py-16 sm:px-6 lg:px-8">
      <DemoBadge label={`${milestone} — not built yet`} />
      <h1 className="mt-5 font-display text-4xl font-bold tracking-tight text-text-primary sm:text-5xl">
        {title}
      </h1>
      <p className="mt-4 max-w-2xl text-base leading-7 text-text-secondary">{description}</p>
      <div className="mt-8">
        <ButtonLink href={routes.home} variant="secondary">
          Back to homepage
        </ButtonLink>
      </div>
    </section>
  );
}
