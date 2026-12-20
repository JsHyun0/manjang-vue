<template>
  <header class="week-nav">
    <h2 class="week-nav-label num">{{ label }}</h2>

    <div class="week-nav-controls">
      <button
        class="btn btn-icon"
        type="button"
        :aria-label="isMobile ? '이전 2일' : '이전 주'"
        @click="emit('move', -1)"
      >
        <ChevronLeft :size="18" :stroke-width="1.5" aria-hidden="true" />
      </button>
      <button class="btn" type="button" @click="emit('today')">오늘</button>
      <button
        class="btn btn-icon"
        type="button"
        :aria-label="isMobile ? '다음 2일' : '다음 주'"
        @click="emit('move', 1)"
      >
        <ChevronRight :size="18" :stroke-width="1.5" aria-hidden="true" />
      </button>
    </div>
  </header>
</template>

<script setup lang="ts">
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'

defineProps<{
  label: string
  isMobile: boolean
}>()

const emit = defineEmits<{
  move: [delta: number]
  today: []
}>()
</script>

<style scoped>
.week-nav {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--sp-3);
  padding: var(--sp-4) var(--sp-6);
  border-bottom: 1px solid var(--line);
}

.week-nav-label {
  font-size: var(--fs-lg);
  white-space: nowrap;
}

.week-nav-controls {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
  flex-shrink: 0;
}

@media (max-width: 768px) {
  .week-nav {
    padding: var(--sp-3) var(--sp-4);
  }

  .week-nav-label {
    font-size: 16px;
  }
}
</style>
