import { ButtonLink } from "@/components/ui/button";
import { routes } from "@/lib/routes";

export default function NotFound() {
  return (
    <section className="mx-auto w-full max-w-[1440px] px-4 py-20 text-center sm:px-6 lg:px-8">
      <p className="font-display text-6xl font-bold text-primary">404</p>
      <h1 className="mt-4 font-display text-3xl font-bold text-text-primary">
        This page is not on the bill
      </h1>
      <p className="mx-auto mt-3 max-w-md text-base text-text-secondary">
        The page you are looking for does not exist in this demo yet.
      </p>
      <div className="mt-8">
        <ButtonLink href={routes.home}>Back to homepage</ButtonLink>
      </div>
    </section>
  );
}
