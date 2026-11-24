import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { RegistrarServiceWorker } from "@/components/pwa/RegistrarServiceWorker";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "STI Atende | SEMA-MT", template: "%s | STI Atende" },
  description: "Central de suporte de TI da SEMA-MT com assistente de IA",
  applicationName: "STI Atende",
  // App no celular (Sprint 22): no iPhone/iPad abre em tela cheia quando adicionado à Tela de Início.
  appleWebApp: { capable: true, title: "STI Atende", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#1a202c",
  // Ocupa a tela toda (inclusive atrás do notch); as margens seguras ficam no AppShell e no login.
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        <RegistrarServiceWorker />
      </body>
    </html>
  );
}
