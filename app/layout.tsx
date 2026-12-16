import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { headers } from "next/headers";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host?.includes("localhost") ? "http" : "https");
  const metadataBase = host ? new URL(`${protocol}://${host}`) : undefined;
  const socialImage = metadataBase ? new URL("/og.png", metadataBase).toString() : undefined;
  const title = "Meus Pilla — Seu dinheiro, do seu jeito";
  const description = "Organize receitas, despesas, cartões, contas e metas em um só lugar.";
  return {
    title,
    description,
    metadataBase,
    icons: { icon: "/favicon.png", shortcut: "/favicon.png", apple: "/meus-pilla-logo.png" },
    manifest: "/manifest.webmanifest",
    appleWebApp: {
      capable: true,
      title: "Meus Pilla",
      statusBarStyle: "black-translucent",
    },
    openGraph: {
      title,
      description,
      siteName: "Meus Pilla",
      type: "website",
      images: socialImage ? [{ url: socialImage, width: 1200, height: 630, alt: "Meus Pilla — Seu dinheiro, do seu jeito" }] : undefined,
    },
    twitter: { card: "summary_large_image", title, description, images: socialImage ? [socialImage] : undefined },
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body className={`${geistSans.variable} ${geistMono.variable}`}>{children}</body>
    </html>
  );
}
