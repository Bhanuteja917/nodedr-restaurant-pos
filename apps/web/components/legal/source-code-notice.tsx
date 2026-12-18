"use client";

import { useI18n } from "@/lib/i18n/context";
import { SOURCE_CODE_URL, UPSTREAM_NAME } from "@/lib/source-code";
import { cn } from "@/lib/utils";

// Small "Powered by ... · AGPL-3.0 · Source code" line for the customer pages
// (phone menu, table QR menu), so every user of the service can reach the
// source of the version it runs.
export function SourceCodeNotice({ className }: { className?: string }) {
  const { t } = useI18n();
  return (
    <p className={cn("px-4 py-6 text-center text-[0.7rem] text-muted-foreground", className)}>
      {t("legal.poweredBy", { name: UPSTREAM_NAME })} · AGPL-3.0 ·{" "}
      <a className="underline" href={SOURCE_CODE_URL} target="_blank" rel="noopener noreferrer">
        {t("legal.sourceCode")}
      </a>
    </p>
  );
}
