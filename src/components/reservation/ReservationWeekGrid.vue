<template>
  <div
    ref="scrollerRef"
    class="week-scroller"
    :style="{
      '--slot-count': String(timeSlots.length),
      '--slot-height': `${slotHeight}px`,
      '--day-count': String(days.length),
      '--day-min-width': isMobile ? '136px' : '96px',
    }"
    :aria-busy="initialLoading || refreshing"
    @mousedown="onScrollerMouseDown"
  >
    <p v-if="initialLoading || refreshing" class="sr-only" role="status">
      예약 현황을 불러오는 중입니다.
    </p>

    <div
      class="week-grid"
      :class="[
        animationClass,
        { 'is-refreshing': refreshing, 'is-busy': initialLoading || refreshing },
      ]"
    >
      <div class="corner-head">시간</div>

      <div
        v-for="day in days"
        :key="`head-${day.key}`"
        class="day-head"
        :class="{ 'is-today': isToday(day.key), 'is-past': isPastDate(day.key) }"
      >
        <span class="day-display num">{{ day.day }}일 ({{ day.weekday }})</span>
      </div>

      <div class="time-column num">
        <div
          v-for="time in timeSlots"
          :key="`axis-${time}`"
          class="time-slot-label"
          :class="{ 'is-boundary': isHalfHourMark(time) }"
        >
          <span v-if="isHourMark(time)">{{ formatHourLabel(time) }}</span>
        </div>
        <div class="time-slot-label final">24시</div>
      </div>

      <div
        v-for="(day, dayIndex) in days"
        :key="`col-${day.key}`"
        class="day-column"
        :class="{ 'is-past': isPastDate(day.key) }"
      >
        <div class="slot-grid">
          <button
            v-for="time in timeSlots"
            :key="`${day.key}-${time}`"
            type="button"
            class="slot-cell"
            :class="{
              'is-boundary': isHalfHourMark(time),
              'is-selected': isSelected(day.key, time),
              'is-blocked': isFull(day.key, time) || isPastSlot(day.key, time),
            }"
            :aria-label="`${day.day}일 ${time}`"
            :aria-pressed="isSelected(day.key, time)"
            :disabled="isUnavailable(day.key, time) || disabled"
            @mousedown="onSlotMouseDown(day.key, time, $event)"
            @mouseenter="onSlotMouseEnter(day.key, time)"
            @click="onSlotClick(day.key, time)"
          />
        </div>

        <div class="overlay-layer">
          <template v-if="initialLoading">
            <div
              v-for="sk in skeletonBlocks(dayIndex)"
              :key="`sk-${sk.start}`"
              class="skeleton skeleton-block"
              :style="blockStyle(sk)"
            />
          </template>

          <button
            v-for="ev in eventRectsByDate[day.key] ?? []"
            :key="`ev-${day.key}-${ev.reservationId}-${ev.start}-${ev.span}-${ev.lane}`"
            type="button"
            class="event-block"
            :class="{ 'is-own': isOwn(ev.reservedBy, ev.name) }"
            :title="`${ev.name} (${ev.startLabel}~${ev.endLabel})${isOpenSlot(ev) ? ' · 동시예약 가능' : ''}`"
            :style="eventBlockStyle(ev)"
            @click="emit('open', day.key, ev)"
          >
            <span class="event-name">{{ ev.name }}</span>
            <span class="event-time num">{{ ev.startLabel }}~{{ ev.endLabel }}</span>
            <span v-if="isOpenSlot(ev)" class="chip chip-positive open-slot-chip">동시 가능</span>
          </button>

          <div
            v-for="sb in selectedBlocksByDate[day.key] ?? []"
            :key="`sel-${day.key}-${sb.start}-${sb.span}`"
            class="selection-block confirmed"
            :style="blockStyle(sb)"
          />

          <div
            v-if="dragPreview && dragPreview.date === day.key"
            class="selection-block preview"
            :style="blockStyle(dragPreview)"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  buildEventRects,
  currentDateKey,
  formatHourLabel,
  isFullyReserved,
  isHalfHourMark,
  isHourMark,
  isPastDate,
  isPastSlot,
  isToday,
  timeSlots,
  type EventRect,
  type RangeBlock,
  type ReservationsByDate,
  type SlotInfoByDate,
  type WeekDay,
} from '@/lib/reservationGrid'
import { useReservationSelection } from '@/lib/useReservationSelection'

