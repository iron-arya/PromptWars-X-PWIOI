import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MINDTRACE / AI — The Algorithm Control Room",
  description:
    "Computational research laboratory for investigating Binary Search with Socratic AI intelligence powered by Gemini.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="cr-plotting-grid min-h-screen text-[#F0F0E8] antialiased selection:bg-[#D8FF45] selection:text-[#090B0A]">
        {children}
      </body>
    </html>
  );
}
