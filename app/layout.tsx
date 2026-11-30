import type { Metadata } from "next";
// Pisave so v paketu (brez prenosa z Google Fonts ob gradnji).
import "@fontsource-variable/inter";
import "@fontsource/nunito/700.css";
import "@fontsource/nunito/800.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Abrakadabrica",
  description: "Vsak večer nova pravljica za lahko noč.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="sl">
      <body>{children}</body>
    </html>
  );
}
