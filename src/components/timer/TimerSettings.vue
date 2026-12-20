<script setup lang="ts">
import { ref, watch } from 'vue'

interface PhaseLike {
  name: string
  duration: number // 초 단위
}

const props = defineProps<{ phases: PhaseLike[] }>()
const emit = defineEmits<{
  'update-phase': [index: number, durationSeconds: number]
}>()

const phaseDurations = ref<number[]>(props.phases.map((phase) => phase.duration))

watch(
  () => props.phases,
  (newPhases) => {
    phaseDurations.value = newPhases.map((phase) => phase.duration)
  },
  { deep: true },
)

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

const onMinutesChange = (index: number, e: Event) => {
  const target = e.target as HTMLInputElement
  const minutes = clamp(parseInt(target.value || '0', 10) || 0, 0, 999)
  const seconds = phaseDurations.value[index] % 60
  const total = Math.max(1, minutes * 60 + seconds)
  phaseDurations.value[index] = total
  emit('update-phase', index, total)
}

const onSecondsChange = (index: number, e: Event) => {
  const target = e.target as HTMLInputElement
  const secondsOnly = clamp(parseInt(target.value || '0', 10) || 0, 0, 59)
  const minutes = Math.floor(phaseDurations.value[index] / 60)
  const total = Math.max(1, minutes * 60 + secondsOnly)
  phaseDurations.value[index] = total
  emit('update-phase', index, total)
}
</script>

<template>
  <div class="settings">
    <h2 class="section-title">단계별 시간</h2>
    <p class="field-hint">긍정과 부정의 같은 단계는 함께 바뀝니다.</p>
    <ul class="settings-list">
      <li v-for="(phase, index) in phases" :key="index" class="settings-row">
        <label class="settings-name" :for="`phase-${index}-min`">{{ phase.name }}</label>
        <div class="settings-inputs">
          <input
            :id="`phase-${index}-min`"
            class="input num settings-input"
            type="number"
            inputmode="numeric"
            :value="Math.floor(phaseDurations[index] / 60)"
            min="0"
            max="999"
            @change="onMinutesChange(index, $event)"
          />
          <span class="settings-unit">분</span>
          <input
            :id="`phase-${index}-sec`"
            class="input num settings-input"
            type="number"
            inputmode="numeric"
            :aria-label="`${phase.name} 초`"
            :value="phaseDurations[index] % 60"
            min="0"
            max="59"
            @change="onSecondsChange(index, $event)"
          />
          <span class="settings-unit">초</span>
        </div>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.settings-list {
  list-style: none;
  padding: 0;
  margin-top: var(--sp-3);
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  column-gap: var(--sp-8);
}

.settings-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-3);
  padding: var(--sp-2) 0;
  border-bottom: 1px solid var(--line);
}

.settings-name {
  min-width: 0;
  font-size: 14px;
  font-weight: 500;
  color: var(--text);
}

.settings-inputs {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  flex-shrink: 0;
}

.settings-input {
  width: 64px;
  height: 44px;
  padding: 0 var(--sp-2);
  text-align: center;
  font-size: 16px;
}

.settings-unit {
  font-size: var(--fs-sm);
  color: var(--text-2);
}

@media (max-width: 768px) {
  .settings-list {
    grid-template-columns: 1fr;
  }
}
</style>
