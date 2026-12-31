import type { Metadata, Viewport } from "next";
import { Fraunces, Source_Sans_3 } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const sans = Source_Sans_3({
  variable: "--font-sans",
  subsets: ["latin"],
});

const heading = Fraunces({
  variable: "--font-heading",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Chilamate · investeerdersportaal",
  description:
    "Transparant overzicht van inleg, kas, voorstellen, begroting en vergaderingen voor de Chilamate community op Ometepe.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#1f5c45",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="nl">
      <body className={`${sans.variable} ${heading.variable} font-sans antialiased`}>
        {children}
        <Toaster
          richColors
          position="top-center"
          offset={{ top: "4.75rem" }}
          mobileOffset={{ top: "4.75rem" }}
        />
      </body>
    </html>
  );
}
