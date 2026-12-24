"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { loadClassMemberships, type MembershipSummary } from "@/lib/classroom/membership-list";
import { useBerandaHref } from "@/lib/arena-scope";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Users, Copy, CheckCircle, BookOpen, GraduationCap, ChevronRight, Clock, RefreshCw, Crown } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { trackProductEvent } from "@/lib/analytics/product-track";

interface Group {
  id: string;
  name: string;
  description: string | null;
  grade: string;
  accessCode: string;
  memberCount: number;
  guruNama?: string | null;
  teacher?: { fullName: string; avatar: string | null } | null;
}

export default function GabungKelasPage() {
  const berandaHref = useBerandaHref();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [code, setCode] = useState("");
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState<Group | null>(null);
  const [myGroups, setMyGroups] = useState<MembershipSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [groupsError, setGroupsError] = useState("");
  const groupsRequest = useRef(0);
  const joinRequest = useRef(0);
  const redirectTimer = useRef<ReturnType<typeof setTimeout>|null>(null);

  // Deep-link: pre-fill code from ?kode= query param (Q1.1)
  useEffect(() => {
    const kode = searchParams.get("kode");
    if (kode && kode.trim().length > 0) {
      setCode(kode.trim().toUpperCase());
      trackProductEvent("class_invite_opened");
    }
  }, [searchParams]);

  const fetchGroups = useCallback(async () => {
    const request = ++groupsRequest.current;
    setLoading(true);
    setGroupsError("");
    const result = await loadClassMemberships();
    if (request !== groupsRequest.current) return;
    if (result.ok) {
      setMyGroups(result.memberships);
    } else {
      setMyGroups([]);
      setGroupsError(result.error);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void fetchGroups();
    return () => { groupsRequest.current += 1; joinRequest.current += 1; if(redirectTimer.current!==null)clearTimeout(redirectTimer.current); };
  }, [fetchGroups]);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || joining) return;
    const request=++joinRequest.current;
    setJoining(true);
    setError("");
    setSuccess(null);
    try {
      const res = await fetch("/api/group/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessCode: code.trim() }),
      });
      const data = await res.json();
      if(request!==joinRequest.current)return;
      if(res.status===403 && data?.code==="STUDENT_CONSENT_REQUIRED"){
        const message=typeof data.error==="string"&&data.error.trim()?data.error:"Persetujuan orang tua atau wali diperlukan.";
        // An explicit refusal supersedes any older membership GET already in flight.
        groupsRequest.current += 1;
        setMyGroups([]);
        setGroupsError(message);
        setLoading(false);
        setError(message);
        return;
      }
      if (!res.ok || data?.error || typeof data?.group?.id!=="string" || typeof data.group.name!=="string" || typeof data.group.grade!=="string") {
        setError(typeof data?.error==="string"&&data.error.trim()?data.error:"Belum berhasil bergabung. Coba lagi.");
      } else {
        setSuccess(data.group);
        setCode("");
        // P8B: koneksi guru-murid eksplisit (tanpa data finansial).
        trackProductEvent("gcs_student_joined", {
          classId: data.group?.id ?? "",
        });
        redirectTimer.current=setTimeout(() => {if(request===joinRequest.current)router.push(berandaHref);}, 3000);
      }
    } catch (e) {
      if(request===joinRequest.current)setError("Terjadi kesalahan");
    } finally {
      if(request===joinRequest.current)setJoining(false);
    }
  };

  return (
    <div className="min-h-screen bg-bc-surface-2">
      <div className="bg-gradient-to-r from-violet-600 to-purple-600 text-white py-10 px-4">
        <div className="max-w-2xl mx-auto">
          <Link href={berandaHref} className="inline-flex items-center gap-2 text-white/70 hover:text-white mb-4 text-sm">
            <ChevronRight className="w-4 h-4 rotate-180" /> Kembali
          </Link>
          <div className="flex items-center gap-3">
            <Users className="w-8 h-8" />
            <div>
              <h1 className="text-2xl font-bold">Gabung Kelas</h1>
              <p className="text-violet-100 text-sm">Masukkan kode dari guru untuk bergabung</p>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-6 space-y-6">
        <Card className="p-6 border-0 shadow-lg rounded-2xl">
          <form onSubmit={handleJoin} className="space-y-4">
            <div>
              <label htmlFor="class-access-code" className="block text-sm font-medium text-foreground mb-2">Kode Akses Kelas</label>
              <input
                id="class-access-code"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                className="w-full h-14 px-5 rounded-xl border-2 border-border bg-bc-surface focus:border-bc-violet focus:outline-none text-center font-mono text-xl font-bold tracking-widest uppercase"
                placeholder="XXXXXXXX"
                maxLength={8}
                required
              />
              <p className="text-xs text-muted-foreground mt-2 text-center">
                Kode 8 karakter dari guru
              </p>
            </div>

            {error && (
              <div role="alert" className="p-3 bg-bc-danger-soft border border-bc-danger/25 rounded-xl text-sm text-bc-danger text-center">
                {error}
              </div>
            )}

            {success && (
              <div className="p-4 bg-bc-success-soft border-2 border-bc-success/25 rounded-xl">
                <div className="flex items-center gap-2 mb-2">
                  <CheckCircle className="w-5 h-5 text-bc-success" />
                  <span className="font-bold text-bc-success">Berhasil bergabung!</span>
                </div>
                <p className="text-sm text-bc-success">
                  Anda bergabung dengan kelas {success.name} - Kelas {success.grade}
                </p>
                {success.guruNama && (
                  <p className="text-xs text-bc-success mt-1">
                    Guru: {success.guruNama}
                  </p>
                )}
                <p className="text-xs text-bc-success mt-1">Mengalihkan ke beranda...</p>
              </div>
            )}

            <Button
              type="submit"
              disabled={joining || !code.trim() || !!success}
              className="w-full h-12 bg-violet-600 hover:bg-violet-700 text-white font-bold text-base rounded-xl"
            >
              {joining ? (
                <span className="flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  Bergabung...
                </span>
              ) : (
                "Gabung Kelas"
              )}
            </Button>
          </form>
        </Card>

        {loading ? (
          <p role="status" className="text-sm text-muted-foreground">Memuat kelas saya...</p>
        ) : groupsError ? (
          <Card className="p-4 border border-bc-danger/25">
            <p role="alert" className="text-sm text-bc-danger">{groupsError}</p>
            <Button type="button" variant="outline" className="mt-3" onClick={() => void fetchGroups()}>
              Coba Lagi
            </Button>
          </Card>
        ) : myGroups.length === 0 ? (
          <p className="text-sm text-muted-foreground">Belum ada kelas yang diikuti.</p>
        ) : null}

        {!loading && !groupsError && myGroups.length > 0 && (
          <div>
            <h3 className="font-bold text-foreground mb-3 text-sm">Kelas Saya</h3>
            <div className="space-y-2">
              {myGroups.map((m) => (
                <Link key={m.id} href={`/murid/kelasku/${m.group.id}`}>
                  <Card className="p-4 border border-border hover:border-bc-violet/25 hover:shadow-md transition-all cursor-pointer">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-bc-violet-soft flex items-center justify-center text-bc-violet font-bold shrink-0">
                        {m.group.name.charAt(0)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-foreground text-sm">{m.group.name}</p>
                        <p className="text-xs text-muted-foreground">Kelas {m.group.grade} · Bergabung {new Date(m.joinedAt).toLocaleDateString("id-ID")}</p>
                        {m.role === "ketua" && (
                          <span className="inline-flex items-center gap-1 text-xs text-bc-warning font-medium mt-0.5">
                            <Crown className="w-3 h-3" /> Ketua Kelas
                          </span>
                        )}
                      </div>
                      {m.role === "ketua" ? (
                        <Crown className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0" />
                      ) : (
                        <CheckCircle className="w-4 h-4 text-green-500 dark:text-green-400 shrink-0" />
                      )}
                    </div>
                  </Card>
                </Link>
              ))}
            </div>
          </div>
        )}

        <Card className="p-5 bg-bc-violet-soft border-2 border-bc-violet/25">
          <h3 className="font-bold text-violet-900 dark:text-violet-300 text-sm mb-2 flex items-center gap-2">
            <GraduationCap className="w-4 h-4" />
            Cara Bergabung
          </h3>
          <ol className="text-sm text-muted-foreground space-y-1.5 list-decimal list-inside">
            <li>Guru memberikan kode akses 8 karakter</li>
            <li>Masukkan kode pada kolom di atas</li>
            <li>Klik "Gabung Kelas" untuk bergabung</li>
            <li>Setelah bergabung, kamu bisa mengerjakan tugas dari guru</li>
          </ol>
        </Card>
      </div>
    </div>
  );
}