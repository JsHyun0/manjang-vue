<script setup lang="ts">
import { computed } from 'vue'
import { formatTime } from '@/lib/timer'

const props = defineProps<{
  seconds: number
  label: string
  /** 남은 비율 0~1 */
  progress: number
  tone: 'pro' | 'con' | 'neutral' | 'warning'
  /** 30초 전 알림이 울리는 동안 true */
  cue?: boolean
  /** 본 타이머가 멈춰 있을 때 보여 줄 보조 문구 */
  note?: string
}>()

const RADIUS = 146
const circumference = 2 * Math.PI * RADIUS
const dashOffset = computed(() => circumference * (1 - Math.max(0, Math.min(1, props.progress))))
</script>

<template>
  <div class="display" :class="[`tone-${tone}`, { cue }]">
    <svg class="ring" viewBox="0 0 300 300" aria-hidden="true" focusable="false">
      <circle class="ring-track" cx="150" cy="150" :r="RADIUS" />
      <circle
        class="ring-value"
        cx="150"
        cy="150"
        :r="RADIUS"
        :stroke-dasharray="circumference"
        :stroke-dashoffset="dashOffset"
      />
    </svg>
    <div class="readout">
      <div class="digits" role="timer" :aria-label="`${label} 남은 시간`">
        {{ formatTime(seconds) }}
      </div>
      <div class="label">{{ label }}</div>
      <div v-if="note" class="note">{{ note }}</div>
    </div>
  </div>
</template>

<style scoped>
.display {
  --tone: var(--accent);
  --tone-ink: var(--text-2);
  position: relative;
  /* 화면 높이가 낮아도 숫자와 조작 버튼이 한 화면에 들어오도록 높이 기준으로도 줄인다 */
  width: clamp(200px, min(36vw, 100vh - 400px), 560px);
  max-width: 100%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: var(--surface);
  display: grid;
  place-items: center;
  container-type: inline-size;
}

.display.tone-pro {
  --tone: var(--pro);
  --tone-ink: var(--pro);
}

.display.tone-con {
  --tone: var(--con);
  --tone-ink: var(--con);
}

.display.tone-warning {
  --tone: var(--warning);
  --tone-ink: var(--warning);
}

.ring {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  transform: rotate(-90deg) scaleY(-1);
}

.ring-track,
.ring-value {
  fill: none;
  stroke-width: 8;
}

.ring-track {
  stroke: var(--raised);
}

.ring-value {
  stroke: var(--tone);
  stroke-linecap: round;
  transition:
    stroke-dashoffset 1s linear,
    stroke var(--dur-fast) var(--ease);
}

.readout {
  position: relative;
  display: grid;
  justify-items: center;
  gap: var(--sp-1);
  padding: 0 var(--sp-6);
  text-align: center;
}

.digits {
  color: var(--text);
  font-size: 56px;
  font-size: 25cqw;
  font-weight: 700;
  line-height: 1;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
}

.label {
  color: var(--tone-ink);
  font-size: 16px;
  font-size: clamp(14px, 6cqw, 28px);
  font-weight: 700;
  line-height: 1.3;
}

.note {
  color: var(--text-3);
  font-size: var(--fs-xs);
  font-size: clamp(12px, 4cqw, 16px);
  font-variant-numeric: tabular-nums;
}

/* 30초 전 알림: 종소리와 함께 세 번 깜빡여 남은 시간이 얼마 없음을 알린다 */
.display.cue {
  animation: cue-flash 0.5s var(--ease) 3;
}

.display.cue .ring-value {
  stroke: var(--warning);
}

.display.cue .digits {
  color: var(--warning);
}

@keyframes cue-flash {
  50% {
    background-color: var(--warning-soft);
  }
}

@media (max-width: 768px) {
  .display {
    width: clamp(160px, min(60vw, 100dvh - 340px), 260px);
  }
}
</style>
