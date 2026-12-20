<script setup lang="ts">
import type { DebateSide } from '@/lib/debates'
import { DEBATE_SIDES, type DebateFormState, type FormParticipant } from '@/lib/useDebateForm'
import ParticipantSidePicker from './ParticipantSidePicker.vue'

/**
 * 토론 생성·수정 폼.
 * form은 useDebateForm()이 가진 반응형 객체를 그대로 받아 입력값을 직접 써넣는다.
 * 참가자 추가·삭제와 저장은 검증이 필요해서 이벤트로 올린다.
 */
defineProps<{
  form: DebateFormState
  editing: boolean
  submitting: boolean
  resetKey: number
}>()

const emit = defineEmits<{
  submit: []
  reset: []
  addParticipant: [side: DebateSide, participant: FormParticipant]
  removeParticipant: [side: DebateSide, index: number]
}>()

const winnerOptions: Array<{ value: '' | DebateSide; label: string }> = [
  { value: '', label: '미기록' },
  { value: 'pro', label: '찬성 승' },
  { value: 'con', label: '반대 승' },
]
</script>

<template>
  <form class="debate-form" @submit.prevent="emit('submit')">
    <label class="field">
      <span class="field-label">논제</span>
      <input v-model="form.topic" class="input" type="text" placeholder="토론 논제" required />
    </label>

    <div class="form-row">
      <label class="field">
        <span class="field-label">토론 날짜</span>
        <input v-model="form.date" class="input num" type="date" required />
      </label>
      <label class="field">
        <span class="field-label">토론 유형</span>
        <select v-model="form.debateType" class="select">
          <option value="자유토론">자유토론</option>
          <option value="SSU토론">SSU토론</option>
        </select>
      </label>
    </div>

    <div class="field">
      <span id="winner-label" class="field-label">승리 진영</span>
      <div class="segment winner-segment" role="group" aria-labelledby="winner-label">
        <button
          v-for="option in winnerOptions"
          :key="option.value || 'none'"
          type="button"
          class="segment-item"
          :class="option.value ? `winner-${option.value}` : null"
          :aria-pressed="form.winnerSide === option.value"
          @click="form.winnerSide = option.value"
        >
          {{ option.label }}
        </button>
      </div>
      <span class="field-hint">토론이 끝난 뒤 기록합니다.</span>
    </div>

    <label class="field">
      <span class="field-label">영상 URL (선택)</span>
      <input
        v-model="form.videoUrl"
        class="input"
        type="text"
        placeholder="https://www.youtube.com/watch?v=..."
        autocomplete="off"
      />
    </label>

    <div class="field">
      <span class="field-label">토론 참가자</span>
      <span class="field-hint">
        찬성과 반대를 나눠 등록합니다. 회원을 검색해 선택하거나, 없으면 직접 추가하세요.
      </span>
      <div class="side-panels">
        <ParticipantSidePicker
          v-for="side in DEBATE_SIDES"
          :key="`${side}-${resetKey}`"
          :side="side"
          :participants="form.participantsBySide[side]"
          @add="(participant) => emit('addParticipant', side, participant)"
          @remove="(index) => emit('removeParticipant', side, index)"
        />
      </div>
    </div>

    <label class="field">
      <span class="field-label">메모 (선택)</span>
      <textarea v-model="form.notes" class="textarea" rows="3" placeholder="준비사항이나 비고" />
    </label>

    <div class="form-actions">
      <button type="button" class="btn" :disabled="submitting" @click="emit('reset')">
        초기화
      </button>
      <button type="submit" class="btn btn-primary" :disabled="submitting">
        {{ submitting ? '저장 중' : editing ? '수정 저장' : '토론 생성' }}
      </button>
    </div>
  </form>
</template>

<style scoped>
.debate-form {
  display: grid;
  gap: var(--sp-5);
}

.form-row,
.side-panels {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--sp-4);
}

.winner-segment {
  align-self: flex-start;
}

.winner-pro[aria-pressed='true'] {
  color: var(--pro);
}

.winner-con[aria-pressed='true'] {
  color: var(--con);
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--sp-2);
}

@media (max-width: 768px) {
  .form-row,
  .side-panels {
    grid-template-columns: 1fr;
  }
}
</style>
