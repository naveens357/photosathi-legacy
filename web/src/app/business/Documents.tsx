"use client";
/**
 * Quotes and invoices (D-079): numbered in order, with totals and status,
 * each downloadable as a PDF from its page.
 */
import { FilePlus2, FileText } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Badge, ButtonLink, EmptyState, ErrorText, Loading, Select } from "@/components/ui";
import { type BusinessDocument, DOCUMENT_STATUS_LABEL } from "@/lib/business";
import { formatDate } from "@/lib/format";
import type { Paginated } from "@/lib/types";
import { useApiData } from "@/lib/useApiData";

import { money, Table } from "./bits";

export function Documents() {
  const [kind, setKind] = useState("");
  const docs = useApiData<Paginated<BusinessDocument>>(
    `/api/v1/business/documents/${kind ? `?kind=${kind}` : ""}`,
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Select
          value={kind}
          onChange={(e) => setKind(e.target.value)}
          className="w-auto"
          aria-label="Show"
        >
          <option value="">Quotes and invoices</option>
          <option value="quote">Quotes</option>
          <option value="invoice">Invoices</option>
        </Select>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href="/business/documents/new?kind=quote" variant="outline" icon={FilePlus2}>
            New quote
          </ButtonLink>
          <ButtonLink href="/business/documents/new?kind=invoice" icon={FilePlus2}>
            New invoice
          </ButtonLink>
        </div>
      </div>
      <ErrorText message={docs.error} />
      {!docs.data ? (
        <Loading />
      ) : docs.data.results.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No quotes or invoices yet"
          text="Make one and download it as a PDF to send."
        />
      ) : (
        <Table head={["Number", "For", "Date", "Total", "Status"]}>
          {docs.data.results.map((doc) => (
            <tr key={doc.id}>
              <td className="px-3 py-2">
                <Link
                  href={`/business/documents/${doc.id}`}
                  className="font-semibold text-brand-text hover:underline"
                >
                  {doc.number}
                </Link>
                <span className="block text-muted">{doc.title}</span>
              </td>
              <td className="px-3 py-2">{doc.client_name ?? "-"}</td>
              <td className="px-3 py-2">{formatDate(doc.issue_date)}</td>
              <td className="px-3 py-2 tabular-nums">{money(doc.total)}</td>
              <td className="px-3 py-2">
                <Badge
                  tone={doc.status === "paid" || doc.status === "accepted" ? "success" : "neutral"}
                >
                  {DOCUMENT_STATUS_LABEL[doc.status]}
                </Badge>
              </td>
            </tr>
          ))}
        </Table>
      )}
    </div>
  );
}
