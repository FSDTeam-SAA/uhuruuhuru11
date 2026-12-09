import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { connection } from "next/server";
import { Inter, Playfair_Display } from "next/font/google";
import "./globals.css";
import MainProviders from "@/Providers/MainProviders";
import Provider from "@/Providers/Provider";
import { Toaster } from "sonner";

const body = Inter({ variable: "--font-body", subsets: ["latin"], display: "swap" });
const display = Playfair_Display({ variable: "--font-display-face", subsets: ["latin"], weight: ["600", "700", "800", "900"], display: "swap" });

export const metadata: Metadata = {
  title: "LEARN II DRIVE | II LEARN ACADEMY",
  description:
    "See it. Learn it. Experience it. Practice it. Master it. Interactive driving lessons with an AI driving coach.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // A fresh CSP nonce requires rendering each document per request.
  await connection();
  const authConfigured =
    process.env.NODE_ENV !== "production" || Boolean(process.env.NEXTAUTH_SECRET);

  return (
    <html lang="en">
      <body
        className={`${body.variable} ${display.variable} antialiased`}
        // The family name is set directly as well: the generated variable class name can differ between the server and CSS builds.
        style={{ "--font-display-face": display.style.fontFamily } as CSSProperties}
      >
        <MainProviders>
          <Provider authConfigured={authConfigured}>{children}</Provider>
        </MainProviders>
        <Toaster position="top-center" closeButton theme="dark" />
      </body>
    </html>
  );
}
