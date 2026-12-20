<template>
  <section class="card booking-form">
    <h2 class="section-title">예약 정보</h2>

    <div class="booking-fields">
      <div class="field">
        <label class="field-label" for="reserver-name">예약자 이름</label>
        <input
          id="reserver-name"
          v-model="form.name"
          class="input"
          placeholder="이름"
          autocomplete="name"
        />
      </div>

      <div class="field">
        <label class="field-label" for="schedule-mode">토론 일정 연동</label>
        <select id="schedule-mode" v-model="form.scheduleMode" class="select">
          <option value="none">선택 안 함</option>
          <option value="debate">등록된 토론에서 선택</option>
          <option value="custom">직접 용도 입력</option>
        </select>

        <template v-if="form.scheduleMode === 'debate'">
          <select
            id="debate-schedule"
            v-model="form.debateId"
            class="select"
            aria-label="토론 일정"
          >
            <option value="">{{ debatePlaceholder }}</option>
            <option v-for="debate in filteredDebateSchedules" :key="debate.id" :value="debate.id">
              {{ formatKoreanDate(debate.date) }} · {{ debate.topic }}
            </option>
          </select>
          <p class="field-hint">{{ debateFilterLabel }} 이후 일정만 표시됩니다.</p>
          <p v-if="debateScheduleLoadError" class="field-hint is-error">
            {{ debateScheduleLoadError }}
          </p>
        </template>

        <template v-else-if="form.scheduleMode === 'custom'">
          <input
            id="custom-purpose"
            v-model="form.customPurpose"
            class="input"
            placeholder="예: 스터디 모임"
            maxlength="80"
            aria-label="예약 용도"
          />
          <p class="field-hint">등록되지 않은 일정은 용도를 직접 입력해 예약할 수 있습니다.</p>
        </template>
      </div>

      <div class="field">
        <span class="field-label">동시 예약</span>
        <label class="simultaneous-toggle">
          <input v-model="form.allowSimultaneous" type="checkbox" class="simultaneous-checkbox" />
          <span>다른 팀의 동시 예약 허용</span>
        </label>
        <p class="field-hint">허용 시 같은 시간대에 최대 2팀까지 예약할 수 있습니다.</p>
        <p v-if="needsSimultaneous && !form.allowSimultaneous" class="field-hint is-warning">
          선택한 시간대에 이미 예약이 있습니다. 동시 예약을 허용해야 예약할 수 있습니다.
        </p>
      </div>
    </div>

    <div
      v-if="feedback"
      class="notice"
      :class="feedback.type === 'error' ? 'notice-error' : 'notice-success'"
      role="status"
    >
      {{ feedback.message }}
    </div>

    <button
      class="btn btn-primary btn-lg btn-block"
      type="button"
      :disabled="isSubmitDisabled"
      @click="emit('submit')"
    >
      {{ submitting ? '예약 처리 중' : actionLabel }}
    </button>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { listDebateItems, type DebateListItem } from '@/lib/debates'
import type { ReservationFeedback, ReservationFormState } from '@/lib/reservationForm'
import { currentDateKey, formatDuration, formatKoreanDate } from '@/lib/reservationGrid'

const props = defineProps<{
  selectedCount: number
  /** 선택한 시간 중 가장 이른 날짜. 토론 일정 목록을 이 날짜 이후로 거른다 */
  selectedStartDateKey: string | null
  /** 선택한 시간대에 동시 예약을 허용한 기존 예약이 있음 */
  needsSimultaneous: boolean
  submitting: boolean
  feedback: ReservationFeedback
}>()

const emit = defineEmits<{ submit: [] }>()

// 부모가 가진 폼 객체를 그대로 받아 필드를 직접 고친다
const form = defineModel<ReservationFormState>('form', { required: true })

const debateSchedules = ref<DebateListItem[]>([])
const isLoadingDebateSchedules = ref(false)
const debateScheduleLoadError = ref('')
const hasLoadedDebateSchedules = ref(false)

const refreshDebateSchedules = async () => {
  isLoadingDebateSchedules.value = true
  debateScheduleLoadError.value = ''
  try {
    debateSchedules.value = await listDebateItems()
    hasLoadedDebateSchedules.value = true
  } catch (e: any) {
    debateScheduleLoadError.value = e?.message || '토론 일정 목록을 불러오지 못했습니다.'
    debateSchedules.value = []
  } finally {
    isLoadingDebateSchedules.value = false
  }
}

const debateFilterDateKey = computed(() => props.selectedStartDateKey ?? currentDateKey())
const debateFilterLabel = computed(() => formatKoreanDate(debateFilterDateKey.value))
const filteredDebateSchedules = computed(() =>
  debateSchedules.value.filter((debate) => debate.date >= debateFilterDateKey.value),
)
const debatePlaceholder = computed(() => {
  if (isLoadingDebateSchedules.value) return '토론 일정 불러오는 중'
  return filteredDebateSchedules.value.length > 0
    ? '토론 일정을 선택하세요'
    : '선택 가능한 토론 일정이 없습니다'
})

const actionLabel = computed(() =>
  props.selectedCount ? `${formatDuration(props.selectedCount)} 예약 확정` : '예약 확정',
)

const isSubmitDisabled = computed(() => {
  const value = form.value
  if (!value.name || props.selectedCount === 0 || props.submitting) return true
  if (value.scheduleMode === 'debate' && !value.debateId) return true
  if (value.scheduleMode === 'custom' && !value.customPurpose.trim()) return true
  if (props.needsSimultaneous && !value.allowSimultaneous) return true
  return false
})

watch(
  () => form.value.scheduleMode,
  (mode) => {
    if (mode === 'debate' && !hasLoadedDebateSchedules.value && !isLoadingDebateSchedules.value) {
      void refreshDebateSchedules()
    }
    if (mode !== 'debate') form.value.debateId = ''
    if (mode !== 'custom') form.value.customPurpose = ''
  },
)

watch(filteredDebateSchedules, (nextOptions) => {
  if (form.value.scheduleMode !== 'debate' || !form.value.debateId) return
  const exists = nextOptions.some((debate) => debate.id === form.value.debateId)
  if (!exists) form.value.debateId = ''
})
</script>

<style scoped>
.booking-form {
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
}

.booking-fields {
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
}

.field-hint.is-error {
  color: var(--negative);
}

.field-hint.is-warning {
  color: var(--warning);
  font-weight: 500;
}

.simultaneous-toggle {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
  min-height: 40px;
  font-size: 14px;
  color: var(--text);
  cursor: pointer;
  user-select: none;
}

.simultaneous-checkbox {
  width: 16px;
  height: 16px;
  accent-color: var(--accent);
  cursor: pointer;
  flex-shrink: 0;
}
</style>
