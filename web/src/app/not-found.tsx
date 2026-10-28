/** 404 page with a way back to search. */
import { SearchX } from "lucide-react";

import { ButtonLink, Container, EmptyState } from "@/components/ui";

export default function NotFound() {
  return (
    <Container className="py-16">
      <EmptyState
        icon={SearchX}
        title="Page not found"
        text="The page or creator you're looking for doesn't exist or is no longer listed."
        action={<ButtonLink href="/creators">Find creators</ButtonLink>}
      />
    </Container>
  );
}
