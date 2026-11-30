import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";
import { themeBootScript } from "@/components/theme-switch";

const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"] });

export const metadata: Metadata = {
  title: { default: "Ramdan Builders Corporation", template: "%s · Ramdan Builders" },
  description: "Estimates, materials, suppliers and owners for Ramdan Builders Corporation.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${archivo.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body className="min-h-full">
        {children}
        <Toaster position="bottom-center" richColors closeButton theme="system" />
      </body>
    </html>
  );
}
