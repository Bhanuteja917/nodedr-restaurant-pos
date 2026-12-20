"use client";

import { ArrowRight, ChefHat, QrCode, ReceiptText, BarChart3 } from "lucide-react";
import Link from "next/link";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { Logo } from "@/components/layout/logo";
import { SourceCodeNotice } from "@/components/legal/source-code-notice";
import { FrontDoorPreview } from "@/components/marketing/front-door-preview";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/context";
import { LOCALE_TAGS } from "@/lib/i18n/locales";

// Shown at "/" once this instance already has a restaurant set up (see
// useSetupStatus / MarketingHomePage). The full marketing pitch only makes
// sense for an unclaimed install; a live instance's public root is the
// restaurant's front door: staff get to Sign in fast, and a guest who typed
// the address learns that ordering starts from the QR code. Nothing here names
// one restaurant, so it fits every restaurant this instance serves.
const FEATURES = [
  { icon: ReceiptText, title: "front.feature.counter", text: "front.feature.counterText" },
  { icon: ChefHat, title: "front.feature.kitchen", text: "front.feature.kitchenText" },
  { icon: BarChart3, title: "front.feature.reports", text: "front.feature.reportsText" },
] as const;

export function ClaimedLanding() {
  const { locale, t } = useI18n();
  return (
    <div lang={LOCALE_TAGS[locale]} className="flex min-h-dvh flex-col bg-background">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5 sm:px-8">
        <Link href="/" className="flex items-center gap-2.5 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          <Logo size={30} />
          <span className="text-[0.95rem] font-semibold tracking-tight text-foreground">OrderRestro</span>
        </Link>
        <div className="flex items-center gap-2">
          <LanguageSwitcher compact />
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/login" />} className="hidden sm:inline-flex">
            {t("signup.signIn")}
          </Button>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-14 px-5 py-12 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16 lg:py-20"
      >
        <section className="flex flex-col items-start">
          <span className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-1 text-xs font-medium text-muted-foreground">
            <span className="size-1.5 rounded-full bg-emerald-500" />
            {t("front.eyebrow")}
          </span>
          <h1 className="mt-6 text-4xl font-semibold leading-[1.08] tracking-tight text-foreground sm:text-5xl">
            {t("front.title")}
          </h1>
          <p className="mt-5 max-w-md text-base leading-relaxed text-muted-foreground sm:text-lg">
            {t("front.subtitle")}
          </p>
          <Button size="lg" nativeButton={false} render={<Link href="/login" />} className="mt-9 h-12 px-6 text-base">
            {t("signup.signIn")}
            <ArrowRight data-icon="inline-end" className="rtl:rotate-180" />
          </Button>
          <p className="mt-5 flex items-center gap-2 text-sm text-muted-foreground">
            <QrCode className="size-4 shrink-0" />
            {t("front.guestHint")}
          </p>

          <ul className="mt-12 grid w-full gap-5 border-t border-border pt-8 sm:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex flex-col gap-1.5">
                <span className="flex size-8 items-center justify-center rounded-lg bg-muted text-foreground">
                  <Icon className="size-4" />
                </span>
                <span className="mt-1 text-sm font-medium text-foreground">{t(title)}</span>
                <span className="text-sm leading-snug text-muted-foreground">{t(text)}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="relative hidden sm:block">
          <div aria-hidden className="absolute -inset-6 -z-10 rounded-[2rem] bg-sidebar" />
          <FrontDoorPreview />
        </section>
      </main>

      <footer className="border-t border-border">
        <SourceCodeNotice className="py-5" />
      </footer>
    </div>
  );
}
