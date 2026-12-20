import { generateTimeSlots, type ReservationSlot } from './reservation'

/**
 * 예약 주간 그리드의 순수 계산: 날짜·시간 도우미, 슬롯 점유 정보, 예약 블록 배치.
 * 상태는 없고, 뷰와 컴포넌트가 같은 규칙을 쓰도록 한곳에 모아둔다.
 */

export type WeekDay = {
  date: Date
  key: string
  weekday: string
  day: number
}

export type RangeBlock = { start: number; span: number }
export type DragPreview = RangeBlock & { date: string }
export type EventRect = RangeBlock & {
  lane: number
  laneCount: number
  allowSimultaneous: boolean
  reservationId: string
  name: string
  title: string | null
  reservedBy: string | null
  startLabel: string
  endLabel: string
}
export type SlotInfo = { reservationIds: Set<string>; allAllowSimultaneous: boolean }
export type ReservationsByDate = Record<string, ReservationSlot[]>
export type SlotInfoByDate = Record<string, Map<string, SlotInfo>>

const weekdayNames = ['일', '월', '화', '수', '목', '금', '토']

export const timeSlots = generateTimeSlots()
const slotIndexMap = new Map(timeSlots.map((time, idx) => [time, idx]))
export const toSlotIndex = (time: string) => slotIndexMap.get(time) ?? -1

const pad = (n: number) => n.toString().padStart(2, '0')

export const formatDateKey = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

export const startOfDay = (date: Date): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate())

