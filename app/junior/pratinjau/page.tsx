import Link from "next/link"
import Image from "next/image"
import { notFound, redirect } from "next/navigation"
import { ArrowLeft, ArrowRight, BookOpen, ChevronRight, Clock3, Headphones, Leaf, Lock, Map, MessageCircle, Pencil, ShieldCheck, Sprout } from "lucide-react"
import { getUser } from "@/lib/supabase/server"
import { loginUrlWithNext } from "@/lib/auth/login-next"
import { JUNIOR_PREVIEW_PATH, PILOT_GRADES, PILOT_LABELS, juniorPilotAllowed, pilotBand, pilotGames, pilotGrade, pilotHref } from "@/lib/arena-junior/pilot"
import { playgroundArtReady } from "@/lib/arena-junior/playground-art"
import { readPilotCurriculum } from "@/lib/arena-junior/pilot-curriculum"
import { previewAllowed } from "@/lib/nalar/preview-gate.mjs"
import styles from "./junior.module.css"
import { CerdasGreeting } from "./CerdasGreeting"

export const dynamic = "force-dynamic"

export default async function JuniorPreviewPage({ searchParams }: { searchParams: Promise<{ jenjang?: string }> }) {
  const user = await getUser()
  if (!user) redirect(loginUrlWithNext(JUNIOR_PREVIEW_PATH))
  if (!juniorPilotAllowed(user)) notFound()
  const grade = pilotGrade((await searchParams).jenjang)
  const games = pilotGames(grade)
  const artReady = await playgroundArtReady(user)
  const artPath = "/api/arena-junior/pratinjau/art/"
  const curriculum = await readPilotCurriculum(grade, user)
  const lessons = curriculum.units.flatMap(unit => unit.lessons)
  const ready = lessons.filter(lesson => lesson.ready)
  const first = ready[0]
  const listening = ready.filter(lesson => lesson.stimulus === "audio")
  const nalar = games.nalar && previewAllowed(user)
  const lessonHref = (id: string) => `${JUNIOR_PREVIEW_PATH}/pelajaran/${encodeURIComponent(id)}`
  const tk = grade === "TK"
  const copy = grade === "TK" ? "Lihat, sebutkan, dan kenali benda di sekitarmu bersama orang dewasa."
    : grade === "K1" ? "Kenali huruf dan bunyi, temukan kata yang kamu jumpai setiap hari."
    : grade === "K2" || grade === "K3" ? "Baca kata, susun kalimat, dan pahami makna dari cerita sehari-hari."
    : "Telusuri makna, pahami bacaan, dan gunakan bahasa untuk menyampaikan gagasan."

  const guides = tk ? {
    hear: "Pendamping menyebutkan satu nama benda nyata. Ajak anak menunjuk bendanya sambil mendengarkan.",
    speak: "Pilih satu benda di sekitar. Sebutkan namanya bersama pendamping. Anak boleh menunjuk jika belum ingin berbicara.",
    write: "Buat satu garis atau bentuk di kertas. Ceritakan bentuk itu bersama pendamping.",
  } : grade === "K1" || grade === "K2" || grade === "K3" ? {
    hear: "Minta pendamping membaca dua kalimat pendek. Ceritakan kembali satu informasi yang kamu dengar.",
    speak: "Pilih benda favorit. Ceritakan nama, warna, dan satu kegunaannya dalam kalimat sederhana.",
    write: "Tulis satu atau dua kalimat tentang benda di sekitarmu. Periksa huruf kapital dan tanda titik.",
  } : {
    hear: "Minta pendamping membacakan satu paragraf pendek. Catat gagasan utama dan satu rincian yang mendukungnya.",
    speak: "Jelaskan pendapatmu tentang kegiatan menjaga lingkungan sekolah dengan satu alasan yang jelas.",
    write: "Tulis tiga kalimat tentang pengalamanmu. Pastikan kalimat saling terhubung dan periksa ejaannya.",
  }
  const skills = [
    { id:"dengar", name:"Dengar", text:listening.length ? "Latihan menyimak" : "Bersama pendamping", icon:Headphones, art:"dengar-scene", color:"cyan" },
    { id:"jalur", name:"Baca", text:"Gambar dan bacaan", icon:BookOpen, art:"baca-scene", color:"gold" },
    { id:"bicara", name:"Bicara", text:"Bercerita langsung", icon:MessageCircle, art:"bicara-scene", color:"violet" },
    { id:"tulis", name:"Tulis", text:tk ? "Gambar di kertas" : "Latihan di kertas", icon:Pencil, art:"tulis-scene", color:"green" },
  ] as const

  return (
    <main id="beranda" className={`${styles.world} junior-preview-theme`}>
      <div className={styles.wrap}>
        <header className={styles.header}>
          <Link href="/guru/beranda" className={styles.back} aria-label="Kembali ke Beranda Guru"><ArrowLeft size={22} /></Link>
          <div className={styles.brand}><Image src="/brand/bc2026-icon.png" alt="BahasaCerdas" width={42} height={42} /><div><strong>Junior</strong><span>dari BahasaCerdas</span></div></div>
          <nav className={styles.mainNav} aria-label="Navigasi Junior"><a href="#beranda" aria-current="page">Beranda</a><a href="#jalur">Dunia Kata</a><a href="#permainan">Gim</a><a href="#panduan">Panduan</a></nav>
          <span className={styles.pilot}><ShieldCheck size={16} aria-hidden /> Pratinjau pendiri</span>
        </header>
        <div className={styles.tabs} aria-label="Pilih jenjang pratinjau">
          {PILOT_GRADES.map(g => <Link key={g} href={pilotHref(g)} aria-current={g === grade ? "page" : undefined} prefetch={false}>{PILOT_LABELS[g]}</Link>)}
        </div>
        <p className={styles.bandNote}>{pilotBand(grade)} <span>· Pilihan jenjang khusus pendiri; Arena reguler kelas VII–XII tetap terpisah.</span></p>
        <section className={styles.hero + (artReady ? " " + styles.heroWithArt : "")}>
          <div className={styles.heroCopy}>
            <span className={styles.eyebrow}><Sprout size={17} aria-hidden /> {PILOT_LABELS[grade]}</span>
            <p className={styles.greeting}>Halo, Sahabat Kata!</p>
            <h1>{tk ? "Ayo kenali dunia!" : "Ayo jelajah kata!"}</h1>
            <p>{copy}</p>
            {first ? <Link href={lessonHref(first.id)} className={styles.primary} prefetch={false}>Coba pelajaran <ArrowRight size={22} aria-hidden /></Link> : <a href={tk ? "#jalur" : "#permainan"} className={styles.primary}>Jelajahi latihan <ArrowRight size={22} aria-hidden /></a>}
            <span className={styles.heroNote}>Tanpa batas waktu. Berhenti kapan saja.</span>
          </div>
          <div className={styles.heroArt}>
            {artReady ? <>
              {/* Authenticated private illustration; never use a public image optimizer. */}
              <div className={styles.garden} aria-hidden/>
              <div className={styles.monsterFamily}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={artPath+"kata"} alt="Kata, maskot kosakata" width={224} height={333} className={styles.monsterLeft}/>
                <CerdasGreeting />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={artPath+"baca"} alt="Baca, maskot membaca" width={272} height={335} className={styles.monsterRight}/>
              </div>
            </> : <><div className={styles.orb} /><div className={styles.hill} />
              <div className={styles.fallbackLetters}><span>ba</span><span>ca</span></div>
            </>}
            <span className={styles.tileOne} aria-hidden>A</span><span className={styles.tileTwo} aria-hidden>B</span><span className={styles.tileThree} aria-hidden>C</span>
          </div>
        </section>
        <section className={styles.skillSection} aria-labelledby="skill-title">
          <h2 id="skill-title">Pilih petualangan</h2>
          <div className={styles.skillGrid}>{skills.map(({id,name,text,icon:Icon,art,color})=>
            <a key={id} href={"#"+id} className={styles.skillTile} data-color={color}>
              <span aria-hidden className={styles.skillImage} data-illustrated={artReady ? "true" : undefined}>
                {artReady ? <>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={artPath+art} alt="" loading="lazy" width={160} height={184}/></> : null}
                <span className={styles.skillIcon}><Icon size={34} aria-hidden /></span>
              </span><strong>{name}</strong><small>{text}</small>
            </a>)}</div>
        </section>
        <div className={styles.infoGrid}>
          <div><Map aria-hidden /><span><strong>{lessons.length} pelajaran</strong><small>{curriculum.source === "plan" ? "Peta kurikulum, belum tersedia" : "Dalam jenjang ini"}</small></span></div>
          <div><BookOpen aria-hidden /><span><strong>{ready.length} siap dicoba</strong><small>Soal tersedia di sistem</small></span></div>
          <div><ShieldCheck aria-hidden /><span><strong>Ruang uji aman</strong><small>Progres dan nilai tidak disimpan</small></span></div>
        </div>
        {tk && <section className={styles.adult}><Leaf size={24} aria-hidden /><div><strong>Ditemani orang dewasa</strong><p>Aktivitas tanpa skor atau hadiah. Untuk anak usia 3 tahun ke atas, dampingi latihan dan bacakan perintah. Untuk anak di bawah 3 tahun, pilih permainan langsung dengan benda nyata, tanpa layar.</p></div></section>}
        <section id="dengar" className={styles.guidedPanel}>
          <h2><Headphones aria-hidden size={23}/> Dengar</h2>
          <p>{guides.hear}</p>
          {listening.length>0 && <div className={styles.listenLinks}>{listening.map(l=><Link key={l.id} href={lessonHref(l.id)} prefetch={false}>{l.title}<ChevronRight size={18} aria-hidden/></Link>)}</div>}
          {listening.length===0 && <small>Latihan audio digital belum tersedia untuk jenjang ini. Gunakan suara pendamping.</small>}
        </section>
        <section id="permainan" className={styles.section}>
          <div className={styles.sectionHead}><div><span className={styles.kicker}>PILIH PETUALANGAN</span><h2>Ruang bermain</h2></div><span>Belajar lewat bermain</span></div>
          <div className={styles.games}>
            <article className={styles.game}>
              <div className={styles.nalarCover} aria-hidden><div className={styles.letterBlocks}><span>N</span><span>A</span><span>L</span><span>A</span><span>R</span></div><div className={styles.nalarLeaf}><Leaf size={40} /></div></div>
              <div className={styles.gameInfo}><div className={styles.gameLabel}>Nalar &amp; bahasa</div><h3>NALAR</h3><p>Rangkai kata, pilah makna, dan jahit kalimat.</p><span className={styles.meta}>Pilot 40 tingkat · Kelas I–IV</span>
              {nalar ? <Link href="/junior/nalar" className={styles.gameButton} prefetch={false}>Buka pilot NALAR <ChevronRight size={20} aria-hidden /></Link> : <span className={styles.unavailable}><Lock size={17} aria-hidden /> {games.nalar ? "Pilot belum aktif" : "Belum tersedia di jenjang ini"}</span>}</div>
            </article>
            <article className={styles.game}>
              <div className={styles.gameCover}><div className={styles.letterBlocks}><span>K</span><span>A</span><span>T</span><span>A</span></div>{artReady&&<> {/* eslint-disable-next-line @next/next/no-img-element */}<img src={artPath+"cerdas"} alt="" loading="lazy" width={120} height={160} className={styles.gameExplorer}/></>}</div>
              <div className={styles.gameInfo}><div className={styles.gameLabel}>Kosakata &amp; ejaan</div><h3>Bermain Kata</h3><p>Susun huruf dan temukan kata yang tepat.</p><span className={styles.meta}>8 soal tiap permainan · tanpa timer</span>
              {games.bermain ? <Link href={JUNIOR_PREVIEW_PATH + "/bermain-kata?jenjang=" + grade} className={styles.gameButton} prefetch={false}>Coba Bermain Kata <ChevronRight size={20} aria-hidden /></Link> : <span className={styles.unavailable}><Lock size={17} aria-hidden /> Perlu adaptasi PAUD</span>}</div>
            </article>
          </div>
        </section>
        <section className={styles.section} id="jalur">
          <div className={styles.sectionHead}><div><span className={styles.kicker}>JALUR BELAJAR</span><h2>{curriculum.title}</h2></div><span>{curriculum.units.length} unit</span></div>
          <p className={styles.sectionDesc}>{curriculum.source === "plan" ? "Peta materi diambil dari rancangan kurikulum. Soal belum ditemukan di basis data; tidak ada pelajaran yang diklaim siap." : "Buka unit untuk memilih pelajaran yang sudah berisi soal. Ini bukan progres murid."}</p>
          <div className={styles.units}>
            {curriculum.units.map((unit, index) => <details key={unit.order} className={styles.unit} open={index === 0}>
              <summary><span className={styles.number}>{String(unit.order).padStart(2, "0")}</span><span className={styles.unitTitle}><strong>{unit.title}</strong><small>{unit.lessons.filter(l => l.ready).length} dari {unit.lessons.length} siap dicoba</small></span><ChevronRight className={styles.chevron} size={24} aria-hidden /></summary>
              <div className={styles.lessons}>{unit.lessons.map(lesson => <div key={lesson.id} className={styles.lesson}><div><strong>{lesson.title}</strong><span><Clock3 size={14} aria-hidden /> {lesson.minutes} menit</span></div>{lesson.ready ? <Link className={styles.lessonButton} href={lessonHref(lesson.id)} prefetch={false}>Coba</Link> : <span className={styles.pending}>{lesson.reason === "media-wajib-belum-ada" || lesson.reason === "media-belum-tersedia" ? "Media belum siap" : "Disiapkan"}</span>}</div>)}</div>
            </details>)}
          </div>
        </section>
        <section id="panduan" className={styles.guidedSection}>
          <h2>Belajar di luar layar</h2>
          <p>Praktik sederhana, tanpa rekaman, penilaian otomatis, atau penyimpanan jawaban.</p>
          <div className={styles.guidedGrid}>
            <article id="bicara" className={styles.guidedPanel}><h3><MessageCircle size={22} aria-hidden/> Bicara</h3><p>{guides.speak}</p></article>
            <article id="tulis" className={styles.guidedPanel}><h3><Pencil size={22} aria-hidden/> Tulis</h3><p>{guides.write}</p></article>
          </div>
        </section>
        <footer className={styles.footer}>Pratinjau internal BahasaCerdas · tidak menyimpan XP, koin, atau nilai murid. Pada akses murid kelak, jenjang ditentukan oleh kelas terverifikasi di server.</footer>
      </div>
    </main>
  )
}
