import type { Metadata } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import "./globals.css";

const manrope = localFont({
  src: "./fonts/manrope-latin.woff2",
  weight: "200 800",
  variable: "--font-manrope",
  display: "swap",
});
const fraunces = localFont({
  src: [
    { path: "./fonts/fraunces-latin.woff2", weight: "500 650", style: "normal" },
    { path: "./fonts/fraunces-latin-italic.woff2", weight: "500", style: "italic" },
  ],
  variable: "--font-fraunces",
  display: "swap",
  adjustFontFallback: "Times New Roman",
  fallback: ["Georgia", "serif"],
});

export const metadata: Metadata = {
  title: "IndusSeer | Follow your curiosity",
  description: "Trace the links between professional roles, technical tasks, concepts, and the ITS Informatics curriculum.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en" className={`${manrope.variable} ${fraunces.variable}`}><body>{children}</body></html>;
}
