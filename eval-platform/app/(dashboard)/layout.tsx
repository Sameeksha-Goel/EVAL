import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { prisma } from "@/lib/db/prisma"
import { Sidebar } from "@/components/layout/sidebar"

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await auth()
  if (!session) redirect("/login")

  const [firm, unpaidInvoiceCount] = await Promise.all([
    prisma.firm.findUnique({
      where: { id: session.user.firm_id },
      select: { name: true },
    }),
    prisma.invoice.count({
      where: { firm_id: session.user.firm_id, status: "sent" },
    }),
  ])

  return (
    <div className="flex min-h-screen bg-gray-50">
      <Sidebar
        userName={session.user.name}
        userRole={session.user.role}
        firmName={firm?.name ?? ""}
        unpaidInvoiceCount={unpaidInvoiceCount}
      />
      <main className="flex-1 p-6 overflow-y-auto">{children}</main>
    </div>
  )
}