const props = defineProps<{
  days: WeekDay[]
  reservationsByDate: ReservationsByDate
  slotInfoByDate: SlotInfoByDate
  isMobile: boolean
  /** 첫 로딩: 예약 블록 자리에 스켈레톤을 보여준다 */
  initialLoading: boolean
  /** 기간 이동·새로고침: 이전 데이터를 흐리게 유지한다 */
  refreshing: boolean
  /** 예약 제출 중에는 선택을 잠근다 */
  disabled: boolean
  isOwn: (reservedBy: string | null, name: string) => boolean
}>()

const emit = defineEmits<{
  open: [dateKey: string, event: EventRect]
}>()

const selected = defineModel<Set<string>>('selected', { required: true })

const scrollerRef = ref<HTMLElement | null>(null)

// 모바일은 손가락으로 누르므로 한 칸을 40px로 키운다
const slotHeight = computed(() => (props.isMobile ? 40 : 24))

const isFull = (dateKey: string, time: string) =>
  isFullyReserved(props.slotInfoByDate[dateKey]?.get(time))
const isUnavailable = (dateKey: string, time: string) =>
  isPastSlot(dateKey, time) || isFull(dateKey, time)

const {
  isSelected,
  onSlotMouseDown,
  onSlotMouseEnter,
  onSlotClick,
  selectedBlocksByDate,
  dragPreview,
} = useReservationSelection({
  selected,
  dayKeys: () => props.days.map((day) => day.key),
  isUnavailable,
  isLocked: () => props.disabled,
})

const eventRectsByDate = computed<Record<string, EventRect[]>>(() => {
  const result: Record<string, EventRect[]> = {}
  for (const day of props.days) {
    result[day.key] = buildEventRects(props.reservationsByDate[day.key] ?? [])
  }
  return result
})

const isOpenSlot = (ev: EventRect) => ev.allowSimultaneous && ev.laneCount < 2

const blockStyle = (block: RangeBlock) => ({
  top: `calc(var(--slot-height) * ${block.start} + 2px)`,
  height: `calc(var(--slot-height) * ${block.span} - 4px)`,
})

const eventBlockStyle = (event: EventRect) => {
  if (event.laneCount >= 2) {
    // 2개 예약: 열을 반으로 나누고 사이에 4px 간격
    return {
      ...blockStyle(event),
      left: event.lane === 0 ? '4px' : 'calc(50% + 2px)',
      right: event.lane === 0 ? 'calc(50% + 2px)' : '4px',
    }
  }
  return { ...blockStyle(event), left: '8px', right: '8px' }
}

// 첫 로딩 스켈레톤: 열마다 다른 위치에 예약 블록 모양을 깔아둔다
const skeletonBlocks = (dayIndex: number): RangeBlock[] =>
  Array.from({ length: 4 }, (_, k) => ({
    start: ((dayIndex * 3) % 5) + k * 8,
    span: 2 + ((dayIndex + k) % 3),
  }))

// 기간이 바뀌면 이동 방향으로 짧게 밀어 넣는다
const animationClass = ref('')
let animationTimer: number | null = null
watch(
  () => props.days[0]?.key,
  (next, prev) => {
    if (!next || !prev || next === prev) return
    animationClass.value = next > prev ? 'is-moving-next' : 'is-moving-prev'
    if (animationTimer !== null) window.clearTimeout(animationTimer)
    animationTimer = window.setTimeout(() => {
      animationClass.value = ''
      animationTimer = null
    }, 240)
  },
)

async function scrollToDefaultTime() {
  await nextTick()
  const el = scrollerRef.value
  if (!el) return

  if (!props.days.some((day) => day.key === currentDateKey())) {
    el.scrollTop = 0
    return
  }

  const now = new Date()
  const currentMinutes = now.getHours() * 60 + now.getMinutes()
  const startMinutes = 8 * 60
  const rawIndex = Math.floor((currentMinutes - startMinutes) / 30)
  const index = Math.min(Math.max(rawIndex, 0), timeSlots.length - 1)
  el.scrollTop = Math.max(0, index * slotHeight.value - slotHeight.value * 4)
}

