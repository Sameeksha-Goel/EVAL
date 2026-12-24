"use client"

import { useEffect } from "react"

/**
 * Browsers step a focused <input type="number"> on mouse-wheel, so scrolling
 * the page with the cursor over a field silently changes the typed value
 * (13000 -> 12969). Blur the field on wheel so the page scrolls instead.
 * Mounted once in the root layout: covers every number input in the app.
 */
export function NumberWheelGuard() {
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      const el = e.target
      if (el instanceof HTMLInputElement && el.type === "number" && el === document.activeElement) el.blur()
    }
    document.addEventListener("wheel", onWheel, { passive: true })
    return () => document.removeEventListener("wheel", onWheel)
  }, [])
  return null
}
