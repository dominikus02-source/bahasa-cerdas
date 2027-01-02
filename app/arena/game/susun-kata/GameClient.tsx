"use client"

import SusunKataGame from "@/components/game/SusunKata"

export default function SusunKataPage() {
  return (
    <div className="game-env game-env-susun game-fullscreen min-h-screen bg-[var(--bc-legacy-game-canvas)]">
      <SusunKataGame />
    </div>
  )
}
