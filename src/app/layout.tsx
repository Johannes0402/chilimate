import type { Metadata } from "next";
import { Fraunces, Source_Sans_3 } from "next/font/google";
import { headers } from "next/headers";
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
  title: "Chilimate · investeerdersportaal",
  description:
    "Transparant overzicht van inleg, kas, begroting en vergaderingen voor de Chilimate community op Ometepe.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="nl">
      <body
        className={`${sans.variable} ${heading.variable} font-sans antialiased`}
        data-nonce={nonce}
      >
        {children}
        <Toaster richColors position="top-center" />
      </body>
    </html>
  );
}
