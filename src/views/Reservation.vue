<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h1 class="page-title">회의실 예약</h1>
        <p class="page-desc">원하는 시간대를 드래그하거나 클릭해 선택하세요.</p>
      </div>
    </header>

    <div class="workspace">
      <section class="card schedule-panel">
        <ReservationWeekNav
          :label="currentMonthLabel"
          :is-mobile="isMobile"
          @move="movePeriod"
          @today="goToToday"
        />
        <ReservationWeekGrid
          ref="gridRef"
          v-model:selected="selectedSet"
          :days="displayDays"
          :reservations-by-date="reservationsByDate"
          :slot-info-by-date="slotInfoByDate"
          :is-mobile="isMobile"
          :initial-loading="!hasLoaded"
          :refreshing="hasLoaded && isLoadingWeek"
          :disabled="isSubmitting"
          :is-own="isOwnReservation"
          @open="openReservationDetail"
        />
      </section>

      <aside class="booking-panel">
        <ReservationForm
          v-model:form="reservationForm"
          :selected-count="selectedCount"
          :selected-start-date-key="selectedStartDateKey"
          :needs-simultaneous="hasPartiallyReservedSelected"
          :submitting="isSubmitting"
          :feedback="submitFeedback"
          @submit="handleReservation"
        />
      </aside>
    </div>

    <ReservationDetailDialog
      v-if="activeReservationDetail"
      :detail="activeReservationDetail"
      :can-edit="canEditActiveReservation"
      :updating="isUpdatingReservation"
      :deleting="isDeletingReservation"
      :feedback="detailFeedback"
      @close="closeReservationDetail"
      @update="handleUpdateReservation"
      @delete="handleDeleteReservation"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import ReservationDetailDialog from '@/components/reservation/ReservationDetailDialog.vue'
import ReservationForm from '@/components/reservation/ReservationForm.vue'
import ReservationWeekGrid from '@/components/reservation/ReservationWeekGrid.vue'
import ReservationWeekNav from '@/components/reservation/ReservationWeekNav.vue'
import { useAuth } from '@/lib/auth'
import { confirmDialog } from '@/lib/feedback'
import { createReservations, deleteReservation, updateReservation } from '@/lib/reservation'
import {
  buildInitialReservationForm,
  type ReservationDetailState,
  type ReservationFeedback,
  type ReservationFormState,
} from '@/lib/reservationForm'
import {
  addDays,
  buildSlotInfo,
  buildWeekDays,
  isPartiallyReserved,
  parseSlotKey,
  startOfDay,
  startOfWeekSunday,
  toSlotIndex,
  type EventRect,
  type SlotInfoByDate,
} from '@/lib/reservationGrid'
import { useWeekReservations } from '@/lib/useWeekReservations'

const MOBILE_MAX_WIDTH = 768

const { user, isLoggedIn, userName } = useAuth()
const currentUserId = computed(() => user.value?.id ?? null)

// ── 보이는 기간: 데스크톱은 일~토 한 주, 모바일은 기준일부터 2일 ──
const isMobile = ref(typeof window !== 'undefined' ? window.innerWidth <= MOBILE_MAX_WIDTH : false)
const updateViewportMode = () => {
  isMobile.value = window.innerWidth <= MOBILE_MAX_WIDTH
}

const weekAnchor = ref<Date>(startOfDay(new Date()))
const periodDays = computed(() => (isMobile.value ? 2 : 7))
const requestedDays = computed(() =>
  buildWeekDays(
    isMobile.value ? startOfDay(weekAnchor.value) : startOfWeekSunday(weekAnchor.value),
    periodDays.value,
  ),
)
const currentMonthLabel = computed(() => {
  const anchor = weekAnchor.value
  return `${anchor.getFullYear()}년 ${anchor.getMonth() + 1}월`
})

const movePeriod = (delta: number) => {
  weekAnchor.value = addDays(weekAnchor.value, delta * periodDays.value)
}
const goToToday = () => {
  weekAnchor.value = startOfDay(new Date())
}

// ── 예약 데이터와 선택 ──
const gridRef = ref<InstanceType<typeof ReservationWeekGrid> | null>(null)
const selectedSet = ref<Set<string>>(new Set())

