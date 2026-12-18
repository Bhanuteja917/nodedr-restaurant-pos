// UPI deep link per the NPCI linking spec. Scanning the QR (or tapping the
// link on a phone) opens any UPI app with the payee and exact amount filled.
export function buildUpiUri(opts: {
  currency: string | undefined;
  vpa: string;
  name?: string | null;
  amount: number;
  note?: string;
  ref?: string;
}): string | null {
  if (opts.currency?.toUpperCase() !== "INR") return null;
  const q = new URLSearchParams();
  if (opts.name) q.set("pn", opts.name.slice(0, 60));
  if (opts.amount > 0) q.set("am", opts.amount.toFixed(2));
  q.set("cu", "INR");
  if (opts.note) q.set("tn", opts.note.slice(0, 60));
  // No `tr`: a transaction reference makes UPI apps reject personal and
  // static-QR merchant ids ("bank name can't load"). The payee id keeps its
  // literal "@" - some apps fail to read "%40" - and spaces are %20, not "+".
  const rest = q.toString().replace(/\+/g, "%20");
  return `upi://pay?pa=${opts.vpa.trim()}${rest ? "&" + rest : ""}`;
}

// iOS has no app chooser for upi:// - it hands the link to whichever app
// registered the scheme (often WhatsApp). App-specific schemes let the guest
// pick their own UPI app instead.
export const UPI_APPS = [
  { id: "gpay", label: "GPay", prefix: "gpay://upi/pay?" },
  { id: "phonepe", label: "PhonePe", prefix: "phonepe://pay?" },
  { id: "paytm", label: "Paytm", prefix: "paytmmp://pay?" },
] as const;

export function upiAppLinks(uri: string): { id: string; label: string; href: string }[] {
  const q = uri.indexOf("?");
  if (!uri.toLowerCase().startsWith("upi://pay") || q < 0) return [];
  const query = uri.slice(q + 1);
  return UPI_APPS.map((a) => ({ id: a.id, label: a.label, href: a.prefix + query }));
}
