import type { Metadata, Viewport } from "next";
import { Nunito } from "next/font/google";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

// latin-ext covers č, ć, š, ž, đ.
const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Usput – dijeljenje prijevoza", template: "%s · Usput" },
  description:
    "Dijeli svakodnevni prijevoz sa susjedima koji idu istim putem i podijeli trošak goriva.",
  applicationName: "Usput",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f6f8" },
    { media: "(prefers-color-scheme: dark)", color: "#0e1820" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="hr" className={nunito.variable} suppressHydrationWarning>
      <body className="min-h-dvh">
        <a
          href="#sadrzaj"
          className="bg-primary text-primary-foreground sr-only z-50 rounded-lg px-4 py-3 font-semibold focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
        >
          Preskoči na sadržaj
        </a>
        <ThemeProvider>
          {children}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
