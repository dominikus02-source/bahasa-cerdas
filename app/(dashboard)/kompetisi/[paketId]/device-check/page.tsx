"use client"

import { use, useEffect } from "react"
import { useRouter } from "next/navigation"
import { useKompetisiHref } from "@/lib/arena-scope"

export default function DeviceCheckPage({ params }: { params: Promise<{ paketId: string }> }) {
  const { paketId } = use(params)
  const router = useRouter()
  const kompetisiHref = useKompetisiHref()

  useEffect(() => {
    router.replace(`${kompetisiHref}/${paketId}`)
  }, [kompetisiHref, paketId, router])

  return (
    <p className="p-6 text-bc-small text-bc-text-2">Membuka petunjuk simulasi...</p>
  )
}
