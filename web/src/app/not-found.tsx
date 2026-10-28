/** 404 page. */
import { ButtonLink, Container } from "@/components/ui";

export default function NotFound() {
  return (
    <Container className="py-24 text-center">
      <h1 className="text-3xl font-bold">Page not found</h1>
      <p className="mt-2 text-muted">
        The page or creator you&apos;re looking for doesn&apos;t exist.
      </p>
      <ButtonLink href="/creators" className="mt-6">
        Find creators
      </ButtonLink>
    </Container>
  );
}
