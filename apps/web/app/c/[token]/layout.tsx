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
  themeColor: "#F0EBFF",
};

export default function CounterOrderLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {/* Phone screens use a normal mobile reading size (the shared option
          sheet sizes its text in rem, so this also keeps it in proportion). */}
      <style>{`
        html { font-size: 15px; }
        html, body { overscroll-behavior: none; }
      `}</style>
      <div className="kiosk-root counter-root fixed inset-0 overflow-hidden bg-background text-foreground">
        {children}
      </div>
    </>
  );
}
