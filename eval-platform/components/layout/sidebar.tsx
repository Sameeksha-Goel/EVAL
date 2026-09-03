"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { signOut } from "next-auth/react"
import { Role } from "@prisma/client"
import { cn } from "@/lib/utils"

interface NavItem {
  label: string
  href: string
  roles: Role[]
}

const navItems: NavItem[] = [
  { label: "Dashboard", href: "/", roles: ["admin", "valuer", "drafter", "field_staff"] },
  { label: "Cases", href: "/cases", roles: ["admin", "valuer", "drafter"] },
  { label: "Site Visits", href: "/site-visits", roles: ["admin", "field_staff"] },
  { label: "Analytics", href: "/analytics", roles: ["admin"] },
  { label: "Settings", href: "/settings", roles: ["admin"] },
]

interface SidebarProps {
  userName: string
  userRole: Role
  firmName: string
  unpaidInvoiceCount?: number
}

export function Sidebar({ userName, userRole, firmName, unpaidInvoiceCount = 0 }: SidebarProps) {
  const pathname = usePathname()

  const visible = navItems.filter((item) => item.roles.includes(userRole))

  return (
    <aside className="w-56 shrink-0 flex flex-col border-r bg-white h-screen sticky top-0">
      <div className="px-4 py-5 border-b">
        <p className="font-bold text-base leading-tight">EVAL</p>
        <p className="text-xs text-muted-foreground mt-0.5 leading-tight">{firmName}</p>
      </div>

      <nav className="flex-1 px-2 py-4 space-y-0.5 overflow-y-auto">
        {visible.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition-colors",
              (item.href === "/" ? pathname === "/" : pathname.startsWith(item.href))
                ? "bg-gray-100 text-gray-900"
                : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
            )}
          >
            <span>{item.label}</span>
            {item.href === "/cases" && unpaidInvoiceCount > 0 && (
              <span className="inline-flex items-center justify-center rounded-full bg-amber-500 text-white text-[10px] font-bold min-w-[18px] h-[18px] px-1 leading-none">
                {unpaidInvoiceCount}
              </span>
            )}
          </Link>
        ))}
      </nav>

      <div className="px-4 py-4 border-t space-y-1">
        <p className="text-sm font-medium truncate">{userName}</p>
        <p className="text-xs text-muted-foreground capitalize">{userRole.replace("_", " ")}</p>
        <button
          onClick={() => signOut({ callbackUrl: "/login" })}
          className="mt-2 text-xs text-gray-500 hover:text-gray-900 transition-colors"
        >
          Sign out
        </button>
      </div>
    </aside>
  )
}
