<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronRight, Pause, Play } from 'lucide-vue-next'
import { formatTime, type DebateSide } from '@/lib/timer'

const props = defineProps<{
  positiveTime: number
  negativeTime: number
  positiveRunning: boolean
  negativeRunning: boolean
  /** 연속 발언 제한까지 남은 시간 */
  positiveSubRemaining: number
  negativeSubRemaining: number
  nextDisabled?: boolean
}>()

const emit = defineEmits<{
  toggle: [side: DebateSide]
  adjust: [side: DebateSide, deltaSeconds: number]
  next: []
}>()

const SUB_WARNING_SECONDS = 10

const sides = computed(() => [
  {
    key: 'positive' as const,
    title: '긍정',
    time: props.positiveTime,
    running: props.positiveRunning,
    sub: props.positiveSubRemaining,
  },
  {
    key: 'negative' as const,
    title: '부정',
    time: props.negativeTime,
    running: props.negativeRunning,
    sub: props.negativeSubRemaining,
  },
])

// 시간 수정 팝업
const adjustTarget = ref<DebateSide | null>(null)
const adjustTitle = computed(() => (adjustTarget.value === 'negative' ? '부정' : '긍정'))

const closeAdjust = () => {
  adjustTarget.value = null
}

const adjust = (deltaSeconds: number) => {
  if (adjustTarget.value) emit('adjust', adjustTarget.value, deltaSeconds)
  closeAdjust()
}
</script>

<template>
  <div class="dual">
    <div class="dual-grid">
      <!-- 카드 어디를 눌러도 발언권이 넘어간다. 키보드는 안쪽 버튼과 좌우 화살표로 조작 -->
      <div
        v-for="side in sides"
        :key="side.key"
        class="clock"
        :class="[side.key === 'positive' ? 'clock-pro' : 'clock-con', { active: side.running }]"
        @click="emit('toggle', side.key)"
      >
        <div class="clock-title">{{ side.title }}</div>
        <div class="clock-time" role="timer" :aria-label="`${side.title} 남은 시간`">
          {{ formatTime(side.time) }}
        </div>
        <div class="clock-sub" :class="{ warning: side.sub <= SUB_WARNING_SECONDS }">
          <span class="clock-sub-label">연속 발언</span>
          <span class="clock-sub-time">{{ formatTime(side.sub) }}</span>
        </div>
        <div class="clock-actions">
          <button
            type="button"
            class="btn btn-lg clock-play"
            @click.stop="emit('toggle', side.key)"
          >
            <component
              :is="side.running ? Pause : Play"
              :size="18"
              :stroke-width="1.5"
              aria-hidden="true"
            />
            {{ side.running ? '일시정지' : '시작' }}
          </button>
          <button type="button" class="btn btn-lg" @click.stop="adjustTarget = side.key">
            수정
          </button>
        </div>
      </div>
    </div>

    <button
      type="button"
      class="btn btn-lg dual-next"
      :disabled="nextDisabled"
      @click="emit('next')"
    >
      다음 단계
      <ChevronRight :size="18" :stroke-width="1.5" aria-hidden="true" />
    </button>

    <div
      v-if="adjustTarget"
      class="adjust-backdrop"
      @click.self="closeAdjust"
      @keydown.esc="closeAdjust"
    >
      <div class="adjust" role="dialog" aria-modal="true" aria-labelledby="adjust-title">
        <h2 id="adjust-title" class="adjust-title">{{ adjustTitle }} 시간 수정</h2>
        <div class="adjust-actions">
          <button type="button" class="btn btn-lg" @click="adjust(-5)">-5초</button>
          <button type="button" class="btn btn-lg" @click="adjust(5)">+5초</button>
        </div>
        <button type="button" class="btn btn-lg btn-ghost btn-block" @click="closeAdjust">
          닫기
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.dual {
  width: 100%;
  display: grid;
  justify-items: center;
  gap: var(--sp-4);
}

.dual-grid {
  width: 100%;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--sp-4);
}

.clock {
  --side: var(--pro);
  --side-soft: var(--pro-soft);
  display: grid;
  justify-items: center;
  gap: var(--sp-3);
  padding: var(--sp-8) var(--sp-6);
  border: 2px solid var(--line);
  border-radius: var(--r-lg);
  background: var(--surface);
  cursor: pointer;
  transition:
    background-color var(--dur-fast) var(--ease),
    border-color var(--dur-fast) var(--ease);
}

.clock-con {
  --side: var(--con);
  --side-soft: var(--con-soft);
}

.clock.active {
  border-color: var(--side);
  background: var(--side-soft);
}

.clock-title {
  color: var(--side);
  font-size: var(--fs-xl);
  font-weight: 700;
  line-height: 1.3;
}

.clock-time {
  color: var(--text);
  font-size: clamp(40px, 12vw, 128px);
  font-weight: 700;
  line-height: 1;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
}

.clock-sub {
  display: inline-flex;
  align-items: baseline;
  gap: var(--sp-2);
  padding: var(--sp-1) var(--sp-3);
  border-radius: 8px;
  background: var(--raised);
  color: var(--text-2);
  transition:
    background-color var(--dur-fast) var(--ease),
    color var(--dur-fast) var(--ease);
}

.clock.active .clock-sub {
  background: var(--surface);
}

.clock .clock-sub.warning {
  background: var(--warning-soft);
  color: var(--warning);
}

.clock-sub-label {
  font-size: var(--fs-sm);
}

.clock-sub-time {
  font-size: clamp(18px, 3vw, 32px);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.clock-actions {
  display: flex;
  justify-content: center;
  gap: var(--sp-2);
  margin-top: var(--sp-2);
}

.clock-play {
  min-width: 128px;
  background: var(--side);
  border-color: var(--side);
  color: #fff;
}

.clock-play:hover {
  background: var(--side);
  opacity: 0.9;
}

.dual-next {
  min-width: 160px;
}

.adjust-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: grid;
  place-items: center;
  padding: var(--sp-4);
  background: color-mix(in srgb, var(--text) 40%, transparent);
}

.adjust {
  width: min(320px, 100%);
  display: grid;
  gap: var(--sp-4);
  padding: var(--sp-6);
  border-radius: var(--r-lg);
  background: var(--surface);
  box-shadow: var(--shadow-float);
}

.adjust-title {
  font-size: var(--fs-lg);
}

.adjust-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--sp-2);
}

@media (max-width: 768px) {
  .dual-grid {
    gap: var(--sp-2);
  }

  .clock {
    gap: var(--sp-2);
    padding: var(--sp-4) var(--sp-2);
  }

  .clock-title {
    font-size: var(--fs-lg);
  }

  .clock-sub {
    flex-direction: column;
    align-items: center;
    gap: 0;
  }

  .clock-actions {
    width: 100%;
    flex-direction: column;
  }

  .clock-play {
    min-width: 0;
  }
}
</style>
