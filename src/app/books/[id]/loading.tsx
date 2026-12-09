export default function Loading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <div className="flex flex-col gap-6 sm:flex-row">
        <div className="skel mx-auto aspect-[2/3] w-40 shrink-0 sm:mx-0 sm:w-44" />
        <div className="min-w-0 flex-1 space-y-3">
          <div className="skel h-9 w-3/4" />
          <div className="skel h-5 w-1/2 rounded-lg" />
          <div className="skel h-24 w-full" />
        </div>
      </div>
      <div className="skel h-56 w-full rounded-3xl" />
      <div className="skel h-40 w-full rounded-3xl" />
    </div>
  )
}
