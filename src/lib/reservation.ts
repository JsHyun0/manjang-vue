import { authHeaders, requestJson } from './api'

export interface ReservationSlot {
  id: string
  date: string // YYYY-MM-DD
  timeSlot: string // HH:MM
  name: string
  title: string | null
  reservedBy: string | null
  startsAt: string
  endsAt: string
  allowSimultaneous: boolean
}

type ReservationListOptions = {
  signal?: AbortSignal
}

export const generateTimeSlots = (): string[] => {
  const slots: string[] = []
  for (let hour = 8; hour <= 23; hour++) {
    const hh = hour.toString().padStart(2, '0')
    slots.push(`${hh}:00`)
    slots.push(`${hh}:30`)
  }
  return slots
}

const RANGE_CACHE_TTL_MS = 10_000

const rangeCache = new Map<string, { expiresAt: number; data: Record<string, ReservationSlot[]> }>()

type ApiReservation = {
  id: string
  reserved_by?: string | null
  reserved_by_name?: string | null
  title?: string | null
  starts_at: string // ISO
  ends_at: string // ISO
  debate_id?: string | null
  allow_simultaneous?: boolean
}

type ReservationUpdatePayload = {
  reservedByName: string
  title?: string | null
}

const pad = (n: number) => n.toString().padStart(2, '0')
const toIsoAt = (date: string, time: string) => {
  const [year, month, day] = date.split('-').map(Number)
  const [hour, minute] = time.split(':').map(Number)
  const baseUtc = Date.UTC(year, month - 1, day, 0, 0, 0)
  const totalMinutes = hour * 60 + minute
  return new Date(baseUtc + totalMinutes * 60000).toISOString()
}

const parseIsoToDate = (iso: string) => new Date(iso)
const minutesBetween = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 60000)
const addDaysToDateKey = (dateKey: string, days: number): string => {
  const [year, month, day] = dateKey.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  date.setUTCDate(date.getUTCDate() + days)
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
}

const generateHalfHourSlotsBetween = (startIso: string, endIso: string): string[] => {
  const start = parseIsoToDate(startIso)
  const end = parseIsoToDate(endIso)
  const total = minutesBetween(start, end)
  const steps = Math.max(0, Math.floor(total / 30))
  const slots: string[] = []
  for (let i = 0; i < steps; i++) {
    const d = new Date(start.getTime() + i * 30 * 60000)
    slots.push(`${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`)
  }
  return slots
}

const cloneByDate = (
  byDate: Record<string, ReservationSlot[]>,
  dateKeys: string[],
): Record<string, ReservationSlot[]> => {
  const cloned: Record<string, ReservationSlot[]> = {}
  dateKeys.forEach((dateKey) => {
    cloned[dateKey] = [...(byDate[dateKey] ?? [])]
  })
  return cloned
}

const pruneRangeCache = () => {
  const now = Date.now()
  rangeCache.forEach((entry, key) => {
    if (entry.expiresAt <= now) {
      rangeCache.delete(key)
    }
  })
}

const invalidateRangeCache = () => {
  rangeCache.clear()
}

/** 예약 한 건을 30분 단위 슬롯으로 펼친다. */
const toSlots = (r: ApiReservation, date: string): ReservationSlot[] => {
  const name = r.reserved_by_name || r.reserved_by || '익명'
  return generateHalfHourSlotsBetween(r.starts_at, r.ends_at).map((timeSlot) => ({
    id: r.id,
    date,
    timeSlot,
    name,
    title: r.title?.trim() || null,
    reservedBy: r.reserved_by ?? null,
    startsAt: r.starts_at,
    endsAt: r.ends_at,
    allowSimultaneous: r.allow_simultaneous ?? false,
  }))
}

