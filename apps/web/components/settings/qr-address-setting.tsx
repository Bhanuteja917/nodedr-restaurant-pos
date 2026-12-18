"use client";

import { useState } from "react";
import { useI18n } from "@/lib/i18n/context";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useUpdateBranchSettings, type BranchSettings } from "@/hooks/use-settings";

// The web address printed in customer QR codes. Empty means the address this
// dashboard is open at. Shown in Settings > Customer kiosk and on the Table
// cards page. Changing it changes every QR from now on; QR codes that are
// already printed keep the address they were printed with.
export function QrAddressSetting({
  branchId,
  branch,
}: {
  branchId: string | null;
  branch: Pick<BranchSettings, "qrBaseUrl">;
}) {
  const { t } = useI18n();
  const update = useUpdateBranchSettings(branchId);
  const saved = branch.qrBaseUrl ?? "";
  // null = not edited, show what is saved.
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? saved;
  const here = typeof window === "undefined" ? "" : window.location.origin;

  const save = (next: string | null) =>
    update.mutate(
      { qrBaseUrl: next },
      {
        onSuccess: () => {
          setDraft(null);
          toast.success(next ? t("QR codes now open {url}", { url: next }) : t("QR codes now open this dashboard's address"));
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : t("Could not save")),
      },
    );

  const trimmed = value.trim().replace(/\/+$/, "");
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border p-4">
      <Label htmlFor="qr-base-url">{t("QR code address")}</Label>
      <div className="flex flex-wrap gap-2">
        <Input
          id="qr-base-url"
          className="min-w-0 flex-1"
          placeholder={here || "https://order.example.com"}
          value={value}
          inputMode="url"
          onChange={(e) => setDraft(e.target.value)}
        />
        <Button
          type="button"
          size="sm"
          disabled={update.isPending || trimmed === saved}
          onClick={() => save(trimmed || null)}
        >
          {t("Save")}
        </Button>
        {saved && (
          <Button type="button" size="sm" variant="outline" disabled={update.isPending} onClick={() => save(null)}>
            {t("Use this dashboard's address")}
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        {saved
          ? t("Customer QR codes open {url}. QR codes you already printed keep their old address.", { url: saved })
          : t("Customer QR codes open {url}, the address this dashboard is open at. Set another address if customers should use a different one.", { url: here })}
      </p>
    </div>
  );
}
