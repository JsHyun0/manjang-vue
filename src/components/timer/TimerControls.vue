<script setup lang="ts">
import { ChevronLeft, ChevronRight, Pause, Play, Undo2, X } from 'lucide-vue-next'

defineProps<{
  running: boolean
  playDisabled?: boolean
  showStepButtons: boolean
  prevDisabled?: boolean
  nextDisabled?: boolean
  /** 아래 줄에 보여 줄 보조 동작 */
  secondary: 'supplement' | 'cancel-strategy' | 'cancel-supplement' | null
  supplementDisabled?: boolean
}>()

defineEmits<{
  toggle: []
  prev: []
  next: []
  supplement: []
  'cancel-strategy': []
  'cancel-supplement': []
}>()
</script>

<template>
  <div class="controls">
    <div class="controls-main">
      <button
        v-if="showStepButtons"
        type="button"
        class="btn btn-lg controls-step"
        :disabled="prevDisabled"
        @click="$emit('prev')"
      >
        <ChevronLeft :size="18" :stroke-width="1.5" aria-hidden="true" />
        이전
      </button>
      <button
        type="button"
        class="btn btn-lg btn-primary controls-play"
        :disabled="playDisabled"
        @click="$emit('toggle')"
      >
        <component :is="running ? Pause : Play" :size="18" :stroke-width="1.5" aria-hidden="true" />
        {{ running ? '일시정지' : '시작' }}
      </button>
      <button
        v-if="showStepButtons"
        type="button"
        class="btn btn-lg controls-step"
        :disabled="nextDisabled"
        @click="$emit('next')"
      >
        다음
        <ChevronRight :size="18" :stroke-width="1.5" aria-hidden="true" />
      </button>
    </div>

    <button
      v-if="secondary === 'supplement'"
      type="button"
      class="btn btn-lg controls-secondary"
      :disabled="supplementDisabled"
      @click="$emit('supplement')"
    >
      보충질의
    </button>
    <button
      v-else-if="secondary === 'cancel-strategy'"
      type="button"
      class="btn btn-lg controls-secondary"
      @click="$emit('cancel-strategy')"
    >
      <Undo2 :size="18" :stroke-width="1.5" aria-hidden="true" />
      돌아가기
    </button>
    <button
      v-else-if="secondary === 'cancel-supplement'"
      type="button"
      class="btn btn-lg controls-secondary"
      @click="$emit('cancel-supplement')"
    >
      <X :size="18" :stroke-width="1.5" aria-hidden="true" />
      사용취소
    </button>
  </div>
</template>

<style scoped>
.controls {
  width: min(480px, 100%);
  display: grid;
  justify-items: center;
  gap: var(--sp-3);
}

.controls-main {
  width: 100%;
  display: flex;
  justify-content: center;
  gap: var(--sp-2);
}

.controls-step {
  flex: 1 1 0;
  min-width: 0;
  padding: 0 var(--sp-2);
}

.controls-play {
  flex: 1.4 1 0;
  min-width: 0;
  max-width: 240px;
  padding: 0 var(--sp-2);
}

.controls-secondary {
  min-width: 160px;
}
</style>