const {
  displayDays,
  reservationsByDate,
  isLoading: isLoadingWeek,
  hasLoaded,
  refresh: refreshWeekReservations,
} = useWeekReservations(requestedDays, async () => {
  selectedSet.value = new Set()
  await gridRef.value?.scrollToDefaultTime()
})

const slotInfoByDate = computed<SlotInfoByDate>(() => {
  const result: SlotInfoByDate = {}
  for (const day of displayDays.value) {
    result[day.key] = buildSlotInfo(reservationsByDate.value[day.key] ?? [])
  }
  return result
})

const selectedCount = computed(() => selectedSet.value.size)
const selectedStartDateKey = computed<string | null>(() => {
  let earliest: string | null = null
  selectedSet.value.forEach((key) => {
    const { dateKey } = parseSlotKey(key)
    if (!earliest || dateKey < earliest) earliest = dateKey
  })
  return earliest
})

// 선택된 슬롯 중 동시예약 허용 중인 슬롯(1팀 예약 + 전원 허용)이 있는지
const hasPartiallyReservedSelected = computed(() => {
  for (const key of selectedSet.value) {
    const { dateKey, time } = parseSlotKey(key)
    if (isPartiallyReserved(slotInfoByDate.value[dateKey]?.get(time))) return true
  }
  return false
})

// ── 예약 만들기 ──
const reservationForm = ref<ReservationFormState>(buildInitialReservationForm())
const isSubmitting = ref(false)
const submitFeedback = ref<ReservationFeedback>(null)

const fillNameFromAuth = () => {
  if (isLoggedIn.value && !reservationForm.value.name) {
    reservationForm.value.name = userName.value
  }
}
fillNameFromAuth()
watch([isLoggedIn, userName], fillNameFromAuth)

const handleReservation = async () => {
  const form = reservationForm.value
  const customPurposeTitle = form.scheduleMode === 'custom' ? form.customPurpose.trim() : ''
  const debateId = form.scheduleMode === 'debate' ? form.debateId || null : null

  if (!form.name || selectedSet.value.size === 0) {
    submitFeedback.value = { type: 'error', message: '예약자 이름과 시간을 모두 선택해주세요.' }
    return
  }
  if (form.scheduleMode === 'debate' && !form.debateId) {
    submitFeedback.value = { type: 'error', message: '연결할 토론 일정을 선택해주세요.' }
    return
  }
  if (form.scheduleMode === 'custom' && !customPurposeTitle) {
    submitFeedback.value = { type: 'error', message: '예약 용도를 입력해주세요.' }
    return
  }

  const grouped = new Map<string, string[]>()
  selectedSet.value.forEach((key) => {
    const { dateKey, time } = parseSlotKey(key)
    const list = grouped.get(dateKey) ?? []
    list.push(time)
    grouped.set(dateKey, list)
  })

  isSubmitting.value = true
  submitFeedback.value = null

  try {
    await Promise.all(
      Array.from(grouped.entries()).map(([dateKey, times]) =>
        createReservations(
          dateKey,
          form.name,
          times.sort((a, b) => toSlotIndex(a) - toSlotIndex(b)),
          debateId,
          customPurposeTitle || null,
          currentUserId.value,
          form.allowSimultaneous,
        ),
      ),
    )

    await refreshWeekReservations()
    reservationForm.value = {
      ...buildInitialReservationForm(),
      name: isLoggedIn.value ? userName.value : '',
    }
    selectedSet.value = new Set()
    submitFeedback.value = {
      type: 'success',
      message: '예약이 완료되었습니다. 캘린더에서 최신 예약 현황을 확인할 수 있습니다.',
    }
  } catch (e: any) {
    submitFeedback.value = {
      type: 'error',
      message: e?.message || '예약 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요.',
    }
  } finally {
    isSubmitting.value = false
  }
}

