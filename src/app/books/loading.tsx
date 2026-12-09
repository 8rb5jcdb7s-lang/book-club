export default function Loading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading">
      <div className="skel h-10 w-40" />
      <div className="skel h-11 w-full max-w-xs" />
      <div className="grid grid-cols-3 gap-x-4 gap-y-7 sm:grid-cols-4 sm:gap-x-5 md:grid-cols-5 lg:grid-cols-6">
        {Array.from({ length: 12 }, (_, i) => (
          <div key={i} className="space-y-2">
            <div className="skel aspect-[2/3] w-full" />
            <div className="skel h-4 w-4/5 rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  )
}
