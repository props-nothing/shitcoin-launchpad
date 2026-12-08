import type { Metadata } from "next";
import Link from "next/link";
import { Space_Grotesk, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import Providers from "@/components/Providers";
import { WalletButton } from "@/components/WalletButton";
import Ambient from "@/components/Ambient";
import Nav from "@/components/Nav";
import Ticker from "@/components/Ticker";
import { NETWORK } from "@/lib/env";

const grotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-grotesk", weight: ["400", "500", "600", "700"] });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono-face", weight: ["400", "500", "600", "700"] });

export const metadata: Metadata = {
  title: "$SHITCOIN Launchpad · tame the shitcoins",
  description: "Every meme is paired to $SHITCOIN. Fixed supply, immutable metadata, LP locked forever, and every fee burns.",
};

function LogoMark() {
  return (
    <span className="logo-mark">
      <img src="/shitcoin.png" alt="$SHITCOIN" width={36} height={36} />
    </span>
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${grotesk.variable} ${mono.variable}`}>
      <body>
        <Ambient />
        <Providers>
          <header className="top">
            <div className="container">
              <Link href="/" className="logo"><LogoMark /> <span><b>$SHITCOIN</b> Launchpad</span></Link>
              <Nav />
              <div className="spacer" />
              {NETWORK !== "mainnet" && <span className="net-pill">{NETWORK}</span>}
              <WalletButton />
            </div>
          </header>
          <Ticker />
          <main className="container">{children}</main>
          <footer className="foot">
            <div className="container row between">
              <span>One coin to tame them all · built on Meteora DBC &amp; DAMM v2</span>
              <span className="mono">every meme paired to $SHITCOIN · every fee burns</span>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