/** 실패하면 예외를 던진다. 호출한 쪽에서 빈 목록으로 둘지 정한다. */
export const listReservationsByDateRange = async (
  dateKeys: string[],
  options: ReservationListOptions = {},
): Promise<Record<string, ReservationSlot[]>> => {
  const uniqueSorted = Array.from(new Set(dateKeys)).sort()
  if (uniqueSorted.length === 0) return {}

  pruneRangeCache()
  const cacheKey = uniqueSorted.join('|')
  const cached = rangeCache.get(cacheKey)
  if (cached) return cloneByDate(cached.data, uniqueSorted)

  const first = uniqueSorted[0]
  const endExclusive = addDaysToDateKey(uniqueSorted[uniqueSorted.length - 1], 1)
  const data = await requestJson<ApiReservation[]>(
    `/reservations?start=${encodeURIComponent(first)}&end=${encodeURIComponent(endExclusive)}`,
    { signal: options.signal },
    '예약 목록을 불러오지 못했습니다.',
  )

  const byDate: Record<string, ReservationSlot[]> = {}
  uniqueSorted.forEach((dateKey) => {
    byDate[dateKey] = []
  })
  for (const r of data) {
    const dateKey = r.starts_at.slice(0, 10)
    byDate[dateKey]?.push(...toSlots(r, dateKey))
  }

  rangeCache.set(cacheKey, {
    expiresAt: Date.now() + RANGE_CACHE_TTL_MS,
    data: cloneByDate(byDate, uniqueSorted),
  })
  return byDate
}

export const listReservationsByDate = async (
  date: string,
  options: ReservationListOptions = {},
): Promise<ReservationSlot[]> => {
  return (await listReservationsByDateRange([date], options))[date] ?? []
}

const nextSlot = (time: string): string => {
  const [hh, mm] = time.split(':').map(Number)
  const date = new Date(Date.UTC(2000, 0, 1, hh, mm))
  date.setUTCMinutes(date.getUTCMinutes() + 30)
  if (date.getUTCDate() !== 1) return '24:00'
  return `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`
}

const groupContiguous = (times: string[]): string[][] => {
  const sorted = Array.from(new Set(times)).sort()
  const groups: string[][] = []
  let cur: string[] = []
  for (let i = 0; i < sorted.length; i++) {
    if (i === 0) {
      cur = [sorted[i]]
      continue
    }
    const prev = sorted[i - 1]
    const t = sorted[i]
    if (nextSlot(prev) === t) {
      cur.push(t)
    } else {
      groups.push(cur)
      cur = [t]
    }
  }
  if (cur.length) groups.push(cur)
  return groups
}

export const createReservations = async (
  date: string,
  name: string,
  times: string[],
  debateId?: string | null,
  title?: string | null,
  reservedBy?: string | null,
  allowSimultaneous?: boolean,
): Promise<void> => {
  const headers = await authHeaders()
  try {
    for (const group of groupContiguous(times)) {
      await requestJson(
        '/reservations',
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            reserved_by_name: name,
            title: title?.trim() || null,
            starts_at: toIsoAt(date, group[0]),
            ends_at: toIsoAt(date, nextSlot(group[group.length - 1])),
            debate_id: debateId || null,
            reserved_by: reservedBy?.trim() || null,
            allow_simultaneous: allowSimultaneous ?? false,
          }),
        },
        '예약에 실패했습니다.',
      )
    }
  } finally {
    // 여러 구간 중 일부만 성공했을 수도 있으므로 항상 비운다
    invalidateRangeCache()
  }
}

export const updateReservation = async (
  reservationId: string,
  payload: ReservationUpdatePayload,
): Promise<void> => {
  const normalizedName = payload.reservedByName.trim()
  if (!normalizedName) {
    throw new Error('예약자 이름은 비워둘 수 없습니다.')
  }

  await requestJson(
    `/reservations/${encodeURIComponent(reservationId)}`,
    {
      method: 'PATCH',
      headers: await authHeaders(),
      body: JSON.stringify({
        reserved_by_name: normalizedName,
        title: payload.title?.trim() || null,
      }),
    },
    '예약 수정에 실패했습니다.',
  )
  invalidateRangeCache()
}

export const deleteReservation = async (reservationId: string): Promise<void> => {
  await requestJson(
    `/reservations/${encodeURIComponent(reservationId)}`,
    { method: 'DELETE', headers: await authHeaders() },
    '예약 삭제에 실패했습니다.',
  )
  invalidateRangeCache()
}
