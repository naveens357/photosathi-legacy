"use client";
/**
 * Price requests (D-063): every brief the person sent to several
 * creators, with each creator's answer side by side. Accepting one price
 * confirms that booking and cancels the other open answers.
 */
import { MessageSquareQuote, Plus } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { Avatar } from "@/components/Avatar";
import { RequireUser } from "@/components/RequireUser";
import { StatusBadge } from "@/components/StatusBadge";
import {
  Button,
  ButtonLink,
  Card,
  Container,
  EmptyState,
  ErrorText,
  Loading,
  PageHeader,
  Price,
} from "@/components/ui";
import { api, fieldErrors } from "@/lib/api";
import { formatNPR } from "@/lib/format";
import { formatDateBoth } from "@/lib/nepaliDate";
import type { Quote, QuoteAnswer } from "@/lib/types";

/** The lowest price among answers that sent one, to tag it. */
function lowestPrice(answers: QuoteAnswer[]): number | null {
  const prices = answers
    .filter((a) => a.status === "countered" && a.price_npr !== null)
    .map((a) => a.price_npr as number);
  return prices.length > 1 ? Math.min(...prices) : null;
}

function Quotes() {
  const [quotes, setQuotes] = useState<Quote[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  const load = useCallback(() => {
    api<Quote[]>("/api/v1/quotes/")
      .then(setQuotes)
      .catch(() => setError("We couldn't load your price requests. Refresh to try again."));
  }, []);
  useEffect(load, [load]);

  async function accept(answer: QuoteAnswer) {
    setBusy(answer.booking);
    setError(null);
    try {
      await api(`/api/v1/bookings/${answer.booking}/accept_counter/`, { method: "POST" });
      load();
    } catch (err) {
      setError(fieldErrors(err).status ?? fieldErrors(err).form ?? "That didn't work. Try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Container className="py-10">
      <PageHeader
        title="Price requests"
        description="Briefs you sent to several creators, with their prices side by side."
        actions={
          <ButtonLink href="/quotes/new" icon={Plus}>
            Ask for prices
          </ButtonLink>
        }
      />
      <ErrorText message={error} />
      {quotes === null && !error && <Loading />}
      {quotes?.length === 0 && (
        <EmptyState
          icon={MessageSquareQuote}
          title="No price requests yet"
          text="Compare two creators or save a few, then ask them all for a price at once."
          action={<ButtonLink href="/creators">Find creators</ButtonLink>}
        />
      )}
      <div className="space-y-6">
        {quotes?.map((quote) => {
          const lowest = lowestPrice(quote.answers);
          const decided = quote.answers.some((a) =>
            ["confirmed", "delivered", "completed"].includes(a.status),
          );
          return (
            <Card key={quote.id} className="space-y-4">
              <div>
                <h2 className="type-h3">
                  {formatDateBoth(quote.event_date)} · {quote.event_location},{" "}
                  {quote.event_district}
                </h2>
                <p className="type-body-sm text-muted">
                  Your budget {formatNPR(quote.budget_npr)}
                  {quote.details ? ` · ${quote.details}` : ""}
                </p>
              </div>
              <ul className="grid gap-3 md:grid-cols-3">
                {quote.answers.map((answer) => (
                  <li
                    key={answer.booking}
                    className="flex flex-col gap-3 rounded-md border border-line p-4"
                  >
                    <div className="flex items-center gap-3">
                      <Avatar name={answer.creator_name} src={answer.avatar} size="sm" />
                      <Link
                        href={`/creators/${answer.creator}`}
                        className="type-body min-w-0 flex-1 truncate font-semibold hover:underline"
                      >
                        {answer.creator_name}
                      </Link>
                    </div>
                    <StatusBadge status={answer.status} />
                    {answer.status === "countered" && answer.price_npr !== null ? (
                      <div>
                        <Price amount={answer.price_npr} />
                        {lowest === answer.price_npr && (
                          <p className="type-body-sm font-semibold text-success-text">
                            Lowest price
                          </p>
                        )}
                        {answer.note && (
                          <p className="type-body-sm mt-1 text-muted">{answer.note}</p>
                        )}
                      </div>
                    ) : answer.status === "requested" ? (
                      <p className="type-body-sm text-muted">Waiting for their price.</p>
                    ) : answer.agreed_price_npr !== null ? (
                      <Price amount={answer.agreed_price_npr} />
                    ) : null}
                    <div className="mt-auto flex flex-wrap gap-2">
                      {answer.status === "countered" && !decided && (
                        <Button
                          size="sm"
                          loading={busy === answer.booking}
                          onClick={() => accept(answer)}
                        >
                          Accept this price
                        </Button>
                      )}
                      <ButtonLink
                        href={`/bookings/${answer.booking}`}
                        size="sm"
                        variant="secondary"
                      >
                        Open
                      </ButtonLink>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          );
        })}
      </div>
    </Container>
  );
}

export default function QuotesPage() {
  return <RequireUser>{() => <Quotes />}</RequireUser>;
}