// 데스크톱: 요일 머리글·시간 축을 잡고 끌면 가로로 스크롤한다
let isHorizontalDragging = false
let dragScrollStartX = 0
let dragScrollStartLeft = 0

const onScrollerMouseDown = (e: MouseEvent) => {
  if (props.isMobile || e.button !== 0) return

  const target = e.target as HTMLElement | null
  if (!target?.closest('.day-head, .corner-head, .time-slot-label, .time-column')) return

  const scroller = scrollerRef.value
  if (!scroller) return

  isHorizontalDragging = true
  dragScrollStartX = e.clientX
  dragScrollStartLeft = scroller.scrollLeft
  scroller.classList.add('is-drag-scrolling')
  e.preventDefault()
}

const handleMouseMove = (e: MouseEvent) => {
  if (!isHorizontalDragging) return
  const scroller = scrollerRef.value
  if (!scroller) return
  scroller.scrollLeft = dragScrollStartLeft - (e.clientX - dragScrollStartX)
}

const clearHorizontalDragState = () => {
  if (!isHorizontalDragging) return
  isHorizontalDragging = false
  scrollerRef.value?.classList.remove('is-drag-scrolling')
}

onMounted(() => {
  document.addEventListener('mousemove', handleMouseMove)
  document.addEventListener('mouseup', clearHorizontalDragState)
  void scrollToDefaultTime()
})

onBeforeUnmount(() => {
  document.removeEventListener('mousemove', handleMouseMove)
  document.removeEventListener('mouseup', clearHorizontalDragState)
  clearHorizontalDragState()
  if (animationTimer !== null) window.clearTimeout(animationTimer)
})

defineExpose({ scrollToDefaultTime })
</script>

<style scoped>
.week-scroller {
  position: relative;
  overflow: auto;
  min-height: 560px;
  height: clamp(560px, 74vh, 980px);
  background: var(--surface);
  user-select: none;
  cursor: grab;
}

.week-scroller.is-drag-scrolling {
  cursor: grabbing;
}

.week-grid {
  --time-col-width: 64px;
  display: grid;
  grid-template-columns: var(--time-col-width) repeat(
      var(--day-count),
      minmax(var(--day-min-width), 1fr)
    );
  grid-template-rows: auto 1fr;
  min-width: calc(var(--time-col-width) + var(--day-count) * var(--day-min-width));
  align-items: start;
}

.week-grid.is-moving-next {
  animation: week-shift-next var(--dur-menu) var(--ease);
}

.week-grid.is-moving-prev {
  animation: week-shift-prev var(--dur-menu) var(--ease);
}

@keyframes week-shift-next {
  from {
    opacity: 0.6;
    transform: translateX(8px);
  }
  to {
    opacity: 1;
    transform: translateX(0);
  }
}

@keyframes week-shift-prev {
  from {
    opacity: 0.6;
    transform: translateX(-8px);
  }
  to {
    opacity: 1;
    transform: translateX(0);
  }
}

.corner-head,
.day-head {
  position: sticky;
  top: 0;
  z-index: 20;
  height: 48px;
  display: flex;
  justify-content: center;
  padding: var(--sp-2);
  border-bottom: 1px solid var(--line);
  border-right: 1px solid var(--line);
  background: var(--surface);
}

.corner-head {
  left: 0;
  z-index: 40;
  align-items: flex-end;
  font-size: var(--fs-xs);
  color: var(--text-3);
  font-weight: 500;
}

.day-head {
  align-items: center;
}

.day-display {
  font-size: var(--fs-sm);
  color: var(--text);
  font-weight: 500;
  white-space: nowrap;
  transition: opacity var(--dur-fast) var(--ease);
}

.day-head.is-past .day-display {
  color: var(--text-3);
}

.day-head.is-today {
  background: var(--accent-soft);
}

.day-head.is-today .day-display {
  color: var(--accent-ink);
  font-weight: 700;
}

.time-column {
  position: sticky;
  left: 0;
  z-index: 30;
  background: var(--surface);
  border-right: 1px solid var(--line);
}

