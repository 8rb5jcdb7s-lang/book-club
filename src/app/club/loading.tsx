export default function Loading() {
  return (
    <div className="mx-auto max-w-5xl space-y-8" aria-busy="true">
      <div className="skel h-9 w-40" />
      <div className="grid gap-4 sm:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skel h-44" />
        ))}
      </div>
      <div className="skel h-64" />
    </div>
  )
}
