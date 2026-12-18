"use client"

import { useState } from "react"
import { PraBacaPelajaran } from "@/components/jalur/PraBacaPelajaran"
import { soalUntukKlien, UNIT_PRABACA } from "@/lib/jalur-cerdas/prabaca-konten"

const ADEGAN = ["mulai", "angka", "suku", "frasa"] as const

export function PraBacaContoh() {
  const [adegan, setAdegan] = useState<(typeof ADEGAN)[number]>("mulai")
  if (adegan === "mulai") {
    return (
      <div>
        <Sakelar nilai={adegan} onPilih={setAdegan} />
        <PraBacaPelajaran unitId="pratinjau" judul="Mengenal Huruf Vokal dan Bunyi" soal={soalUntukKlien(UNIT_PRABACA[0].soal)} />
      </div>
    )
  }
  const unit = adegan === "angka" ? UNIT_PRABACA[2] : adegan === "suku" ? UNIT_PRABACA[3] : UNIT_PRABACA[5]
  const mulaiDi = adegan === "angka" ? 1 : 0
  const soal = soalUntukKlien(unit.soal).slice(mulaiDi)
  return (
    <div>
      <Sakelar nilai={adegan} onPilih={setAdegan} />
      <PraBacaLangsung judul={unit.judul} soal={soal} />
    </div>
  )
}

function PraBacaLangsung({
  judul,
  soal,
}: {
  judul: string
  soal: ReturnType<typeof soalUntukKlien>
}) {
  return <PraBacaPelajaran unitId="pratinjau" judul={judul} soal={soal} langsung />
}

function Sakelar({
  nilai,
  onPilih,
}: {
  nilai: (typeof ADEGAN)[number]
  onPilih: (nilai: (typeof ADEGAN)[number]) => void
}) {
  return (
    <div className="fixed bottom-3 left-3 z-50 flex gap-2">
      {ADEGAN.map((item) => (
        <button
          key={item}
          type="button"
          onClick={() => onPilih(item)}
          className={`rounded-full px-3 py-2 text-xs font-bold ${nilai === item ? "bg-bc-accent text-bc-on-brand" : "bg-bc-surface text-bc-text"}`}
        >
          {item}
        </button>
      ))}
    </div>
  )
}
