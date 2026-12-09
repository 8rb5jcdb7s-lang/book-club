export default function Loading() {
  return (
    <div className="grid gap-6 lg:grid-cols-3" aria-busy="true" aria-label="Loading">
      <div className="space-y-6 lg:col-span-2">
        <div className="skel h-72 rounded-3xl" />
        <div className="skel h-48 rounded-3xl" />
      </div>
      <div className="space-y-6">
        <div className="skel h-64 rounded-3xl" />
        <div className="skel h-40 rounded-3xl" />
      </div>
    </div>
  )
}
