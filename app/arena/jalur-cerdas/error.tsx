"use client"

import Link from "next/link"
import { Button, buttonClass } from "@/components/ui/button"
import { Card } from "@/components/ui/card"

export default function JalurError({ reset }: { reset: () => void }) {
  return (
    <div className="mx-auto max-w-lg p-4">
      <Card variant="surface" className="space-y-3 text-bc-text">
        <h1 role="alert" className="text-lg font-bold">Jalur Cerdas belum bisa dimuat.</h1>
        <Button variant="accent" block onClick={reset}>Coba lagi</Button>
        <Link href="/arena" className={buttonClass({ variant: "quiet", block: true })}>Kembali ke Arena</Link>
      </Card>
    </div>
  )
}