.time-slot-label {
  height: var(--slot-height);
  border-bottom: 1px solid transparent;
  display: flex;
  align-items: flex-start;
  justify-content: flex-end;
  padding: var(--sp-1) var(--sp-2) 0 0;
  font-size: var(--fs-xs);
  color: var(--text-3);
  line-height: 1;
}

.time-slot-label.is-boundary {
  border-bottom-color: var(--line);
}

.time-slot-label.final {
  height: 24px;
  border-bottom: 0;
}

.day-column {
  position: relative;
  height: calc(var(--slot-height) * var(--slot-count));
  border-right: 1px solid var(--line);
  background: var(--surface);
  transition: opacity var(--dur-fast) var(--ease);
}

.day-column.is-past {
  background: var(--bg);
}

/* 새 기간을 불러오는 동안: 이전 데이터를 흐리게 두고 조작만 막는다 */
.week-grid.is-refreshing .day-column,
.week-grid.is-refreshing .day-display {
  opacity: 0.55;
  transition-delay: 120ms;
}

.week-grid.is-busy .day-column {
  pointer-events: none;
}

.slot-grid {
  display: grid;
  grid-template-rows: repeat(var(--slot-count), var(--slot-height));
}

.slot-cell {
  width: 100%;
  border: 0;
  border-bottom: 1px dashed var(--line);
  background: transparent;
  cursor: crosshair;
  padding: 0;
  transition: background-color var(--dur-fast) var(--ease);
}

.slot-cell.is-boundary {
  border-bottom-style: solid;
}

.slot-cell:focus-visible,
.event-block:focus-visible {
  outline-offset: -2px;
}

.slot-cell:hover:not(:disabled) {
  background: var(--accent-soft);
}

.slot-cell.is-selected {
  background: var(--accent-soft);
}

.slot-cell.is-blocked {
  background: var(--bg);
}

.slot-cell:disabled {
  cursor: not-allowed;
}

.overlay-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.skeleton-block {
  position: absolute;
  left: var(--sp-2);
  right: var(--sp-2);
  border-radius: 8px;
}

/* 다른 사람 예약은 중립, 내 예약은 액센트 */
.event-block {
  position: absolute;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: flex-start;
  gap: 2px;
  padding: 2px var(--sp-2);
  overflow: hidden;
  border: 1px solid var(--line-strong);
  border-radius: 8px;
  background: var(--raised);
  color: var(--text);
  text-align: left;
  pointer-events: auto;
  cursor: pointer;
  transition: border-color var(--dur-fast) var(--ease);
}

.event-block:hover {
  border-color: var(--text-3);
}

.event-block.is-own {
  border-color: color-mix(in srgb, var(--accent) 32%, transparent);
  background: var(--accent-soft);
  color: var(--accent-ink);
}

.event-block.is-own:hover {
  border-color: var(--accent);
}

.event-name {
  max-width: 100%;
  font-size: var(--fs-xs);
  font-weight: 700;
  line-height: 16px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex-shrink: 0;
}

.event-time {
  font-size: var(--fs-xs);
  font-weight: 400;
  color: var(--text-2);
  line-height: 16px;
  white-space: nowrap;
  flex-shrink: 0;
}

.open-slot-chip {
  height: 20px;
  padding: 0 var(--sp-1);
  flex-shrink: 0;
}

.selection-block {
  position: absolute;
  left: var(--sp-1);
  right: var(--sp-1);
  border-radius: 8px;
  z-index: 3;
  background: color-mix(in srgb, var(--accent) 12%, transparent);
  border: 2px solid var(--accent);
}

.selection-block.preview {
  border-style: dashed;
  z-index: 4;
}

@media (max-width: 1024px) {
  .week-scroller {
    min-height: 340px;
    height: clamp(340px, 60vh, 760px);
  }
}

@media (max-width: 768px) {
  .week-scroller {
    min-height: 300px;
    height: 56vh;
    cursor: auto;
  }

  .week-grid {
    --time-col-width: 56px;
  }

  .corner-head,
  .day-head {
    height: 44px;
  }

  .event-block {
    padding: var(--sp-1) var(--sp-2);
  }
}
</style>
