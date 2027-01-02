"use client"

import { useEffect, useRef, useState } from "react"
import styles from "./junior.module.css"

export function CerdasGreeting() {
  const [greeting, setGreeting] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  function greet() {
    if (timer.current) clearTimeout(timer.current)
    setGreeting(true)
    timer.current = setTimeout(() => setGreeting(false), 1500)
  }
  return (
    <>
      <button type="button" className={styles.monsterTap + (greeting ? " " + styles.monsterGreeting : "")} aria-label="Sapa Cerdas" onClick={greet}>
        {/* Authenticated private art, deliberately not routed through the image optimizer. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/api/arena-junior/pratinjau/art/cerdas" alt="" width={291} height={359} />
      </button>
      <span className={styles.monsterSpeech} role="status" aria-live="polite">{greeting ? "Halo, Sahabat Kata!" : ""}</span>
    </>
  )
}
