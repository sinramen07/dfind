import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "인용문 탐색/각주 생성기",
  description: "인용문 탐색/각주 생성기",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="min-h-full bg-neutral-50 text-black selection:bg-red-100 selection:text-red-950">
        {children}
      </body>
    </html>
  );
}
