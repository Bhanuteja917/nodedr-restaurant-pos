"use client";

import { ArrowUp } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { hasPermission, useCurrentUser } from "@/hooks/use-auth";
import { useAiStatus } from "@/hooks/use-ai-status";
import { useBranch } from "@/hooks/use-branch";
import { useDashboardSummary } from "@/hooks/use-dashboard";
import { useManagedOrders } from "@/hooks/use-orders";
import { useStaffFormat } from "@/hooks/use-staff-format";
import { useI18n } from "@/lib/i18n/context";
import { ageText } from "@/lib/age-text";
import { minutesSince, orderToken } from "@/lib/order-token";
import { cn } from "@/lib/utils";

// Clean Home: one question box (the shop assistant on /ask, shown only when
// an AI key is set up) and the three numbers that matter right now. The full dashboard follows below it.
const QUESTIONS = ["How did lunch go?", "What is sold out?", "Which dish sold best this week?"];

function Tile({
  label,
  value,
  note,
  warn,
  href,
}: {
  label: string;
  value: string;
  note?: string;
  warn?: boolean;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="flex flex-col rounded-[20px] bg-sidebar p-5 transition-colors hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-ring"
    >
      <span className="text-[13px] text-muted-foreground">{label}</span>
      <span className="mt-1.5 text-[28px] font-medium tracking-tight tabular-nums text-foreground">{value}</span>
      {note ? (
        <span className={cn("mt-1 text-[13px]", warn ? "text-warning" : "text-muted-foreground")}>{note}</span>
      ) : null}
    </Link>
  );
}

export function HomeHero() {
  const { t } = useI18n();
  const fmt = useStaffFormat();
  const router = useRouter();
  const { branchId, branches } = useBranch();
  const { data: me } = useCurrentUser();
  const user = me?.user;
  const { data: summary } = useDashboardSummary(branchId);
  const canOrders = hasPermission(user, "orders.create");
  const { data: active } = useManagedOrders(canOrders ? branchId : null, "active");
  const { data: pending } = useManagedOrders(canOrders ? branchId : null, "pending");
  const [question, setQuestion] = useState("");
  // The ask box only shows once the server confirms an AI key is set up.
  const { data: aiStatus } = useAiStatus();
  const aiReady = aiStatus?.configured === true;
  const firstName = (user?.name ?? "").trim().split(/\s+/)[0];
  const branchName = branches.find((b) => b.id === branchId)?.name;

  const ask = (q: string) => {
    const text = q.trim();
    if (!text) return;
    router.push(`/ask?q=${encodeURIComponent(text)}`);
  };

  const open = (active ?? []).filter((o) => o.status === "OPEN" || o.status === "BILLED");
  const oldest = open.reduce<(typeof open)[number] | null>(
    (acc, o) => (!acc || o.createdAt < acc.createdAt ? o : acc),
    null,
  );
  const oldestMin = oldest ? minutesSince(oldest.createdAt) : 0;
  const toAccept = pending?.length ?? 0;
  const owed = summary?.pendingPayments.count ?? 0;

  return (
    <section className="mx-auto flex w-full max-w-[760px] flex-col gap-7 pt-6 sm:pt-14" aria-labelledby="home-heading">
      <h1 id="home-heading" className="text-center text-[26px] font-medium tracking-tight text-foreground sm:text-[30px]">
        {aiReady
          ? firstName
            ? t("What do you need, {name}?", { name: firstName })
            : t("What do you need?")
          : firstName
            ? t("Hello, {name}", { name: firstName })
            : t("Hello")}
      </h1>

      {aiReady && (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(question);
        }}
        className="flex flex-col gap-3.5 rounded-[28px] border border-input bg-background py-3.5 pr-3.5 pl-5 shadow-[0_1px_8px_rgba(0,0,0,0.04)]"
      >
        <label htmlFor="home-ask" className="sr-only">
          {t("Ask about your shop")}
        </label>
        <textarea
          id="home-ask"
          rows={2}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              ask(question);
            }
          }}
          placeholder={t("Ask about sales, the menu or an order")}
          className="min-h-0 resize-none border-none bg-transparent pt-1.5 text-base leading-normal text-foreground outline-none placeholder:text-muted-foreground"
        />
        <div className="flex items-center gap-2">
          <span className="flex h-9 items-center rounded-full border border-input px-3.5 text-sm text-foreground">
            {t("Today")}
          </span>
          {branchName ? (
            <span className="hidden h-9 items-center rounded-full border border-input px-3.5 text-sm text-foreground sm:flex">
              {branchName}
            </span>
          ) : null}
          <div className="flex-1" />
          <button
            type="submit"
            aria-label={t("Ask")}
            disabled={!question.trim()}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity disabled:opacity-30"
          >
            <ArrowUp className="h-4 w-4" strokeWidth={2.2} />
          </button>
        </div>
      </form>
      )}

      <div className="flex flex-wrap justify-center gap-2">
        {aiReady && QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => ask(t(q))}
            className="h-10 rounded-full border border-border bg-background px-4 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            {t(q)}
          </button>
        ))}
        {hasPermission(user, "tables.view") && (
          <Link
            href="/tables/cards"
            className="flex h-10 items-center rounded-full border border-border bg-background px-4 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            {t("Print the table QR codes")}
          </Link>
        )}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Tile
          label={t("Sales today")}
          value={summary ? fmt.currency(summary.todayRevenue) : "—"}
          note={summary ? (summary.todayOrders === 1 ? t("1 order") : t("{count} orders", { count: summary.todayOrders })) : undefined}
          href="/reports"
        />
        <Tile
          label={t("Waiting now")}
          value={canOrders ? (open.length === 1 ? t("1 order") : t("{count} orders", { count: open.length })) : "—"}
          note={
            oldest && oldestMin >= 1
              ? t("Token {token} has waited {age}", { token: orderToken(oldest.orderNumber), age: ageText(t, oldestMin) })
              : canOrders
                ? t("Nobody is waiting long")
                : undefined
          }
          warn={oldestMin >= 10}
          href="/orders"
        />
        <Tile
          label={t("Needs you")}
          value={String(toAccept + owed)}
          note={
            toAccept > 0
              ? (toAccept === 1 ? t("1 online order to accept") : t("{count} online orders to accept", { count: toAccept }))
              : owed > 0
                ? (owed === 1 ? t("1 bill still owes money") : t("{count} bills still owe money", { count: owed }))
                : t("All clear")
          }
          warn={toAccept > 0}
          href={toAccept > 0 ? "/orders?tab=pending" : "/orders"}
        />
      </div>
    </section>
  );
}
