export default function Loading() {
  return (
    <div className="mx-auto max-w-2xl space-y-6" aria-busy="true" aria-label="Loading">
      <div className="skel h-10 w-56" />
      <div className="flex gap-2">
        <div className="skel h-8 w-20 rounded-full" />
        <div className="skel h-8 w-24 rounded-full" />
      </div>
      <div className="skel h-72 rounded-3xl" />
      <div className="skel h-48 rounded-3xl" />
    </div>
  )
}
