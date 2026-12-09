// Deadline reminders for the book the club is reading. Kept free of imports
// so the timing rules can be checked on their own.

// 'day_left' is a push notification only; the other two are also emails.
export type ReminderKind = 'week_left' | 'day_left' | 'due_today'

// The "one week to go" email is skipped on short reads, where it would land
// right behind the "new book" email.
const MIN_WINDOW_FOR_WEEK_REMINDER = 14

function utc(date: string): number {
  const [y, m, d] = date.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

function daysBetween(from: string, to: string): number {
  return Math.round((utc(to) - utc(from)) / 86_400_000)
}

/**
 * Which reminder, if any, is due today. The week reminder has two days of
 * slack so one missed daily run doesn't lose it; nothing is sent once the
 * finish date has passed.
 */
export function reminderDue(
  dateStarted: string | null,
  targetFinishDate: string | null,
  today: string
): { kind: ReminderKind; daysLeft: number } | null {
  if (!targetFinishDate) return null
  const daysLeft = daysBetween(today, targetFinishDate)
  if (daysLeft === 0) return { kind: 'due_today', daysLeft }
  if (daysLeft === 1) return { kind: 'day_left', daysLeft }
  const window = dateStarted ? daysBetween(dateStarted, targetFinishDate) : Infinity
  if (daysLeft >= 5 && daysLeft <= 7 && window >= MIN_WINDOW_FOR_WEEK_REMINDER) {
    return { kind: 'week_left', daysLeft }
  }
  return null
}
