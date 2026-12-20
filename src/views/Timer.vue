<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { confirmDialog } from '@/lib/feedback'
import { defaultCEDASteps, formatTime, stepTone, useSSUTimer, type DebateSide } from '@/lib/timer'
import { useWakeLock } from '@/lib/useWakeLock'
import TimerControls from '@/components/timer/TimerControls.vue'
import TimerDisplay from '@/components/timer/TimerDisplay.vue'
import TimerDual from '@/components/timer/TimerDual.vue'
import TimerModeSelect from '@/components/timer/TimerModeSelect.vue'
import TimerPhaseBar from '@/components/timer/TimerPhaseBar.vue'
import TimerSetup from '@/components/timer/TimerSetup.vue'
import TimerSidePanel from '@/components/timer/TimerSidePanel.vue'

const {
  timerType,
  currentTime,
  isRunning,
  isStrategyTime,
  isSupplementTime,
  currentStep,
  usageCounters,
  currentStepInfo,
  ssuSteps,
  activeSpeakers,
  activeSteps,
  isCedaFreeDebateStep,
  toggleTimer,
  selectTimerType,
  returnToSelection,
  startStrategyTime,
  cancelStrategyTime,
  startSupplementTime,
  cancelSupplementTime,
  previousStep,
  nextStep,
  goToStep,
  toggleUsage,
  setSSUStepDurations,
  setCEDAStepDurations,
  supplementRemaining,
  supplementTimeDuration,
  thirtySecondCueActive,
  dualPositiveTime,
  dualNegativeTime,
  isDualPositiveRunning,
  isDualNegativeRunning,
  dualPositiveSubRemaining,
  dualNegativeSubRemaining,
  toggleDualTimer,
} = useSSUTimer()

// 어떤 타이머든 돌아가는 동안에는 화면이 꺼지지 않게 한다
useWakeLock(
  computed(
    () =>
      isRunning.value ||
      isSupplementTime.value ||
      isDualPositiveRunning.value ||
      isDualNegativeRunning.value,
  ),
)

// ===== 화면 단계 =====
const stage = ref<'select' | 'prepare' | 'run'>('select')
const selectedMode = ref<null | 'free' | 'ssu'>(null)

type PreparePhase = { name: string; duration: number } // duration: 초
const preparePhases = ref<PreparePhase[]>([])
// 실제 단계마다 어떤 그룹(양측 통합 단계)에 속하는지
const prepareStepGroups = ref<string[]>([])

