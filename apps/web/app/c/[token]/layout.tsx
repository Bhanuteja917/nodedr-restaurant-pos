import type { Metadata, Viewport } from "next";

// Counter QR: a guest orders on their own phone. Same public shell as the
// kiosk (no sidebar, no auth, no staff links); the token in the URL is the
// branch's kiosk token and only lets the phone read the menu and order.

export const metadata: Metadata = {
  title: "Order",
  robots: { index: false, follow: false },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#6D4AFF",
};

export default function CounterOrderLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {/* The kiosk screens size their text in rem; on a phone keep it a
          comfortable reading size instead of the kiosk's screen-scaled one. */}
      <style>{`
        html { font-size: clamp(12px, 3.4vw, 16px); }
        html, body { overscroll-behavior: none; }
      `}</style>
      <div className="kiosk-root fixed inset-0 overflow-hidden bg-background text-foreground">
        {children}
      </div>
    </>
  );
}
