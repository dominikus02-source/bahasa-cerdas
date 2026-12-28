import { identitySelect } from "@/lib/account/identity";
import { db } from "@/lib/db"
import { getUser } from "@/lib/supabase/server"
import { isUmum, UMUM_HOME } from "@/lib/auth/roles"
import { redirect } from "next/navigation"
import Link from "next/link"
import { ArrowLeft, Heart, MessageCircle, Eye, Clock, Sparkles, BookOpen, FileText, Smile, Music, MessageSquare } from "lucide-react"
import { ToggleLike } from "./toggle-like"
import ShareKaryaButton from "@/components/arena/ShareKaryaButton"
import CommentSection from "@/components/arena/CommentSection"
import DeleteKaryaButton from "@/components/arena/DeleteKaryaButton"
import KaryaRewardToast from "@/components/arena/KaryaRewardToast"
import { canUseKarya, accessibleKarya, audienceWhere, karyaUser, karyaMedia } from "@/lib/karya/access"
import UserAvatar from "@/components/arena/UserAvatar"
import UserName from "@/components/arena/UserName"

const typeIcon: Record<string, { icon: React.ReactNode }> = {
  PUISI: { icon: <Sparkles className="w-5 h-5" /> },
  CERPEN: { icon: <BookOpen className="w-5 h-5" /> },
  ARTIKEL: { icon: <FileText className="w-5 h-5" /> },
  ANEKDOT: { icon: <Smile className="w-5 h-5" /> },
  PANTUN: { icon: <Music className="w-5 h-5" /> },
  OPINI: { icon: <MessageSquare className="w-5 h-5" /> },
}
const typeLabel: Record<string, string> = {
  PUISI: "Puisi", CERPEN: "Cerpen", ARTIKEL: "Artikel", ANEKDOT: "Anekdot", PANTUN: "Pantun", OPINI: "Opini",
}

