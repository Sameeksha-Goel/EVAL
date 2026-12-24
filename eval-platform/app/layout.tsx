import type { Metadata } from "next"
import { Geist } from "next/font/google"
import "./globals.css"
import { NextAuthSessionProvider } from "@/components/layout/session-provider"
import { NumberWheelGuard } from "@/components/layout/number-wheel-guard"

const geist = Geist({ subsets: ["latin"], variable: "--font-geist-sans" })

export const metadata: Metadata = {
  title: "EVAL — Valuation Platform",
  description: "AI-powered property valuation workflow",
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geist.variable} h-full antialiased`}>
      <body className="min-h-full">
        <NumberWheelGuard />
        <NextAuthSessionProvider>{children}</NextAuthSessionProvider>
      </body>
    </html>
  )
}
