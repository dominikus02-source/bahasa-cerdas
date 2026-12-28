import { Skeleton, SkeletonCard } from "@/components/ui/skeleton"

export default function JalurLoading() {
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-3 py-6 sm:px-6">
      <p role="status" className="text-sm text-bc-text-2">Memuat Jalur Cerdas…</p>
      <Skeleton rounded="card" className="block h-48 w-full" />
      <SkeletonCard />
      <SkeletonCard />
    </div>
  )
}
