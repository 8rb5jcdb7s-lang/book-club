'use client'

import { useState, useTransition } from 'react'
import Avatar from '@/components/Avatar'
import ReactionBar from '@/components/ReactionBar'
import { confirmDialog } from '@/lib/confirm'
import { toast } from '@/lib/toast'
import { addReply, deleteReply } from '@/lib/actions/reactions'
import type { ReactionSummary, ReactionTarget, Reply } from '@/lib/reactions'

function when(iso: string): string {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)}h ago`
  if (minutes < 60 * 24 * 7) return `${Math.floor(minutes / (60 * 24))}d ago`
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

/**
 * Everything people can do in response to a note or a quote: react with an
 * emoji, and reply underneath. Either part is left out until its database
 * table exists (reactions or replies passed as null).
 */
export default function Responses({
  target,
  reactions,
  replies,
  currentUserId,
  className = '',
}: {
  target: ReactionTarget
  reactions: ReactionSummary[] | null
  replies: Reply[] | null
  currentUserId: string | null
  className?: string
}) {
  const [writing, setWriting] = useState(false)
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  if (!reactions && !replies) return null

  function send() {
    setError(null)
    startTransition(async () => {
      const result = await addReply(target, text)
      if (result?.error) return setError(result.error)
      setText('')
      setWriting(false)
      toast('Reply posted')
    })
  }

  async function remove(id: string) {
    if (!(await confirmDialog('Delete this reply?', { confirmLabel: 'Delete', danger: true }))) return
    startTransition(async () => {
      const result = await deleteReply(id)
      if (result?.error) setError(result.error)
    })
  }

  const replyButton = replies && !writing && (
    <button
      type="button"
      onClick={() => setWriting(true)}
      className="inline-flex h-7 items-center rounded-full px-2 text-xs font-extrabold text-stone-500 hover:text-ink"
    >
      Reply
    </button>
  )

  return (
    <div className={className}>
      {reactions ? (
        <ReactionBar target={target} reactions={reactions}>
          {replyButton}
        </ReactionBar>
      ) : (
        replyButton
      )}

      {replies && (replies.length > 0 || writing) && (
        <div className="mt-2.5 space-y-2.5 border-l-2 border-stone-200 pl-3">
          {replies.map((reply) => (
            <div key={reply.id} className="flex items-start gap-2 text-sm not-italic">
              <Avatar name={reply.name} url={reply.avatarUrl} size={6} showTooltip={false} profileId={reply.userId} />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-stone-500">
                  <span className="font-extrabold text-ink">{reply.name}</span> · {when(reply.createdAt)}
                  {reply.userId === currentUserId && (
                    <>
                      {' · '}
                      <button
                        type="button"
                        onClick={() => remove(reply.id)}
                        disabled={pending}
                        className="font-medium hover:text-red-600"
                      >
                        Delete
                      </button>
                    </>
                  )}
                </p>
                <p className="font-sans leading-relaxed [overflow-wrap:anywhere] whitespace-pre-line text-stone-700">
                  {reply.body}
                </p>
              </div>
            </div>
          ))}

          {writing && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                send()
              }}
              className="space-y-2"
            >
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={2}
                maxLength={1000}
                autoFocus
                placeholder="Write a reply…"
                aria-label="Your reply"
                className="input font-sans not-italic"
              />
              <div className="flex items-center gap-2">
                <button type="submit" disabled={pending || !text.trim()} className="btn btn-primary btn-sm">
                  {pending ? 'Sending…' : 'Reply'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWriting(false)
                    setError(null)
                  }}
                  className="btn btn-ghost btn-sm"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  )
}