export default async function FeedDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getUser()
  if (!user) redirect("/arena/login")
  // UMUM: halaman ini di luar allowlist Arena UMUM (lib/auth/roles.ts).
  // Guard di level halaman karena layout tidak dirender ulang saat navigasi klien.
  if (isUmum(user.role)) redirect(UMUM_HOME)

  if (!canUseKarya(user)) redirect("/arena/feed")
  const { id } = await params
  const access = await accessibleKarya(user, id)
  if (!access) redirect("/arena/feed")

  const karya = await db.studentKarya.findFirst({
    where: { id, ...audienceWhere(access.audience) },
    include: {
      user: {
        select: {
          id: true, fullName: true, nickname: true, avatar: true,
          equippedFrame: true, equippedNameColor: true, equippedBadge: true,
          ...identitySelect,
        },
      },
      _count: { select: { likes: true, comments: true } },
      likes: { where: { userId: user.id }, take: 1 },
    },
  })

  if (!karya) redirect("/arena/feed")

  const media = karyaMedia(karya, user)
  const author = karyaUser(karya.user, user)
  const authorName = author.displayName

  const rawComments = await db.studentKaryaComment.findMany({
    where: { karyaId: id, ...(access.audience.ids === null ? {} : { userId: { in: access.audience.ids } }) },
    include: {
      user: {
        select: {
          id: true, fullName: true, nickname: true, avatar: true,
          equippedFrame: true, equippedNameColor: true, equippedBadge: true,
          ...identitySelect,
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 20,
  })
  const comments = rawComments.map(c => ({
    ...c,
    createdAt: c.createdAt.toISOString(),
    user: karyaUser(c.user, user),
  }))

  await db.studentKarya.update({ where: { id }, data: { viewsCount: { increment: 1 } } })

  const userLiked = karya.likes.length > 0

  return (
    <div className="arena-page">
      <KaryaRewardToast />
      <div className="flex items-center gap-3 px-4 py-4 border-b border-gray-100 dark:border-slate-800 bg-white dark:bg-slate-800/90 sticky top-0 z-10">
        <Link href="/arena/feed" className="w-9 h-9 rounded-xl bg-gray-100 dark:bg-slate-800/80 flex items-center justify-center text-gray-600 hover:bg-gray-200 transition-all">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <p className="font-semibold text-gray-900 dark:text-slate-100 text-sm">Karya</p>
      </div>

      <div className="px-4 py-5">
        <div className="flex items-center gap-3 mb-4">
          {karya.user ? (
            <>
              <UserAvatar
                size={48}
                avatar={author.avatar}
                frame={karya.user.equippedFrame}
                initials={authorName.charAt(0).toUpperCase() || "?"}
                textClassName="text-base"
              />
              <div>
                <UserName
                  name={authorName}
                  color={karya.user.equippedNameColor}
                  badge={karya.user.equippedBadge}
                  className="font-bold text-gray-900 dark:text-slate-100 text-base"
                  badgeSize={16}
                  isFounder={author.isFounder}
                  isPremium={author.isPremium} badgeKind={author.badgeKind}
                />
                <p className="text-sm text-gray-500 dark:text-slate-400">
                  {typeLabel[karya.type] || karya.type}
                </p>
              </div>
            </>
          ) : (
            <div>
              <p className="font-bold text-gray-900 dark:text-slate-100 text-base">Pengguna</p>
              <p className="text-sm text-gray-500 dark:text-slate-400">{typeLabel[karya.type] || karya.type}</p>
            </div>
          )}
          <span className="ml-auto text-sm text-gray-400 flex items-center gap-1">
            <Clock className="w-4 h-4" /> {waktuLalu(karya.createdAt)}
          </span>
        </div>

        <h1 className="text-xl font-extrabold text-gray-900 dark:text-slate-100 mb-4 arena-balance">{karya.title}</h1>

        {media.coverImage && (
          <img
            src={media.coverImage}
            alt={karya.title}
            className="w-full rounded-2xl border border-gray-100 dark:border-slate-800 mb-5 object-cover max-h-96"
          />
        )}

        <div className="text-base text-gray-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap mb-6">
          {karya.content}
        </div>

        {media.photos.length > 0 && (
          <div className="grid grid-cols-2 gap-2 mb-6">
            {media.photos.map((url) => (
              <img key={url} src={url} alt={karya.title} className="w-full aspect-square rounded-xl border border-gray-100 dark:border-slate-800 object-cover" />
            ))}
          </div>
        )}

        <div className="flex items-center gap-4 py-4 border-t border-gray-100 dark:border-slate-800">
          <ToggleLike karyaId={karya.id} initialLiked={userLiked} initialCount={karya._count.likes} />
          <span className="flex items-center gap-1.5 text-sm text-gray-500 dark:text-slate-400">
            <MessageCircle className="w-5 h-5 text-violet-400" />
            {karya._count.comments}
          </span>
          <ShareKaryaButton karyaId={karya.id} title={karya.title} className="ml-auto text-gray-400 hover:text-violet-500 dark:text-violet-400" />
          <span className="flex items-center gap-1.5 text-sm text-gray-500 dark:text-slate-400 ml-auto">
            <Eye className="w-5 h-5 text-gray-400" />
            {karya.viewsCount || 0}
          </span>
          <DeleteKaryaButton karyaId={karya.id} isOwner={karya.user.id === user.id} />
        </div>
      </div>

      <div className="px-4 pb-6">
        <CommentSection
          karyaId={karya.id}
          initialComments={comments}
          initialCount={karya._count.comments}
          currentUserId={user.id}
        />
      </div>
    </div>
  )
}

function waktuLalu(tanggal: Date) {
  const diff = Date.now() - new Date(tanggal).getTime()
  const menit = Math.floor(diff / 60000)
  if (menit < 1) return "baru saja"
  if (menit < 60) return `${menit}m`
  const jam = Math.floor(menit / 60)
  if (jam < 24) return `${jam}j`
  return `${Math.floor(jam / 24)}h`
}
