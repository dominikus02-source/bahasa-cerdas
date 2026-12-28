import { ImageResponse } from "next/og"

export const runtime = "edge"
export const contentType = "image/png"
export const size = { width: 1200, height: 630 }

// Share previews are public; never include a work's title, excerpt or author.
export default function OGImage() {
  return new ImageResponse(
    <div style={{ width: 1200, height: 630, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "linear-gradient(135deg, #10193C, #633DE1)", color: "white" }}>
      <div style={{ fontSize: 68, fontWeight: 700 }}>Karya BahasaCerdas</div>
      <div style={{ fontSize: 27, marginTop: 18 }}>Masuk untuk melihat karya yang dapat kamu akses.</div>
      <div style={{ fontSize: 22, marginTop: 32 }}>www.bahasacerdas.com</div>
    </div>,
    size
  )
}
