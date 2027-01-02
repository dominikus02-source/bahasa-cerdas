"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { LogOut } from "lucide-react";
export function JuniorLogout() {
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState(false);
  return <div><Button variant="secondary" block size="lg" loading={busy} onClick={async()=>{
    setBusy(true);setError(false);
    try {const res = await fetch("/api/junior-domain/logout",{method:"POST",credentials:"same-origin"});if(!res.ok)throw Error(); window.location.replace("/");}
    catch{setError(true);setBusy(false);}
  }}><LogOut size={18} aria-hidden /> Keluar dari Junior</Button>
  {error && <p role="alert" className="mt-2 text-bc-text-2">Belum dapat keluar, coba lagi.</p>}</div>;
}
