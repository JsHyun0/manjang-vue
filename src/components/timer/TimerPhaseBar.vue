<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue'
import { stepTone } from '@/lib/timer'

const props = defineProps<{
  steps: { title: string; duration: number }[]
  current: number
}>()
defineEmits<{ select: [index: number] }>()

const list = ref<HTMLOListElement | null>(null)

// 좁은 화면에서는 가로로 스크롤되므로 현재 단계가 항상 보이게 한다
const revealCurrent = async () => {
  await nextTick()
  const el = list.value
  const item = el?.children[props.current] as HTMLElement | undefined
  if (!el || !item || el.scrollWidth <= el.clientWidth) return
  el.scrollTo({
    left: item.offsetLeft - (el.clientWidth - item.offsetWidth) / 2,
    behavior: 'smooth',
  })
}

watch(() => props.current, revealCurrent)
onMounted(revealCurrent)
</script>

<template>
  <nav aria-label="토론 단계">
    <ol
      ref="list"
      class="phases"
      :style="{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }"
    >
      <li v-for="(step, i) in steps" :key="i" class="phase-cell">
        <button
          type="button"
          class="phase"
          :class="[`tone-${stepTone(step.title)}`, { active: i === current, done: i < current }]"
          :title="step.title"
          :aria-current="i === current ? 'step' : undefined"
          @click="$emit('select', i)"
        >
          <span class="phase-index num">{{ i + 1 }}</span>
          <span class="phase-title">{{ step.title }}</span>
        </button>
      </li>
    </ol>
  </nav>
</template>

<style scoped>
.phases {
  list-style: none;
  padding: 0;
  display: grid;
  gap: var(--sp-1);
}

.phase-cell {
  display: flex;
  min-width: 0;
}

.phase {
  --tone: var(--text-2);
  --tone-soft: var(--raised);
  flex: 1;
  min-width: 0;
  min-height: 56px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: var(--sp-1);
  padding: var(--sp-2) var(--sp-3);
  border: 1px solid transparent;
  border-radius: 8px;
  background: var(--tone-soft);
  color: var(--tone);
  font-size: var(--fs-sm);
  font-weight: 500;
  line-height: 1.3;
  text-align: left;
  cursor: pointer;
  transition:
    background-color var(--dur-fast) var(--ease),
    border-color var(--dur-fast) var(--ease),
    color var(--dur-fast) var(--ease),
    opacity var(--dur-fast) var(--ease);
}

.phase.tone-pro {
  --tone: var(--pro);
  --tone-soft: var(--pro-soft);
}

.phase.tone-con {
  --tone: var(--con);
  --tone-soft: var(--con-soft);
}

.phase:hover {
  border-color: var(--tone);
}

.phase.done {
  opacity: 0.55;
}

.phase.active {
  background: var(--tone);
  border-color: var(--tone);
  color: #fff;
  font-weight: 700;
}

.phase-index {
  font-size: var(--fs-xs);
}

@media (max-width: 768px) {
  .phases {
    display: flex;
    overflow-x: auto;
    scrollbar-width: none;
    /* 포커스 링이 잘리지 않도록 안쪽 여백을 둔다 */
    padding: var(--sp-1);
    margin: calc(var(--sp-1) * -1);
  }

  .phases::-webkit-scrollbar {
    display: none;
  }

  .phase-cell {
    flex: 0 0 auto;
  }

  .phase {
    min-height: 44px;
    flex-direction: row;
    align-items: center;
    gap: var(--sp-2);
    white-space: nowrap;
  }
}
</style>
