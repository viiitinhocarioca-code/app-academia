import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { DemoBar } from "@/components/demo/DemoBar";
import { DEMO_MODE } from "@/lib/demo";
import { PwaRegistrar } from "@/components/pwa/PwaRegistrar";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "ApexFit — Treino & Performance",
    template: "%s | ApexFit",
  },
  description:
    "Plataforma de treino personalizado com execução guiada, cronômetro de descanso e evolução de carga.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "ApexFit",
  },
};

export const viewport: Viewport = {
  themeColor: "#090909",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className={inter.variable}>
      <body className="min-h-dvh bg-[#090909] text-[#F5F5F5] antialiased">
        {DEMO_MODE && <DemoBar />}
        {children}
        <PwaRegistrar />
      </body>
    </html>
  );
}
