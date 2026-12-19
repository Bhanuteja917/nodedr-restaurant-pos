"use client";

import { useI18n } from "@/lib/i18n/context";
import { SOURCE_CODE_URL, UPSTREAM_AUTHOR, UPSTREAM_NAME } from "@/lib/source-code";
import { cn } from "@/lib/utils";

// The one fine-print credit line (AGPL-3.0 sections 5 and 13): the original
// project, its copyright holder, the licence and the source of the version
// this service runs. Shown at the foot of the customer menus and of Settings.
export function SourceCodeNotice({ className }: { className?: string }) {
  const { t } = useI18n();
  return (
    <p className={cn("px-4 py-6 text-center text-[0.7rem] text-muted-foreground", className)}>
      {t("legal.poweredBy", { name: `${UPSTREAM_NAME} © ${UPSTREAM_AUTHOR}` })} · AGPL-3.0 ·{" "}
      <a className="underline" href={SOURCE_CODE_URL} target="_blank" rel="noopener noreferrer">
        {t("legal.sourceCode")}
      </a>
    </p>
  );
}