export const addDays = (date: Date, days: number): Date => {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

export const startOfWeekSunday = (date: Date): Date => {
  const start = startOfDay(date)
  start.setDate(start.getDate() - start.getDay())
  return start
}

export const buildWeekDays = (start: Date, count: number): WeekDay[] =>
  Array.from({ length: count }, (_, i) => {
    const date = addDays(start, i)
    return {
      date,
      key: formatDateKey(date),
      weekday: weekdayNames[date.getDay()],
      day: date.getDate(),
    }
  })

const toMinutes = (time: string): number => {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

const addHalfHour = (time: string): string => {
  const [h, m] = time.split(':').map(Number)
  if (Number.isNaN(h) || Number.isNaN(m)) return ''
  const total = h * 60 + m + 30
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`
}

export const isHourMark = (time: string) => time.endsWith(':00')
export const isHalfHourMark = (time: string) => time.endsWith(':30')
export const formatHourLabel = (time: string) => `${pad(Number(time.split(':')[0]))}시`

export const formatDuration = (slotCount: number): string => {
  if (slotCount <= 0) return '0분'

  const totalMinutes = slotCount * 30
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60

  if (hours && minutes) return `${hours}시간 ${minutes}분`
  if (hours) return `${hours}시간`
  return `${minutes}분`
}

export const currentDateKey = () => formatDateKey(new Date())

export const formatKoreanDate = (dateKey: string): string => {
  const [year, month, day] = dateKey.split('-').map(Number)
  if (!year || !month || !day) return dateKey
  return `${year}년 ${month}월 ${day}일`
}

export const isPastDate = (dateKey: string) => dateKey < currentDateKey()
export const isToday = (dateKey: string) => dateKey === currentDateKey()
export const isPastSlot = (dateKey: string, time: string) => {
  const today = currentDateKey()
  if (dateKey < today) return true
  if (dateKey !== today) return false
  const now = new Date()
  return toMinutes(time) <= now.getHours() * 60 + now.getMinutes()
}

export const slotKey = (dateKey: string, time: string) => `${dateKey} ${time}`
export const parseSlotKey = (key: string): { dateKey: string; time: string } => {
  const [dateKey, time] = key.split(' ')
  return { dateKey, time }
}

export const computeTimeRange = (start: string, end: string): string[] => {
  const si = toSlotIndex(start)
  const ei = toSlotIndex(end)
  if (si < 0 || ei < 0) return []
  const from = Math.min(si, ei)
  const to = Math.max(si, ei)
  return timeSlots.slice(from, to + 1)
}

/** 슬롯 인덱스 목록을 연속 구간으로 묶는다 */
export const toBlocks = (indices: number[]): RangeBlock[] => {
  const sorted = [...indices].sort((a, b) => a - b)
  const blocks: RangeBlock[] = []
  let i = 0

  while (i < sorted.length) {
    let j = i + 1
    while (j < sorted.length && sorted[j] === sorted[j - 1] + 1) j++
    blocks.push({ start: sorted[i], span: sorted[j - 1] - sorted[i] + 1 })
    i = j
  }

  return blocks
}

export const buildSlotInfo = (dayReservations: ReservationSlot[]): Map<string, SlotInfo> => {
  const slotMap = new Map<string, SlotInfo>()
  for (const r of dayReservations) {
    const info = slotMap.get(r.timeSlot) ?? {
      reservationIds: new Set<string>(),
      allAllowSimultaneous: true,
    }
    info.reservationIds.add(r.id)
    if (!r.allowSimultaneous) info.allAllowSimultaneous = false
    slotMap.set(r.timeSlot, info)
  }
  return slotMap
}

/** 슬롯이 완전히 차서 새 예약 불가 (2팀 이상, 또는 1팀인데 동시예약 비허용) */
export const isFullyReserved = (info: SlotInfo | undefined): boolean => {
  if (!info || info.reservationIds.size === 0) return false
  if (info.reservationIds.size >= 2) return true
  return !info.allAllowSimultaneous
}

/** 슬롯에 예약 1개 있고 동시예약 허용 중 (추가 예약 가능하지만 동시예약 허용 필요) */
export const isPartiallyReserved = (info: SlotInfo | undefined): boolean => {
  if (!info || info.reservationIds.size !== 1) return false
  return info.allAllowSimultaneous
}

type ReservationGroup = {
  reservationId: string
  name: string
  title: string | null
  reservedBy: string | null
  allowSimultaneous: boolean
}

/** 하루치 30분 슬롯을 예약 블록(시작·길이·좌우 레인)으로 바꾼다 */
export const buildEventRects = (dayReservations: ReservationSlot[]): EventRect[] => {
  const grouped = new Map<string, ReservationGroup & { indices: number[] }>()

  for (const r of dayReservations) {
    const idx = toSlotIndex(r.timeSlot)
    if (idx < 0) continue
    const key = r.id ? `id:${r.id}` : `name:${r.name}-${r.timeSlot}`
    const bucket = grouped.get(key) ?? {
      reservationId: r.id,
      name: r.name,
      title: r.title ?? null,
      reservedBy: r.reservedBy ?? null,
      allowSimultaneous: r.allowSimultaneous,
      indices: [],
    }
    bucket.indices.push(idx)
    grouped.set(key, bucket)
  }

  const intervals: Array<ReservationGroup & { start: number; end: number }> = []
  for (const { indices, ...group } of grouped.values()) {
    indices.sort((a, b) => a - b)
    let s = -1
    let p = -2
    for (const idx of indices) {
      if (idx !== p + 1) {
        if (s !== -1) intervals.push({ ...group, start: s, end: p })
        s = idx
      }
      p = idx
    }
    if (s !== -1) intervals.push({ ...group, start: s, end: p })
  }

  intervals.sort((a, b) => a.start - b.start || b.end - a.end)
  const laneEnds: number[] = []
  const rawRects: Array<Omit<EventRect, 'laneCount'>> = []

  for (const interval of intervals) {
    let lane = 0
    while (lane < laneEnds.length && laneEnds[lane] > interval.start) lane++

    if (lane === laneEnds.length) {
      laneEnds.push(interval.end + 1)
    } else {
      laneEnds[lane] = interval.end + 1
    }

    rawRects.push({
      start: interval.start,
      span: interval.end - interval.start + 1,
      lane,
      allowSimultaneous: interval.allowSimultaneous,
      reservationId: interval.reservationId,
      name: interval.name,
      title: interval.title,
      reservedBy: interval.reservedBy,
      startLabel: timeSlots[interval.start] ?? '',
      endLabel: addHalfHour(timeSlots[interval.end] ?? ''),
    })
  }

  // 각 rect와 겹치는 rect 수를 세어 laneCount 계산 (최대 2)
  return rawRects.map((rect) => {
    let concurrent = 1
    for (const other of rawRects) {
      if (other === rect) continue
      if (rect.start <= other.start + other.span - 1 && other.start <= rect.start + rect.span - 1) {
        concurrent++
      }
    }
    return { ...rect, laneCount: Math.min(concurrent, 2) }
  })
}
