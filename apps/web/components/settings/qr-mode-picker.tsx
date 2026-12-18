"use client";

import { useI18n } from "@/lib/i18n/context";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useUpdateBranchSettings, type BranchSettings } from "@/hooks/use-settings";

type QrOrderingMode = BranchSettings["qrOrderingMode"];

const MODES: QrOrderingMode[] = ["SHOP", "TABLE", "BOTH"];

// Which QR codes customers order from on their own phone. Shown in
// Settings > Customer kiosk and on the Table cards page, so staff can switch
// from either place. Only meaningful while the kiosk address is on.
export function QrModePicker({
  branchId,
  branch,
}: {
  branchId: string | null;
  branch: Pick<BranchSettings, "qrOrderingMode">;
}) {
  const { t } = useI18n();
  const update = useUpdateBranchSettings(branchId);
  const mode = branch.qrOrderingMode ?? "BOTH";
  const label = (m: QrOrderingMode) =>
    m === "SHOP" ? t("One shop QR") : m === "TABLE" ? t("Table QRs") : t("Both");
  const help =
    mode === "SHOP"
      ? t("One QR for the whole shop. Table cards also open the menu, but orders have no table number.")
      : mode === "TABLE"
        ? t("Each table has its own QR and orders show the table number. The shop QR asks customers to scan the QR on their table.")
        : t("Table cards show the table number on the order. The shop QR takes orders without a table.");

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border p-4">
      <Label id="qr-mode-label">{t("Customer QR ordering")}</Label>
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-labelledby="qr-mode-label">
        {MODES.map((m) => (
          <Button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            variant={mode === m ? "default" : "outline"}
            size="sm"
            disabled={update.isPending}
            onClick={() =>
              mode !== m &&
              update.mutate(
                { qrOrderingMode: m },
                {
                  onSuccess: () => toast.success(t("QR ordering: {mode}", { mode: label(m) })),
                  onError: (e) => toast.error(e instanceof Error ? e.message : t("Could not save")),
                },
              )
            }
          >
            {label(m)}
          </Button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">{help}</p>
    </div>
  );
}
