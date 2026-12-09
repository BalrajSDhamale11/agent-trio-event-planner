import type { Metadata } from "next";
import { Sora, DM_Sans } from "next/font/google";
import "./globals.css";

const sora = Sora({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  variable: "--font-sora",
  display: "swap",
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-dm-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "The Agent Trio — AI Event Planner",
  description:
    "Three collaborative AI agents plan, budget in INR, and stress-test your event schedule and checklist.",
  openGraph: {
    title: "The Agent Trio — AI Event Planner",
    description:
      "Three collaborative AI agents plan, budget in INR, and stress-test your event schedule and checklist.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "The Agent Trio — AI Event Planner",
    description:
      "Three collaborative AI agents plan, budget in INR, and stress-test your event schedule and checklist.",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${sora.variable} ${dmSans.variable} dark`}>
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#0B1020] text-[#E8ECF8] font-sans antialiased selection:bg-[#8B7CFF]/30 selection:text-[#E8ECF8]"
      >
        {children}
      </body>
    </html>
  );
}
