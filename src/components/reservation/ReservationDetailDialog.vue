<template>
  <div class="detail-backdrop" @click="emit('close')">
    <section
      class="card detail-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reservation-detail-title"
      @click.stop
    >
      <div class="detail-head">
        <h2 id="reservation-detail-title" class="section-title">예약 상세</h2>
        <button
          type="button"
          class="btn btn-ghost btn-icon"
          aria-label="닫기"
          :disabled="busy"
          @click="emit('close')"
        >
          <X :size="18" :stroke-width="1.5" aria-hidden="true" />
        </button>
      </div>

      <dl class="detail-list">
        <div class="detail-row">
          <dt>날짜</dt>
          <dd class="num">{{ formatKoreanDate(detail.dateKey) }}</dd>
        </div>
        <div class="detail-row">
          <dt>시간</dt>
          <dd class="num">{{ detail.startLabel }} ~ {{ detail.endLabel }}</dd>
        </div>
        <div class="detail-row">
          <dt>예약자</dt>
          <dd>{{ detail.name }}</dd>
        </div>
        <div class="detail-row">
          <dt>용도</dt>
          <dd>{{ detail.title || '미입력' }}</dd>
        </div>
      </dl>

      <template v-if="canEdit">
        <div class="detail-fields">
          <div class="field">
            <label class="field-label" for="detail-reserver-name">예약자 이름</label>
            <input
              id="detail-reserver-name"
              v-model="editForm.name"
              class="input"
              :disabled="busy"
            />
          </div>

          <div class="field">
            <label class="field-label" for="detail-purpose">예약 용도</label>
            <input
              id="detail-purpose"
              v-model="editForm.title"
              class="input"
              placeholder="예: 스터디 모임"
              maxlength="80"
              :disabled="busy"
            />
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

        <div class="detail-actions">
          <button type="button" class="btn btn-danger" :disabled="busy" @click="emit('delete')">
            {{ deleting ? '삭제 중' : '예약 삭제' }}
          </button>
          <button
            type="button"
            class="btn btn-primary"
            :disabled="busy"
            @click="emit('update', { ...editForm })"
          >
            {{ updating ? '저장 중' : '수정 저장' }}
          </button>
        </div>
      </template>

      <p v-else class="field-hint">본인이 예약한 항목만 수정하거나 삭제할 수 있습니다.</p>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { X } from 'lucide-vue-next'
import { confirmState } from '@/lib/feedback'
import type { ReservationDetailState, ReservationFeedback } from '@/lib/reservationForm'
import { formatKoreanDate } from '@/lib/reservationGrid'

const props = defineProps<{
  detail: ReservationDetailState
  canEdit: boolean
  updating: boolean
  deleting: boolean
  feedback: ReservationFeedback
}>()

const emit = defineEmits<{
  close: []
  update: [form: { name: string; title: string }]
  delete: []
}>()

const busy = computed(() => props.updating || props.deleting)

// 수정 입력값은 열려 있는 예약(또는 저장 후 갱신된 값)에 맞춰 다시 채운다
const editForm = ref({ name: props.detail.name, title: props.detail.title })
watch(
  () => props.detail,
  (detail) => {
    editForm.value = { name: detail.name, title: detail.title }
  },
)

const onKeydown = (e: KeyboardEvent) => {
  // 삭제 확인창이 떠 있을 때의 Esc는 확인창 몫이다
  if (e.key === 'Escape' && !confirmState.value) emit('close')
}

// 캡처 단계에서 먼저 받아, 확인창이 닫히기 전의 상태를 본다
onMounted(() => document.addEventListener('keydown', onKeydown, true))
onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown, true))
</script>

<style scoped>
.detail-backdrop {
  position: fixed;
  inset: 0;
  z-index: 70;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--sp-4);
  background: color-mix(in srgb, var(--text) 45%, transparent);
}

.detail-dialog {
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
  width: min(460px, 100%);
  max-height: calc(100vh - 64px);
  overflow-y: auto;
  box-shadow: var(--shadow-float);
}

.detail-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-3);
}

.detail-list {
  display: grid;
  gap: var(--sp-2);
}

.detail-row {
  display: grid;
  grid-template-columns: 56px minmax(0, 1fr);
  gap: var(--sp-3);
  font-size: 14px;
}

.detail-row dt {
  color: var(--text-3);
}

.detail-row dd {
  color: var(--text);
}

.detail-fields {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
}

.detail-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--sp-2);
}

@media (max-width: 768px) {
  .detail-actions {
    grid-template-columns: 1fr;
  }
}
</style>
