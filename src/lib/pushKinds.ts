// The kinds of push notification a member can switch on or off. Kept free of
// imports so both the server and the settings screen can use it.

export const PUSH_KINDS = {
  book: { label: 'New book', hint: 'The club starts its next book.' },
  finished: { label: 'Someone finishes', hint: 'A member crosses the finish line.' },
  reminders: {
    label: 'Deadline reminders',
    hint: 'A week left, a day left, the finish date itself, and a nudge if you’re the last to rate.',
  },
  replies: {
    label: 'Replies and reactions',
    hint: 'Someone replies or reacts to your note or quote.',
  },
} as const

/** What's switched off until a member chooses otherwise. */
export const DEFAULT_MUTED: string[] = ['replies']

/** A member's muted kinds, falling back to the defaults before they've chosen. */
export function mutedKinds(value: unknown): string[] {
  return Array.isArray(value) ? (value as string[]) : DEFAULT_MUTED
}

export type PushKind = keyof typeof PUSH_KINDS

export function isPushKind(value: string): value is PushKind {
  return value in PUSH_KINDS
}

export type PushPayload = {
  title: string
  body: string
  /** Where tapping the notification goes, as a path on the site. */
  url: string
  /** Notifications with the same tag replace each other. */
  tag?: string
  /** Counts toward the red number on the home-screen icon until the app is next opened. */
  mark?: boolean
}
