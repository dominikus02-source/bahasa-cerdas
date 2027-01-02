"use client"
import {useState} from "react"
import styles from "./teacher.module.css"
export function TeacherPreviewTools({options}:{options:{id:string;title:string}[]}){
 const [choice,setChoice]=useState(options[0]?.id??"")
 const [drafts,setDrafts]=useState<string[]>([])
 const selected=options.find(o=>o.id===choice)
 return <div className={styles.composer}>
  <section><h3>Draf tugas contoh</h3>
  {!options.length?<p>Belum ada pelajaran siap ditinjau untuk jenjang ini.</p>:<><label>Aktivitas<select value={choice} onChange={e=>setChoice(e.target.value)}>{options.map(o=><option key={o.id} value={o.id}>{o.title}</option>)}</select></label>
  <button disabled={!selected||drafts.includes(choice)} onClick={()=>setDrafts(old=>old.includes(choice)?old:[...old,choice])} className={styles.action}>Simpan draf contoh</button></>}
  </section><section aria-live="polite"><h3>Draf sesi ini</h3>{drafts.length===0?<p>Belum ada draf.</p>:drafts.map(id=><div className={styles.draft} key={id}><strong>{options.find(o=>o.id===id)?.title}</strong><span>Draf lokal</span><button onClick={()=>setDrafts(old=>old.filter(x=>x!==id))}>Hapus draf</button></div>)}</section>
 </div>
}
