import { computed, onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import {
  computeTimeRange,
  parseSlotKey,
  slotKey,
  toBlocks,
  toSlotIndex,
  type DragPreview,
  type RangeBlock,
} from './reservationGrid'

type SelectionOptions = {
  /** 선택된 슬롯 키 집합 ("YYYY-MM-DD HH:MM") */
  selected: Ref<Set<string>>
  dayKeys: () => string[]
  isUnavailable: (dateKey: string, time: string) => boolean
  isLocked: () => boolean
}

/**
 * 슬롯 선택: 클릭으로 하나씩 토글, 같은 날짜 안에서 드래그로 구간 토글.
 * 드래그 구간이 모두 선택돼 있었으면 해제하고, 아니면 추가한다.
 */
export function useReservationSelection(options: SelectionOptions) {
  const { selected, dayKeys, isUnavailable, isLocked } = options

  const isDragging = ref(false)
  const dragDateKey = ref<string | null>(null)
  const dragStartTime = ref<string | null>(null)
  const dragCurrentTime = ref<string | null>(null)
  let baseSetDuringDrag = new Set<string>()
  let suppressClickSelection = false

  const clearDragState = () => {
    isDragging.value = false
    dragDateKey.value = null
    dragStartTime.value = null
    dragCurrentTime.value = null
  }

  /** 진행 중인 드래그의 날짜와 예약 가능한 시간 구간 */
  const activeDragRange = (): { dateKey: string; range: string[] } | null => {
    if (!isDragging.value || !dragDateKey.value || !dragStartTime.value || !dragCurrentTime.value) {
      return null
    }
    const dateKey = dragDateKey.value
    const range = computeTimeRange(dragStartTime.value, dragCurrentTime.value).filter(
      (time) => !isUnavailable(dateKey, time),
    )
    return { dateKey, range }
  }

  const onSlotMouseDown = (dateKey: string, time: string, e?: MouseEvent) => {
    if (isUnavailable(dateKey, time) || isLocked()) return
    e?.preventDefault()
    e?.stopPropagation()
    suppressClickSelection = false
    isDragging.value = true
    dragDateKey.value = dateKey
    dragStartTime.value = time
    dragCurrentTime.value = time
    baseSetDuringDrag = new Set(selected.value)
  }

  const onSlotMouseEnter = (dateKey: string, time: string) => {
    if (!isDragging.value || dragDateKey.value !== dateKey || isUnavailable(dateKey, time)) return
    dragCurrentTime.value = time
  }

  const onSlotClick = (dateKey: string, time: string) => {
    if (suppressClickSelection) {
      suppressClickSelection = false
      return
    }
    if (isUnavailable(dateKey, time) || isLocked()) return

    const next = new Set(selected.value)
    const key = slotKey(dateKey, time)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    selected.value = next
  }

  const finishDrag = () => {
    const drag = activeDragRange()
    if (!drag || drag.range.length === 0) {
      clearDragState()
      return
    }

    const { dateKey, range } = drag
    const next = new Set(baseSetDuringDrag)
    const allSelected = range.every((time) => baseSetDuringDrag.has(slotKey(dateKey, time)))

    if (allSelected) {
      range.forEach((time) => next.delete(slotKey(dateKey, time)))
    } else {
      range.forEach((time) => next.add(slotKey(dateKey, time)))
    }

    selected.value = next
    suppressClickSelection = true
    clearDragState()
  }

  const isSelected = (dateKey: string, time: string): boolean => {
    const key = slotKey(dateKey, time)
    const drag = activeDragRange()
    if (!drag || drag.dateKey !== dateKey) return selected.value.has(key)
    if (drag.range.length === 0) return baseSetDuringDrag.has(key)

    const rangeKeys = new Set(drag.range.map((slot) => slotKey(dateKey, slot)))
    const allSelected = drag.range.every((slot) => baseSetDuringDrag.has(slotKey(dateKey, slot)))

    if (allSelected) {
      return baseSetDuringDrag.has(key) && !rangeKeys.has(key)
    }
    return baseSetDuringDrag.has(key) || rangeKeys.has(key)
  }

  const selectedBlocksByDate = computed<Record<string, RangeBlock[]>>(() => {
    const result: Record<string, RangeBlock[]> = {}
    const keys = Array.from(selected.value)

    dayKeys().forEach((dateKey) => {
      const indices = keys
        .filter((key) => key.startsWith(`${dateKey} `))
        .map((key) => toSlotIndex(parseSlotKey(key).time))
        .filter((idx) => idx >= 0)
      result[dateKey] = toBlocks(indices)
    })

    return result
  })

  const dragPreview = computed<DragPreview | null>(() => {
    const drag = activeDragRange()
    if (!drag) return null

    const indices = drag.range.map((time) => toSlotIndex(time)).filter((idx) => idx >= 0)
    if (indices.length === 0) return null

    const start = Math.min(...indices)
    const end = Math.max(...indices)
    return { date: drag.dateKey, start, span: end - start + 1 }
  })

  onMounted(() => document.addEventListener('mouseup', finishDrag))
  onBeforeUnmount(() => document.removeEventListener('mouseup', finishDrag))

  return {
    isSelected,
    onSlotMouseDown,
    onSlotMouseEnter,
    onSlotClick,
    selectedBlocksByDate,
    dragPreview,
  }
}