// 준비 화면 입력값. 토론을 끝내고 다시 준비해도 유지된다
const pad2 = (n: number) => String(n).padStart(2, '0')
const toLocalDateKey = (date: Date) =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`

const debateTopic = ref('')
const scheduleLoadDate = ref(toLocalDateKey(new Date()))
const enableDebaterInput = ref(false)
const debaterNames = ref<Record<DebateSide, string[]>>({
  positive: ['', '', ''],
  negative: ['', '', ''],
})

const debaterLabels = (side: DebateSide): string[] =>
  [0, 1, 2].map((i) => {
    const name = debaterNames.value[side][i]?.trim()
    return enableDebaterInput.value && name ? name : `토론자 ${i + 1}`
  })

const handleSelectMode = (mode: 'free' | 'ssu') => {
  selectedMode.value = mode
  const sourceSteps = mode === 'free' ? defaultCEDASteps : ssuSteps.value

  // '긍정 ', '부정 ' 접두어를 떼어 양측의 같은 단계를 하나로 묶는다
  const normalizeStepTitle = (title: string) => title.replace(/^긍정\s+|^부정\s+/, '').trim()

  const seen = new Set<string>()
  const grouped: PreparePhase[] = []
  const groupsPerStep: string[] = []
  for (const step of sourceSteps) {
    const norm = normalizeStepTitle(step.title)
    groupsPerStep.push(norm)
    if (!seen.has(norm)) {
      seen.add(norm)
      grouped.push({ name: norm, duration: Math.max(1, step.duration) })
    }
  }
  preparePhases.value = grouped
  prepareStepGroups.value = groupsPerStep
  stage.value = 'prepare'
}

const updatePhaseDuration = (index: number, durationSeconds: number) => {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return
  if (index < 0 || index >= preparePhases.value.length) return
  const phases = [...preparePhases.value]
  phases[index] = { ...phases[index], duration: Math.floor(durationSeconds) }
  preparePhases.value = phases
}

const startDebate = () => {
  if (!selectedMode.value) return
  // 그룹 시간을 전체 단계로 펼쳐서 적용
  const groupDurationMap: Record<string, number> = {}
  preparePhases.value.forEach((p) => {
    groupDurationMap[p.name] = Math.max(1, p.duration)
  })
  const durationsSeconds = prepareStepGroups.value.map((g) => groupDurationMap[g] ?? 60)

  if (selectedMode.value === 'free') {
    setCEDAStepDurations(durationsSeconds)
    selectTimerType('free')
  } else {
    setSSUStepDurations(durationsSeconds)
    selectTimerType('ssu')
  }
  stage.value = 'run'
}

const backToSelection = () => {
  selectedMode.value = null
  stage.value = 'select'
  returnToSelection()
}

const endDebate = async () => {
  const ok = await confirmDialog({
    title: '토론을 종료할까요?',
    message: '진행 중인 시간과 사용 횟수가 초기화됩니다.',
    confirmLabel: '종료',
    danger: true,
  })
  if (ok) backToSelection()
}

// ===== 진행 화면 표시값 =====
const isSsuMode = computed(() => timerType.value === 'ssu')
const isFreeMode = computed(() => timerType.value === 'free')
const showCenterTimer = computed(() => !(isFreeMode.value && isCedaFreeDebateStep.value))
const showStepButtons = computed(
  () =>
    (isSsuMode.value || isFreeMode.value) &&
    !isStrategyTime.value &&
    !isSupplementTime.value &&
    showCenterTimer.value,
)
const isLastStep = computed(() => currentStep.value === activeSteps.value.length - 1)
const stepTitle = computed(() => currentStepInfo.value?.title ?? '')

// 보충질의 중에는 본 타이머가 멈추므로 보충질의 남은 시간을 크게 보여 준다
const displaySeconds = computed(() =>
  isSupplementTime.value ? supplementRemaining.value : currentTime.value,
)
const displayLabel = computed(() => {
  if (isSupplementTime.value) return '보충질의'
  if (isStrategyTime.value) return '작전타임'
  return stepTitle.value
})
const displayNote = computed(() =>
  isSupplementTime.value ? `${stepTitle.value} ${formatTime(currentTime.value)} 대기` : '',
)
const displayTone = computed(() => {
  if (isSupplementTime.value) return 'warning'
  if (isStrategyTime.value) return 'neutral'
  return stepTone(stepTitle.value)
})
const displayProgress = computed(() => {
  if (isSupplementTime.value) return supplementRemaining.value / supplementTimeDuration
  let maxTime = 600
  if (isStrategyTime.value) maxTime = 60
  else if (currentStepInfo.value) maxTime = currentStepInfo.value.duration
  return currentTime.value / maxTime
})

// SSU 교차조사 단계에서는 보충질의를 쓸 수 없다
const isCrossExamStep = computed(() => isSsuMode.value && stepTitle.value.includes('교차조사'))

const secondaryControl = computed(() => {
  if (!isSsuMode.value) return null
  if (isStrategyTime.value) return 'cancel-strategy'
  if (isSupplementTime.value) return 'cancel-supplement'
  return 'supplement'
})

const handleStartSupplement = () => {
  if (!isSsuMode.value) return
  if (!isRunning.value) return
  if (isCrossExamStep.value) return
  if (isStrategyTime.value || isSupplementTime.value) return
  startSupplementTime()
}

// 작전타임: 본 타이머가 돌아가는 중이거나 이미 작전타임이면 시작하지 않는다
const strategyDisabled = computed(() => isRunning.value || isStrategyTime.value)
const handleStrategy = (side: DebateSide) => {
  if (strategyDisabled.value) return
  toggleUsage(side, 'strategyTime')
  startStrategyTime(side)
}

const changeSupplementCount = (side: DebateSide, delta: number) => {
  const current = usageCounters[side].supplementaryQuestion
  usageCounters[side].supplementaryQuestion = Math.max(0, Math.min(3, current + delta))
}

// 자유 토론 단계: 한쪽 남은 시간을 직접 보정
const adjustDualTime = (side: DebateSide, deltaSeconds: number) => {
  if (!isCedaFreeDebateStep.value) return
  const isPos = side === 'positive'
  const timeRef = isPos ? dualPositiveTime : dualNegativeTime
  const isRunningSide = isPos ? isDualPositiveRunning.value : isDualNegativeRunning.value
  const maxStep = currentStepInfo.value?.duration ?? 0
  const next = Math.max(0, Math.min(maxStep, timeRef.value + deltaSeconds))
  // 0이 되면 바로 멈춰서 음수로 내려가지 않게 한다
  if (next === 0 && isRunningSide) toggleDualTimer(side)
  timeRef.value = next
}

// 자유 토론 단계에서는 좌/우 화살표로 발언권을 넘긴다
const handleKeydown = (e: KeyboardEvent) => {
  if (stage.value !== 'run' || !isCedaFreeDebateStep.value) return
  const target = e.target as HTMLElement | null
  if (target && ['INPUT', 'TEXTAREA'].includes(target.tagName)) return

  if (e.key === 'ArrowLeft') {
    e.preventDefault()
    if (!isDualPositiveRunning.value) toggleDualTimer('positive')
  } else if (e.key === 'ArrowRight') {
    e.preventDefault()
    if (!isDualNegativeRunning.value) toggleDualTimer('negative')
  }
}

onMounted(() => window.addEventListener('keydown', handleKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', handleKeydown))

// 상단바의 타이머 링크를 다시 누르면 ?reset=1&ts=<timestamp>로 들어온다. 처음 화면으로 되돌린다
const route = useRoute()
const router = useRouter()
watch(
  () => route.query.ts,
  () => {
    if (route.query.reset !== '1') return
    backToSelection()
    router.replace({ path: '/timer' })
  },
  { immediate: true },
)
</script>

<template>
  <TimerModeSelect v-if="stage === 'select'" @select="handleSelectMode" />

  <TimerSetup
    v-else-if="stage === 'prepare' && selectedMode"
    v-model:topic="debateTopic"
    v-model:schedule-date="scheduleLoadDate"
    v-model:debater-input-enabled="enableDebaterInput"
    v-model:debater-names="debaterNames"
    :mode="selectedMode"
    :phases="preparePhases"
    @update-phase="updatePhaseDuration"
    @back="backToSelection"
    @start="startDebate"
  />

  <div v-else-if="stage === 'run'" class="page run">
    <div class="run-head">
      <span class="chip">{{ isSsuMode ? 'SSU토론' : '자유토론' }}</span>
      <span class="run-count num">{{ currentStep + 1 }} / {{ activeSteps.length }} 단계</span>
      <button type="button" class="btn btn-danger run-end" @click="endDebate">토론 종료</button>
    </div>

    <TimerPhaseBar :steps="activeSteps" :current="currentStep" @select="goToStep" />

    <p v-if="debateTopic" class="run-topic">{{ debateTopic }}</p>

    <div class="run-body" :class="{ 'run-ssu': isSsuMode }">
      <TimerSidePanel
        v-if="isSsuMode"
        class="run-left"
        side="positive"
        :names="debaterLabels('positive')"
        :active-index="activeSpeakers.positive"
        :supplement-count="usageCounters.positive.supplementaryQuestion"
        :strategy-count="usageCounters.positive.strategyTime"
        :strategy-disabled="strategyDisabled"
        @increment-supplement="changeSupplementCount('positive', 1)"
        @decrement-supplement="changeSupplementCount('positive', -1)"
        @strategy="handleStrategy('positive')"
      />

      <div v-if="showCenterTimer" class="run-center">
        <TimerDisplay
          :seconds="displaySeconds"
          :label="displayLabel"
          :note="displayNote"
          :progress="displayProgress"
          :tone="displayTone"
          :cue="thirtySecondCueActive"
        />
        <TimerControls
          :running="isRunning"
          :play-disabled="isSupplementTime"
          :show-step-buttons="showStepButtons"
          :prev-disabled="currentStep === 0"
          :next-disabled="isLastStep"
          :secondary="secondaryControl"
          :supplement-disabled="!isRunning || isCrossExamStep"
          @toggle="toggleTimer"
          @prev="previousStep"
          @next="nextStep"
          @supplement="handleStartSupplement"
          @cancel-strategy="cancelStrategyTime"
          @cancel-supplement="cancelSupplementTime"
        />
      </div>

      <TimerDual
        v-else
        class="run-center"
        :positive-time="dualPositiveTime"
        :negative-time="dualNegativeTime"
        :positive-running="isDualPositiveRunning"
        :negative-running="isDualNegativeRunning"
        :positive-sub-remaining="dualPositiveSubRemaining"
        :negative-sub-remaining="dualNegativeSubRemaining"
        :next-disabled="isLastStep"
        @toggle="toggleDualTimer"
        @adjust="adjustDualTime"
        @next="nextStep"
      />

      <TimerSidePanel
        v-if="isSsuMode"
        class="run-right"
        side="negative"
        :names="debaterLabels('negative')"
        :active-index="activeSpeakers.negative"
        :supplement-count="usageCounters.negative.supplementaryQuestion"
        :strategy-count="usageCounters.negative.strategyTime"
        :strategy-disabled="strategyDisabled"
        @increment-supplement="changeSupplementCount('negative', 1)"
        @decrement-supplement="changeSupplementCount('negative', -1)"
        @strategy="handleStrategy('negative')"
      />
    </div>
  </div>
</template>

<style scoped>
/* 진행 화면은 강의실 화면에 크게 띄우는 일이 많아 기본 페이지 폭보다 넓게 쓴다 */
.run {
  max-width: 1440px;
  padding-top: var(--sp-4);
  display: grid;
  /* 가로 스크롤되는 단계 목록이 폭을 밀어내지 않도록 최소 폭을 0으로 둔다 */
  grid-template-columns: minmax(0, 1fr);
  gap: var(--sp-4);
}

.run-head {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
}

.run-count {
  font-size: var(--fs-sm);
  color: var(--text-2);
}

.run-end {
  margin-left: auto;
}

.run-topic {
  text-align: center;
  font-size: clamp(18px, 2vw, 32px);
  font-weight: 700;
  line-height: 1.3;
  letter-spacing: -0.01em;
  color: var(--text);
  text-wrap: balance;
}

.run-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  justify-items: center;
  gap: var(--sp-6);
  padding-top: var(--sp-2);
}

.run-body.run-ssu {
  grid-template-columns: minmax(200px, 280px) minmax(0, 1fr) minmax(200px, 280px);
  grid-template-areas: 'left center right';
  align-items: start;
  gap: var(--sp-4);
}

.run-ssu .run-left {
  grid-area: left;
}

.run-ssu .run-center {
  grid-area: center;
}

.run-ssu .run-right {
  grid-area: right;
}

.run-left,
.run-right {
  width: 100%;
}

.run-center {
  width: 100%;
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  justify-items: center;
  gap: var(--sp-6);
}

@media (max-width: 768px) {
  .run {
    padding-top: var(--sp-3);
    gap: var(--sp-2);
  }

  .run-end {
    height: 44px;
  }

  /* 남은 시간과 조작 버튼을 먼저, 양측 패널은 그 아래에 */
  .run-body.run-ssu {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas:
      'center'
      'left'
      'right';
    gap: var(--sp-3);
  }

  .run-center {
    gap: var(--sp-3);
  }
}
</style>
