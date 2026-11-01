"use client";
/**
 * First-run welcome for new clients (D-065): three quick questions (what
 * shoot, where, roughly what budget, and optionally the date), then the
 * search opens already filtered, so a new client sees a short list of
 * creators who fit instead of everyone in Nepal.
 *
 * Every question can be skipped. Creators and studios don't come here:
 * they go to their setup checklist instead (D-045).
 */
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { RequireUser } from "@/components/RequireUser";
import { Button, Card, Container, Field, Input, Select } from "@/components/ui";
import { api } from "@/lib/api";
import { todayISO } from "@/lib/format";
import { formatBS } from "@/lib/nepaliDate";
import type { Category, Choices, User } from "@/lib/types";

const BUDGETS = [10000, 25000, 50000, 100000, 200000];

function Welcome({ user }: { user: User }) {
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>([]);
  const [choices, setChoices] = useState<Choices | null>(null);
  const [category, setCategory] = useState("");
  const [district, setDistrict] = useState("");
  const [budget, setBudget] = useState("");
  const [date, setDate] = useState("");

  useEffect(() => {
    api<Category[]>("/api/v1/categories/")
      .then(setCategories)
      .catch(() => {});
    api<Choices>("/api/v1/choices/")
      .then(setChoices)
      .catch(() => {});
  }, []);

  function show() {
    const params = new URLSearchParams(
      Object.entries({ category, district, max_price: budget, available_on: date }).filter(
        ([, value]) => value,
      ),
    );
    router.push(`/creators${params.size ? `?${params}` : ""}`);
  }

  return (
    <Container className="max-w-2xl py-10">
      <p className="type-eyebrow text-brand-text">Welcome, {user.first_name || "to PhotoSathi"}</p>
      <h1 className="type-h1 mt-2">What are you planning?</h1>
      <p className="type-body mt-2 text-muted">
        Answer what you know and we&apos;ll show creators who fit. You can change everything later.
      </p>
      <Card className="mt-8 space-y-6">
        <fieldset>
          <legend className="type-body mb-3 font-semibold">Type of shoot</legend>
          <div className="flex flex-wrap gap-2">
            {categories.map((item) => (
              <button
                key={item.slug}
                type="button"
                aria-pressed={category === item.slug}
                onClick={() => setCategory(category === item.slug ? "" : item.slug)}
                className={`type-body-sm min-h-10 rounded-full border px-4 font-medium ${
                  category === item.slug
                    ? "border-brand bg-brand text-on-brand"
                    : "border-line-strong hover:bg-sunken"
                }`}
              >
                {item.name}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Where?">
            <Select value={district} onChange={(e) => setDistrict(e.target.value)}>
              <option value="">Anywhere in Nepal</option>
              {choices &&
                Object.entries(choices.districts).map(([province, districts]) => (
                  <optgroup key={province} label={`${province} Province`}>
                    {districts.map((name) => (
                      <option key={name}>{name}</option>
                    ))}
                  </optgroup>
                ))}
            </Select>
          </Field>
          <Field label="Budget">
            <Select value={budget} onChange={(e) => setBudget(e.target.value)}>
              <option value="">Not sure yet</option>
              {BUDGETS.map((amount) => (
                <option key={amount} value={amount}>
                  Up to NPR {amount.toLocaleString("en-IN")}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field
          label="Date, if you know it"
          hint={formatBS(date) || "Shows only creators free that day."}
        >
          <Input
            type="date"
            min={todayISO()}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </Field>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/creators" className="type-body-sm text-muted hover:text-ink hover:underline">
            Skip, show everyone
          </Link>
          <Button icon={ArrowRight} onClick={show}>
            Show me creators
          </Button>
        </div>
      </Card>
    </Container>
  );
}

export default function WelcomePage() {
  return <RequireUser>{(user) => <Welcome user={user} />}</RequireUser>;
}
