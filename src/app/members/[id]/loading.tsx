export default function Loading() {
  return (
    <div className="mx-auto max-w-3xl space-y-6" aria-busy="true" aria-label="Loading">
      <div className="flex items-center gap-4">
        <div className="skel size-20 rounded-full" />
        <div className="flex-1 space-y-2">
          <div className="skel h-9 w-1/2" />
          <div className="skel h-4 w-3/4 rounded-lg" />
        </div>
      </div>
      <div className="skel h-40 rounded-3xl" />
      <div className="skel h-64 rounded-3xl" />
    </div>
  )
}
