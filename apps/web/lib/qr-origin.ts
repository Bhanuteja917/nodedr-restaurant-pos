// The address that customer QR codes open: the branch's saved QR address
// (Settings > Customer kiosk), or the address this dashboard is open at.
export function qrOrigin(saved?: string | null): string {
  const base = saved?.trim().replace(/\/+$/, "");
  if (base) return base;
  return typeof window === "undefined" ? "" : window.location.origin;
}
