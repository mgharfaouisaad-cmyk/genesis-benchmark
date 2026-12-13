import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GENESIS Benchmark — Intelligence comparative",
  description: "Mesurez, comparez et améliorez la performance de votre organisation grâce à des benchmarks confidentiels.",
  metadataBase: new URL("https://genesis.1saz.com"),
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fr"><body>{children}</body></html>;
}
