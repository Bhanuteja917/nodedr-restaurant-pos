"use client";

import { use } from "react";
import { KioskApp } from "@/components/kiosk/kiosk-app";

// The counter QR: one code at the counter, each phone that scans it places
// its own order and gets its own status page. Uses the guest's own language.
export default function CounterOrderPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  return <KioskApp token={token} variant="phone" />;
}
