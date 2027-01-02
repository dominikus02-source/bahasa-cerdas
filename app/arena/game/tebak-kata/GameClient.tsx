"use client"

import TebakKataGame from "@/components/game/TebakKata"

export default function TebakKataPage() {
  return (
    <div className="game-env game-env-tebak game-fullscreen min-h-screen bg-[var(--bc-legacy-game-canvas)]">
      <TebakKataGame />
    </div>
  )
}