// 입력을 고치면 직전 오류 문구는 지운다
watch(
  [
    selectedCount,
    () => reservationForm.value.name,
    () => reservationForm.value.scheduleMode,
    () => reservationForm.value.debateId,
    () => reservationForm.value.customPurpose,
    () => reservationForm.value.allowSimultaneous,
  ],
  () => {
    if (submitFeedback.value?.type === 'error') submitFeedback.value = null
  },
)

// ── 예약 상세: 본인 예약만 수정·삭제 ──
const activeReservationDetail = ref<ReservationDetailState | null>(null)
const detailFeedback = ref<ReservationFeedback>(null)
const isUpdatingReservation = ref(false)
const isDeletingReservation = ref(false)

const isOwnReservation = (reservedBy: string | null, reservationName: string): boolean => {
  if (!isLoggedIn.value) return false
  if (reservedBy && currentUserId.value) {
    return reservedBy === currentUserId.value
  }
  return !!userName.value && reservationName === userName.value
}

const canEditActiveReservation = computed(() => {
  const detail = activeReservationDetail.value
  if (!detail) return false
  return isOwnReservation(detail.reservedBy, detail.name)
})

const openReservationDetail = (dateKey: string, event: EventRect) => {
  activeReservationDetail.value = {
    reservationId: event.reservationId,
    dateKey,
    startLabel: event.startLabel,
    endLabel: event.endLabel,
    name: event.name,
    title: event.title ?? '',
    reservedBy: event.reservedBy ?? null,
  }
  detailFeedback.value = null
}

const resetReservationDetailState = () => {
  activeReservationDetail.value = null
  detailFeedback.value = null
}

const closeReservationDetail = () => {
  if (isUpdatingReservation.value || isDeletingReservation.value) return
  resetReservationDetailState()
}

const handleUpdateReservation = async (edit: { name: string; title: string }) => {
  const detail = activeReservationDetail.value
  if (!detail || !canEditActiveReservation.value) return

  const nextName = edit.name.trim()
  const nextTitle = edit.title.trim()
  if (!nextName) {
    detailFeedback.value = { type: 'error', message: '예약자 이름을 입력해주세요.' }
    return
  }

  isUpdatingReservation.value = true
  detailFeedback.value = null
  try {
    await updateReservation(detail.reservationId, {
      reservedByName: nextName,
      title: nextTitle || null,
    })
    await refreshWeekReservations()
    activeReservationDetail.value = { ...detail, name: nextName, title: nextTitle }
    detailFeedback.value = { type: 'success', message: '예약 정보를 수정했습니다.' }
  } catch (e: any) {
    detailFeedback.value = {
      type: 'error',
      message: e?.message || '예약 수정 중 오류가 발생했습니다.',
    }
  } finally {
    isUpdatingReservation.value = false
  }
}

const handleDeleteReservation = async () => {
  const detail = activeReservationDetail.value
  if (!detail || !canEditActiveReservation.value) return

  const ok = await confirmDialog({
    title: '이 예약을 삭제할까요?',
    confirmLabel: '삭제',
    danger: true,
  })
  if (!ok) return

  isDeletingReservation.value = true
  detailFeedback.value = null
  try {
    await deleteReservation(detail.reservationId)
    await refreshWeekReservations()
    resetReservationDetailState()
    submitFeedback.value = { type: 'success', message: '예약을 삭제했습니다.' }
  } catch (e: any) {
    detailFeedback.value = {
      type: 'error',
      message: e?.message || '예약 삭제 중 오류가 발생했습니다.',
    }
  } finally {
    isDeletingReservation.value = false
  }
}

onMounted(() => {
  updateViewportMode()
  window.addEventListener('resize', updateViewportMode)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', updateViewportMode)
})
</script>

<style scoped>
.workspace {
  display: flex;
  align-items: flex-start;
  gap: var(--sp-5);
}

.schedule-panel {
  flex: 1 1 auto;
  min-width: 0;
  padding: 0;
  overflow: hidden;
}

.booking-panel {
  flex: 0 0 300px;
  position: sticky;
  top: var(--sp-4);
}

@media (max-width: 1024px) {
  .workspace {
    flex-direction: column;
    align-items: stretch;
    gap: var(--sp-4);
  }

  .booking-panel {
    flex-basis: auto;
    position: static;
  }
}
</style>
