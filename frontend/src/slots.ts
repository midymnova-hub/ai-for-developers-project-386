import type { Slot } from './sdk'

export const MOSCOW_TIMEZONE = 'Europe/Moscow'

const dayKeyFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: MOSCOW_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

const dayLabelFormatter = new Intl.DateTimeFormat('ru-RU', {
  timeZone: MOSCOW_TIMEZONE,
  weekday: 'short',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

const timeFormatter = new Intl.DateTimeFormat('ru-RU', {
  timeZone: MOSCOW_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

export type SlotDay = {
  key: string
  label: string
  slots: Slot[]
}

const dateFormatter = new Intl.DateTimeFormat('ru-RU', {
  timeZone: MOSCOW_TIMEZONE,
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

export function formatMoscowTime(iso: string): string {
  return timeFormatter.format(new Date(iso))
}

export function formatMoscowDate(iso: string): string {
  return dateFormatter.format(new Date(iso))
}

export function formatMoscowDateTimeRange(startIso: string, endIso: string): string {
  return `${formatMoscowDate(startIso)}, ${formatMoscowTime(startIso)}–${formatMoscowTime(endIso)} (МСК)`
}

export function groupSlotsByDay(slots: Slot[]): SlotDay[] {
  const days: SlotDay[] = []
  const byKey = new Map<string, SlotDay>()

  for (const slot of slots) {
    const date = new Date(slot.start)
    const key = dayKeyFormatter.format(date)
    let day = byKey.get(key)
    if (day === undefined) {
      day = { key, label: dayLabelFormatter.format(date), slots: [] }
      byKey.set(key, day)
      days.push(day)
    }
    day.slots.push(slot)
  }

  return days
}
