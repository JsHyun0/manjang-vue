<script setup lang="ts">
import { Minus, Plus } from 'lucide-vue-next'

defineProps<{
  side: 'positive' | 'negative'
  /** 토론자 표시 이름 (1~3번 순서) */
  names: string[]
  /** 지금 발언 중인 토론자 번호(1부터), 없으면 null */
  activeIndex: number | null
  supplementCount: number
  strategyCount: number
  strategyDisabled?: boolean
}>()

defineEmits<{
  'increment-supplement': []
  'decrement-supplement': []
  strategy: []
}>()

const SUPPLEMENT_MAX = 3
const STRATEGY_MAX = 2
</script>

<template>
  <section class="side card" :class="side === 'positive' ? 'side-pro' : 'side-con'">
    <h2 class="side-title">{{ side === 'positive' ? '긍정' : '부정' }}</h2>

    <ol class="speakers">
      <li
        v-for="(name, i) in names"
        :key="i"
        class="speaker"
        :class="{ speaking: activeIndex === i + 1 }"
      >
        <span class="speaker-index num">{{ i + 1 }}</span>
        <span class="speaker-name">{{ name }}</span>
        <span v-if="activeIndex === i + 1" class="sr-only">발언 중</span>
      </li>
    </ol>

    <div class="usage">
      <div class="usage-row">
        <span class="usage-label">보충질의</span>
        <span class="usage-dots" aria-hidden="true">
          <span
            v-for="n in SUPPLEMENT_MAX"
            :key="n"
            class="usage-dot"
            :class="{ used: n <= supplementCount }"
          ></span>
        </span>
        <span class="usage-count num">{{ supplementCount }}/{{ SUPPLEMENT_MAX }}</span>
        <span class="usage-steppers">
          <button
            type="button"
            class="btn btn-icon usage-stepper"
            aria-label="보충질의 사용 횟수 줄이기"
            @click="$emit('decrement-supplement')"
          >
            <Minus :size="16" :stroke-width="1.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            class="btn btn-icon usage-stepper"
            aria-label="보충질의 사용 횟수 늘리기"
            @click="$emit('increment-supplement')"
          >
            <Plus :size="16" :stroke-width="1.5" aria-hidden="true" />
          </button>
        </span>
      </div>

      <div class="usage-row">
        <span class="usage-label">작전타임</span>
        <span class="usage-dots" aria-hidden="true">
          <span
            v-for="n in STRATEGY_MAX"
            :key="n"
            class="usage-dot"
            :class="{ used: n <= strategyCount }"
          ></span>
        </span>
        <span class="usage-count num">{{ strategyCount }}/{{ STRATEGY_MAX }}</span>
        <button
          type="button"
          class="btn usage-strategy"
          :disabled="strategyDisabled"
          @click="$emit('strategy')"
        >
          사용
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.side {
  --side: var(--pro);
  --side-soft: var(--pro-soft);
  padding: var(--sp-4);
  display: grid;
  gap: var(--sp-3);
  align-content: start;
}

.side-con {
  --side: var(--con);
  --side-soft: var(--con-soft);
}

.side-title {
  font-size: var(--fs-lg);
  color: var(--side);
}

.speakers {
  list-style: none;
  padding: 0;
  display: grid;
  gap: var(--sp-1);
}

.speaker {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  min-height: 44px;
  padding: var(--sp-2) var(--sp-3);
  border-radius: 8px;
  color: var(--text-2);
  font-size: var(--fs-md);
  transition:
    background-color var(--dur-fast) var(--ease),
    color var(--dur-fast) var(--ease);
}

.speaker-index {
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--raised);
  color: var(--text-2);
  font-size: var(--fs-xs);
  font-weight: 500;
}

.speaker-name {
  min-width: 0;
}

.speaker.speaking {
  background: var(--side-soft);
  color: var(--side);
  font-weight: 700;
}

.speaker.speaking .speaker-index {
  background: var(--side);
  color: #fff;
}

.usage {
  display: grid;
  border-top: 1px solid var(--line);
  padding-top: var(--sp-2);
}

.usage-row {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  min-height: 48px;
}

.usage-label {
  font-size: var(--fs-sm);
  font-weight: 500;
  color: var(--text-2);
}

.usage-dots {
  display: inline-flex;
  gap: var(--sp-1);
}

.usage-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--line-strong);
}

.usage-dot.used {
  background: var(--side);
}

.usage-count {
  font-size: var(--fs-sm);
  color: var(--text-2);
}

.usage-steppers {
  margin-left: auto;
  display: inline-flex;
  gap: var(--sp-1);
}

.usage-strategy {
  margin-left: auto;
}

@media (max-width: 768px) {
  .side {
    padding: var(--sp-3);
  }

  .speakers {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .speaker {
    flex-direction: column;
    justify-content: center;
    gap: var(--sp-1);
    padding: var(--sp-2) var(--sp-1);
    font-size: var(--fs-sm);
    text-align: center;
  }

  .usage-stepper {
    width: 44px;
    height: 44px;
  }

  .usage-strategy {
    height: 44px;
  }
}
</style>
