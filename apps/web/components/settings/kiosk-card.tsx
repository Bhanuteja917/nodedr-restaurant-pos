"use client";

import { useI18n } from "@/lib/i18n/context";
import { Copy, ExternalLink, KeyRound, Printer, QrCode } from "lucide-react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  useSetKiosk,
  useUpdateBranchSettings,
  type BranchSettings,
} from "@/hooks/use-settings";
import { qrOrigin } from "@/lib/qr-origin";
import { QrAddressSetting } from "./qr-address-setting";
import { QrModePicker } from "./qr-mode-picker";

// Settings > Customer kiosk. The URL's token is the only credential the public
// kiosk screen has: it can read the menu and place orders, nothing else.
export function KioskCard({
  branchId,
  branch,
}: {
  branchId: string | null;
  branch: BranchSettings;
}) {
  const { t } = useI18n();
  const setKiosk = useSetKiosk(branchId);
  const update = useUpdateBranchSettings(branchId);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const url =
    branch.kioskToken && typeof window !== "undefined"
      ? `${qrOrigin(branch.qrBaseUrl)}/kiosk/${branch.kioskToken}`
      : null;
  // Counter QR: the same token, opened on the guest's own phone. Each phone
  // places its own order and gets its own status page.
  const counterUrl =
    branch.kioskToken && typeof window !== "undefined"
      ? `${qrOrigin(branch.qrBaseUrl)}/c/${branch.kioskToken}`
      : null;
  const counterQrRef = useRef<HTMLDivElement>(null);
  const printCounterQr = () => {
    const svg = counterQrRef.current?.querySelector("svg")?.outerHTML;
    const w = svg ? window.open("", "_blank", "noopener=no,width=480,height=640") : null;
    if (!w || !svg) return;
    const doc = w.document;
    doc.title = t("Scan to order");
    const style = doc.createElement("style");
    style.textContent =
      "body{font-family:system-ui,sans-serif;text-align:center;padding:32px}h1{font-size:32px;margin:0 0 8px}p{font-size:18px;margin:0 0 24px}svg{width:320px;height:320px}";
    doc.head.appendChild(style);
    const h1 = doc.createElement("h1");
    h1.textContent = t("Scan to order");
    const p = doc.createElement("p");
    p.textContent = t("Order on your phone, pay by UPI or at the counter.");
    const box = doc.createElement("div");
    box.innerHTML = svg;
    doc.body.append(h1, p, box);
    w.focus();
    w.print();
  };

  const run = (action: "enable" | "rotate" | "disable", done: string) =>
    setKiosk.mutate(action, {
      onSuccess: () => {
        toast.success(done);
        setConfirmRotate(false);
      },
      onError: (e) => toast.error(e instanceof Error ? e.message : t("Could not update the kiosk")),
    });
  const save = (dto: { kioskDineInEnabled?: boolean; kioskTakeawayEnabled?: boolean }) =>
    update.mutate(dto, {
      onSuccess: () => toast.success(t("Saved")),
      onError: (e) => toast.error(e instanceof Error ? e.message : t("Could not save")),
    });

  return (
    <Card className="flex flex-col gap-4 p-6">
      <div>
        <h2 className="text-[18px] font-medium text-foreground">{t("Customer kiosk")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("A full-screen, self-service ordering page for a customer-facing touchscreen. It shows only the menu and an order basket — no staff screens, no customer records. Orders go straight to the kitchen display; payment is taken separately at the counter.")}
        </p>
      </div>

      {!branch.kioskToken ? (
        <div>
          <Button onClick={() => run("enable", t("Kiosk enabled"))} disabled={setKiosk.isPending}>
            {t("Enable kiosk")}
          </Button>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <Label htmlFor="kiosk-url">{t("Kiosk address (open this on the kiosk)")}</Label>
              <div className="flex gap-2">
                <input
                  id="kiosk-url"
                  readOnly
                  value={url ?? ""}
                  onFocus={(e) => e.currentTarget.select()}
                  className="min-w-0 flex-1 rounded-lg border border-input bg-background px-3 py-2 font-mono text-xs text-foreground"
                />
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={t("Copy kiosk address")}
                  onClick={() =>
                    url &&
                    navigator.clipboard
                      .writeText(url)
                      .then(() => toast.success(t("Copied")))
                      .catch(() => toast.error(t("Copy failed — select the address and copy it")))
                  }
                >
                  <Copy className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={t("Open kiosk in a new tab")}
                  onClick={() => url && window.open(url, "_blank", "noopener")}
                >
                  <ExternalLink className="h-4 w-4" />
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                {t("Anyone with this address can place orders, so only open it on the kiosk. Use the HTTPS address (not a plain-HTTP LAN one) so Android can install it and keep the screen awake.")}
              </p>
            </div>
            {url && (
              <div className="shrink-0 rounded-lg bg-white p-2" aria-label={t("QR code of the kiosk address")}>
                <QRCodeSVG value={url} size={112} marginSize={1} />
              </div>
            )}
          </div>

          <QrModePicker branchId={branchId} branch={branch} />
          <QrAddressSetting branchId={branchId} branch={branch} />

          {branch.qrOrderingMode !== "SHOP" && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-4">
              <div className="flex min-w-0 flex-col gap-0.5">
                <Label>{t("Table QR cards")}</Label>
                <p className="text-xs text-muted-foreground">
                  {t("One QR per table. Print them from Table cards and put each on its table.")}
                </p>
              </div>
              <Link href="/tables/cards" className={buttonVariants({ variant: "outline", size: "sm" })}>
                <QrCode className="h-4 w-4" /> {t("Print table QR cards")}
              </Link>
            </div>
          )}

          <div className="flex flex-col gap-2 rounded-lg border border-border p-4 sm:flex-row sm:items-start">
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <Label htmlFor="counter-url">{t("Counter QR (customers order on their own phone)")}</Label>
              <div className="flex gap-2">
                <input
                  id="counter-url"
                  readOnly
                  value={counterUrl ?? ""}
                  onFocus={(e) => e.currentTarget.select()}
                  className="min-w-0 flex-1 rounded-lg border border-input bg-background px-3 py-2 font-mono text-xs text-foreground"
                />
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={t("Copy counter QR address")}
                  onClick={() =>
                    counterUrl &&
                    navigator.clipboard
                      .writeText(counterUrl)
                      .then(() => toast.success(t("Copied")))
                      .catch(() => toast.error(t("Copy failed — select the address and copy it")))
                  }
                >
                  <Copy className="h-4 w-4" />
                </Button>
                <Button variant="outline" size="icon" aria-label={t("Print counter QR")} onClick={printCounterQr}>
                  <Printer className="h-4 w-4" />
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                {branch.qrOrderingMode === "TABLE"
                  ? t("With Table QRs on, this QR does not take orders: it asks customers to scan the QR on their table.")
                  : t("Print this and put it on the counter. Each customer who scans it gets their own order, token number and bill, and can pay by UPI from the bill. Uses the same options and address as the kiosk.")}
              </p>
            </div>
            {counterUrl && (
              <div ref={counterQrRef} className="shrink-0 rounded-lg bg-white p-2" aria-label={t("QR code of the counter address")}>
                <QRCodeSVG value={counterUrl} size={112} marginSize={1} />
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-4 rounded-lg border border-border p-4">
            <div className="flex flex-col gap-0.5">
              <Label htmlFor="kiosk-dine-in">{t("Offer “Eat here”")}</Label>
              <p className="text-xs text-muted-foreground">
                {t("If only one option is on, the kiosk skips the choice screen.")}
              </p>
            </div>
            <Switch
              id="kiosk-dine-in"
              checked={branch.kioskDineInEnabled}
              disabled={update.isPending || (branch.kioskDineInEnabled && !branch.kioskTakeawayEnabled)}
              onCheckedChange={(v) => save({ kioskDineInEnabled: v })}
            />
          </div>
          <div className="flex items-center justify-between gap-4 rounded-lg border border-border p-4">
            <Label htmlFor="kiosk-takeaway">{t("Offer “Take away”")}</Label>
            <Switch
              id="kiosk-takeaway"
              checked={branch.kioskTakeawayEnabled}
              disabled={update.isPending || (branch.kioskTakeawayEnabled && !branch.kioskDineInEnabled)}
              onCheckedChange={(v) => save({ kioskTakeawayEnabled: v })}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {confirmRotate ? (
              <>
                <span className="text-sm text-foreground">
                  {t("The current kiosk address will stop working immediately. Continue?")}
                </span>
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={setKiosk.isPending}
                  onClick={() => run("rotate", t("New kiosk address created"))}
                >
                  {t("Yes, replace it")}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirmRotate(false)}>
                  {t("Cancel")}
                </Button>
              </>
            ) : (
              <>
                <Button variant="outline" size="sm" onClick={() => setConfirmRotate(true)}>
                  <KeyRound className="h-4 w-4" /> {t("Create new address")}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={setKiosk.isPending}
                  onClick={() => run("disable", t("Kiosk turned off"))}
                >
                  {t("Turn kiosk off")}
                </Button>
              </>
            )}
          </div>
        </>
      )}
    </Card>
  );
}
