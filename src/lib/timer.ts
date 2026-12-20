import { ref, reactive, computed, onUnmounted } from 'vue'
import { toast } from './feedback'

/** `public/bell_sound.mp3` — Vite는 public 파일을 루트 경로로 제공 */
const BELL_SOUND_URL = '/bell_sound.mp3'
let bellSoundAudio: HTMLAudioElement | null = null

type IntervalHandle = ReturnType<typeof setInterval>
type TimeoutHandle = ReturnType<typeof setTimeout>

export interface SSUStep {
  title: string
  duration: number // 초 단위
}

export interface CEDAStep {
  title: string
  duration: number // 초 단위
}

export interface UsageCounters {
  positive: {
    supplementaryQuestion: number
    strategyTime: number
  }
  negative: {
    supplementaryQuestion: number
    strategyTime: number
  }
}

export type DebateSide = 'positive' | 'negative'

export interface ActiveSpeakers {
  positive: number | null
  negative: number | null
}

export const defaultCEDASteps: CEDAStep[] = [
  { title: '긍정 입론', duration: 90 }, // 1분 30초
  { title: '부정 입론 교차조사', duration: 90 }, // 2분 30초
  { title: '부정 입론', duration: 90 }, // 3분
  { title: '긍정 입론 교차조사', duration: 90 }, // 2분 30초
  { title: '숙의 시간', duration: 30 },
  { title: '자유 토론', duration: 480 },
  { title: '긍정 최종발언', duration: 90 }, // 1분 30초
  { title: '부정 최종발언', duration: 90 }, // 1분 30초
]

// 기본 SSU 단계 정의 (불변 기본값)
export const defaultSSUSteps: SSUStep[] = [
  { title: '긍정 입론', duration: 180 }, // 3분
  { title: '부정 입론 교차조사', duration: 150 }, // 2분 30초
  { title: '부정 입론', duration: 180 }, // 3분
  { title: '긍정 입론 교차조사', duration: 150 }, // 2분 30초
  { title: '긍정 반박', duration: 180 }, // 3분
  { title: '부정 반박 교차조사', duration: 120 }, // 2분
  { title: '부정 반박', duration: 180 }, // 3분
  { title: '긍정 반박 교차조사', duration: 120 }, // 2분
  { title: '긍정 최종발언', duration: 150 }, // 2분 30초
  { title: '부정 최종발언', duration: 150 }, // 2분 30초
]

// 공용 시간 포맷터 (MM:SS)
export const formatTime = (seconds: number): string => {
  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = seconds % 60
  return `${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`
}

export type StepTone = 'pro' | 'con' | 'neutral'

/** 단계 제목으로 진영을 판별한다 (긍정 = 찬성 색, 부정 = 반대 색) */
export const stepTone = (title: string): StepTone =>
  title.includes('긍정') ? 'pro' : title.includes('부정') ? 'con' : 'neutral'

export const useSSUTimer = () => {
  // 기본 상태
  const timerType = ref<'none' | 'free' | 'ssu'>('none')
  const currentTime = ref(600) // 기본 10분 (초)
  const isRunning = ref(false)
  const isStrategyTime = ref(false)
  const isSupplementTime = ref(false)
  const lastStrategySide = ref<DebateSide | null>(null)
  const preStrategyTime = ref<number | null>(null)
  const lastSupplementSide = ref<DebateSide | null>(null)
  const preSupplementTime = ref<number | null>(null)
  const wasRunningBeforeSupplement = ref(false)
  // 30초 알림 상태
  const thirtySecondCueActive = ref(false)
  const hasThirtySecondCuePlayedForStep = ref(false)

  // 단계 관련 상태
  const currentStep = ref(0)
  const strategyTimeDuration = 60 // 1분
  const supplementTimeDuration = 60 // 보충질의 1분

  // SSU 단계 목록(반응형, 사용자 커스텀 반영)
  const steps = ref<SSUStep[]>(defaultSSUSteps.map((s) => ({ ...s })))

  // CEDA 단계 목록(반응형, 사용자 커스텀 반영)
  const cedaSteps = ref<CEDAStep[]>(defaultCEDASteps.map((s) => ({ ...s })))

  // 자유토론(자유 토론 단계) 듀얼 타이머 상태
  const dualPositiveTime = ref(0)
  const dualNegativeTime = ref(0)
  const isDualPositiveRunning = ref(false)
  const isDualNegativeRunning = ref(false)

  // 듀얼 타이머 서브(연속 발언 제한) 타이머: 2분 제한
  const subTurnLimitSeconds = 120
  const dualPositiveSubRemaining = ref(subTurnLimitSeconds)
  const dualNegativeSubRemaining = ref(subTurnLimitSeconds)

  // 사용 횟수 관리
  const usageCounters = reactive<UsageCounters>({
    positive: {
      supplementaryQuestion: 0,
      strategyTime: 0,
    },
    negative: {
      supplementaryQuestion: 0,
      strategyTime: 0,
    },
  })

  let timerInterval: IntervalHandle | null = null
  let supplementInterval: IntervalHandle | null = null
  const supplementRemaining = ref(0)
  let thirtyCueTimeout: TimeoutHandle | null = null

  const clearThirtySecondCue = () => {
    if (thirtyCueTimeout) {
      clearTimeout(thirtyCueTimeout)
      thirtyCueTimeout = null
    }
    thirtySecondCueActive.value = false
  }

  const resetThirtySecondCue = () => {
    clearThirtySecondCue()
    hasThirtySecondCuePlayedForStep.value = false
  }

  const playBeep = () => {
    if (typeof window === 'undefined') return
    try {
      if (!bellSoundAudio) {
        bellSoundAudio = new Audio(BELL_SOUND_URL)
      }
      bellSoundAudio.currentTime = 0
      void bellSoundAudio.play().catch(() => {})
    } catch {}
  }

  const triggerThirtySecondCue = () => {
    if (hasThirtySecondCuePlayedForStep.value) return
    hasThirtySecondCuePlayedForStep.value = true
    thirtySecondCueActive.value = true
    if (thirtyCueTimeout) {
      clearTimeout(thirtyCueTimeout)
      thirtyCueTimeout = null
    }
    thirtyCueTimeout = setTimeout(() => {
      thirtySecondCueActive.value = false
      thirtyCueTimeout = null
    }, 1500)
    playBeep()
  }

  // 활성 단계 목록 및 현재 단계 정보
  const activeSteps = computed(() => (timerType.value === 'ssu' ? steps.value : cedaSteps.value))
  const currentStepInfo = computed(() => {
    if (timerType.value === 'ssu' || timerType.value === 'free') {
      return activeSteps.value[currentStep.value] || null
    }
    return null
  })

  const isCedaFreeDebateStep = computed(() => {
    if (timerType.value !== 'free') return false
    const title = currentStepInfo.value?.title || ''
    return title.includes('자유') && title.includes('토론')
  })

  const isCedaDeliberationStep = computed(() => {
    if (timerType.value !== 'free') return false
    const title = currentStepInfo.value?.title || ''
    return title.includes('숙의')
  })

  // 교차조사 동시 하이라이트 지원 버전
  const activeSpeakers = computed<ActiveSpeakers>(() => {
    if (timerType.value !== 'ssu' || isStrategyTime.value) {
      return { positive: null, negative: null }
    }
    const title = currentStepInfo.value?.title || ''
    const isPositiveStep = title.includes('긍정')
    const isNegativeStep = title.includes('부정')

    // 교차조사 규칙
    // - 입론 교차조사: 질문자 3번, 답변자 1번
    // - 반박 교차조사: 질문자 1번, 답변자 2번
    if (title.includes('교차조사')) {
      if (title.includes('입론')) {
        return {
          positive: isPositiveStep ? 3 : 1,
          negative: isNegativeStep ? 3 : 1,
        }
      }
      if (title.includes('반박')) {
        return {
          positive: isPositiveStep ? 1 : 2,
          negative: isNegativeStep ? 1 : 2,
        }
      }
    }

    // 일반 단계(단일 하이라이트)
    let index = 1
    if (title.includes('반박')) index = 2
    else if (title.includes('최종')) index = 3
    else if (title.includes('입론')) index = 1

    return {
      positive: isPositiveStep ? index : null,
      negative: isNegativeStep ? index : null,
    }
  })

  // 오버레이(작전타임·보충질의) 종료 후 본 타이머 시간 복원
  const restoreStepTime = (saved: number | null) => {
    if (saved != null) {
      currentTime.value = saved
    } else if (timerType.value === 'ssu' || timerType.value === 'free') {
      currentTime.value = activeSteps.value[currentStep.value].duration
    } else {
      currentTime.value = 600
    }
  }

  const clearSupplementInterval = () => {
    if (supplementInterval) {
      clearInterval(supplementInterval)
      supplementInterval = null
    }
  }

  // 타이머 시작/일시정지
  const toggleTimer = () => {
    if (isRunning.value) {
      pauseTimer()
    } else {
      startTimer()
    }
  }

  // 타이머 시작
  const startTimer = () => {
    if (!isRunning.value && currentTime.value > 0) {
      isRunning.value = true
      timerInterval = setInterval(() => {
        const before = currentTime.value
        currentTime.value--
        const t = currentTime.value
        // 30초 알림: 남은 시간이 30초를 막 넘길 때 1회 (정확히 30초일 때만 보면 스로틀/지연 시 누락될 수 있음)
        // SSU + CEDA(자유 토론·숙의 단계 제외), 작전/보충 제외
        if (
          !isStrategyTime.value &&
          !isSupplementTime.value &&
          before > 30 &&
          t <= 30 &&
          t > 0 &&
          (timerType.value === 'ssu' ||
            (timerType.value === 'free' &&
              !isCedaFreeDebateStep.value &&
              !isCedaDeliberationStep.value))
        ) {
          triggerThirtySecondCue()
        }
        if (t <= 0) {
          // 시간이 끝나면 상태에 따라 처리
          if (isStrategyTime.value) {
            endStrategyTime()
          } else {
            pauseTimer()
            if (typeof window !== 'undefined') {
              toast(`${currentStepInfo.value?.title || '타이머'} 시간이 끝났습니다`)
            }
          }
        }
      }, 1000)
    }
  }

  // 타이머 일시정지
  const pauseTimer = () => {
    if (timerInterval) {
      clearInterval(timerInterval)
      timerInterval = null
    }
    isRunning.value = false
  }

  // 타이머 리셋
  const resetTimer = () => {
    pauseTimer()
    if (isStrategyTime.value) {
      currentTime.value = strategyTimeDuration
    } else if (timerType.value === 'ssu' || timerType.value === 'free') {
      currentTime.value = activeSteps.value[currentStep.value].duration
    } else {
      currentTime.value = 600
    }
    resetThirtySecondCue()
  }

  // 타이머 종류 변경
  const selectTimerType = (type: 'free' | 'ssu') => {
    pauseTimer()
    timerType.value = type
    isStrategyTime.value = false

    if (type === 'ssu') {
      currentStep.value = 0
      currentTime.value = steps.value[0].duration
      resetUsageCounters()
    } else {
      currentStep.value = 0
      currentTime.value = cedaSteps.value[0].duration
      // 듀얼 타이머 초기화
      initializeDualTimersForCurrentStep()
    }
    resetThirtySecondCue()
  }

  // 모드 선택 화면으로 복귀
  const returnToSelection = () => {
    pauseTimer()
    isStrategyTime.value = false
    isSupplementTime.value = false
    currentStep.value = 0
    currentTime.value = 600
    timerType.value = 'none'
    resetUsageCounters()
    resetThirtySecondCue()
  }

  // 작전타임 시작
  const startStrategyTime = (side?: DebateSide) => {
    pauseTimer()
    isStrategyTime.value = true
    preStrategyTime.value = currentTime.value
    currentTime.value = strategyTimeDuration
    if (side) lastStrategySide.value = side
    resetThirtySecondCue()
  }

  // 작전타임 종료 (원래 단계로 복귀)
  const endStrategyTime = () => {
    pauseTimer()
    isStrategyTime.value = false
    restoreStepTime(preStrategyTime.value)
    preStrategyTime.value = null
    lastStrategySide.value = null
    resetThirtySecondCue()
  }

  // 보충질의 시작(오버레이로 별도 카운트다운, 본 타이머는 일시정지 유지)
  const startSupplementTime = (side?: DebateSide) => {
    // 중복 시작 방지
    if (isSupplementTime.value) return
    // 다른 오버레이 타이머 진행 중이면 무시
    if (isStrategyTime.value) return
    // 본 타이머 일시정지 및 상태 저장
    wasRunningBeforeSupplement.value = isRunning.value
    pauseTimer()
    isSupplementTime.value = true
    preSupplementTime.value = currentTime.value
    if (side) lastSupplementSide.value = side

    // 별도 카운트다운 시작
    supplementRemaining.value = supplementTimeDuration
    // 즉시 노출을 위해 currentTime을 변경하지 않음. UI는 별도 remaining을 참조
    // 내부 인터벌로 카운트다운
    clearSupplementInterval()
    supplementInterval = setInterval(() => {
      supplementRemaining.value -= 1
      if (supplementRemaining.value <= 0) {
        endSupplementTime()
      }
    }, 1000)
  }

  // 보충질의 종료(원래 단계로 복귀)
  const endSupplementTime = () => {
    clearSupplementInterval()
    isSupplementTime.value = false
    supplementRemaining.value = 0
    restoreStepTime(preSupplementTime.value)
    preSupplementTime.value = null
    lastSupplementSide.value = null
    // 보충질의 시작 전에 재생 중이었다면 자동 재시작
    if (wasRunningBeforeSupplement.value) {
      wasRunningBeforeSupplement.value = false
      startTimer()
    }
    resetThirtySecondCue()
  }

  // 보충질의 취소(사용 카운트 롤백 포함)
  const cancelSupplementTime = () => {
    clearSupplementInterval()
    isSupplementTime.value = false
    supplementRemaining.value = 0
    restoreStepTime(preSupplementTime.value)
    if (lastSupplementSide.value) {
      const side = lastSupplementSide.value
      if (usageCounters[side].supplementaryQuestion > 0) {
        usageCounters[side].supplementaryQuestion -= 1
      }
    }
    preSupplementTime.value = null
    lastSupplementSide.value = null
    wasRunningBeforeSupplement.value = false
    resetThirtySecondCue()
  }

  // 보충질의 남은 시간 표시를 위한 상태는 supplementRemaining 이용

  // 작전타임 취소(복귀) - 사용 카운트 롤백 포함
  const cancelStrategyTime = () => {
    pauseTimer()
    isStrategyTime.value = false
    restoreStepTime(preStrategyTime.value)
    if (lastStrategySide.value) {
      const side = lastStrategySide.value
      if (usageCounters[side].strategyTime > 0) {
        usageCounters[side].strategyTime -= 1
      }
    }
    preStrategyTime.value = null
    lastStrategySide.value = null
    resetThirtySecondCue()
  }

  // 이전 단계로 이동
  const previousStep = () => {
    if (currentStep.value > 0) {
      pauseTimer()
      currentStep.value--
      currentTime.value = activeSteps.value[currentStep.value].duration
      isStrategyTime.value = false
      initializeDualTimersForCurrentStep()
      resetThirtySecondCue()
    }
  }

  // 다음 단계로 이동
  const nextStep = () => {
    if (currentStep.value < activeSteps.value.length - 1) {
      pauseTimer()
      currentStep.value++
      currentTime.value = activeSteps.value[currentStep.value].duration
      isStrategyTime.value = false
      initializeDualTimersForCurrentStep()
      resetThirtySecondCue()
    }
  }

  // 특정 단계로 이동
  const goToStep = (index: number) => {
    if (index < 0 || index >= activeSteps.value.length) return
    pauseTimer()
    currentStep.value = index
    currentTime.value = activeSteps.value[index].duration
    isStrategyTime.value = false
    initializeDualTimersForCurrentStep()
    resetThirtySecondCue()
  }

  // 사용 횟수 관리
  const resetUsageCounters = () => {
    usageCounters.positive.supplementaryQuestion = 0
    usageCounters.positive.strategyTime = 0
    usageCounters.negative.supplementaryQuestion = 0
    usageCounters.negative.strategyTime = 0
  }

  const toggleUsage = (
    side: 'positive' | 'negative',
    type: 'supplementaryQuestion' | 'strategyTime',
  ) => {
    const maxCount = type === 'supplementaryQuestion' ? 3 : 2
    const current = usageCounters[side][type]
    usageCounters[side][type] = current >= maxCount ? 0 : current + 1
  }

  // 듀얼 타이머 제어 및 초기화
  const dualSides = {
    positive: {
      time: dualPositiveTime,
      running: isDualPositiveRunning,
      subRemaining: dualPositiveSubRemaining,
    },
    negative: {
      time: dualNegativeTime,
      running: isDualNegativeRunning,
      subRemaining: dualNegativeSubRemaining,
    },
  }
  const dualIntervals: Record<
    DebateSide,
    { main: IntervalHandle | null; sub: IntervalHandle | null }
  > = {
    positive: { main: null, sub: null },
    negative: { main: null, sub: null },
  }
  const otherSide = (side: DebateSide): DebateSide =>
    side === 'positive' ? 'negative' : 'positive'

  const clearDualIntervals = (side: DebateSide) => {
    const handles = dualIntervals[side]
    if (handles.main) clearInterval(handles.main)
    if (handles.sub) clearInterval(handles.sub)
    handles.main = null
    handles.sub = null
  }

  const stopAllDualIntervals = () => {
    clearDualIntervals('positive')
    clearDualIntervals('negative')
  }

  const initializeDualTimersForCurrentStep = () => {
    stopAllDualIntervals()
    isDualPositiveRunning.value = false
    isDualNegativeRunning.value = false
    if (isCedaFreeDebateStep.value) {
      const duration = activeSteps.value[currentStep.value]?.duration ?? 0
      dualPositiveTime.value = duration
      dualNegativeTime.value = duration
      dualPositiveSubRemaining.value = Math.min(subTurnLimitSeconds, duration)
      dualNegativeSubRemaining.value = Math.min(subTurnLimitSeconds, duration)
    } else {
      dualPositiveTime.value = 0
      dualNegativeTime.value = 0
      dualPositiveSubRemaining.value = subTurnLimitSeconds
      dualNegativeSubRemaining.value = subTurnLimitSeconds
    }
  }

  const pauseDualSide = (side: DebateSide) => {
    clearDualIntervals(side)
    dualSides[side].running.value = false
  }

  const startDualSide = (side: DebateSide) => {
    const own = dualSides[side]
    const other = dualSides[otherSide(side)]
    if (own.time.value <= 0) return

    // 반대쪽 자동 일시정지
    if (other.running.value) pauseDualSide(otherSide(side))
    // 발언권이 넘어왔으므로 반대편의 연속 발언 제한을 초기화
    other.subRemaining.value = Math.min(subTurnLimitSeconds, other.time.value)

    own.running.value = true
    const handles = dualIntervals[side]
    handles.main = setInterval(() => {
      own.time.value -= 1
      if (own.time.value <= 0) {
        pauseDualSide(side)
        own.subRemaining.value = subTurnLimitSeconds
      }
    }, 1000)

    // 연속 발언 제한 (같은 편 재시작 시 남은 시간을 유지)
    if (handles.sub) clearInterval(handles.sub)
    handles.sub = setInterval(() => {
      own.subRemaining.value -= 1
      if (own.subRemaining.value <= 0) {
        pauseDualSide(side)
        own.subRemaining.value = Math.min(subTurnLimitSeconds, own.time.value)
      }
    }, 1000)
  }

  const toggleDualTimer = (side: DebateSide) => {
    if (!isCedaFreeDebateStep.value) return
    if (dualSides[side].running.value) pauseDualSide(side)
    else startDualSide(side)
  }

  const resetDualTimer = (side: DebateSide) => {
    if (!isCedaFreeDebateStep.value) return
    const own = dualSides[side]
    pauseDualSide(side)
    own.time.value = activeSteps.value[currentStep.value]?.duration ?? 0
    own.subRemaining.value = Math.min(subTurnLimitSeconds, own.time.value)
  }

  // 컴포넌트 언마운트 시 정리
  const cleanup = () => {
    if (timerInterval) {
      clearInterval(timerInterval)
      timerInterval = null
    }
    clearSupplementInterval()
    stopAllDualIntervals()
    clearThirtySecondCue()
  }

  onUnmounted(cleanup)

  // ===== 사용자 커스텀 API =====
  const setSSUStepDurations = (durationsSeconds: number[]) => {
    if (!Array.isArray(durationsSeconds) || durationsSeconds.length !== steps.value.length) return
    steps.value = steps.value.map((s, i) => ({
      ...s,
      duration: Math.max(1, Math.floor(durationsSeconds[i])),
    }))
    if (timerType.value === 'ssu') {
      currentTime.value = steps.value[currentStep.value].duration
    }
  }

  const setCEDAStepDurations = (durationsSeconds: number[]) => {
    if (!Array.isArray(durationsSeconds) || durationsSeconds.length !== cedaSteps.value.length)
      return
    cedaSteps.value = cedaSteps.value.map((s, i) => ({
      ...s,
      duration: Math.max(1, Math.floor(durationsSeconds[i])),
    }))
    if (timerType.value === 'free') {
      currentTime.value = cedaSteps.value[currentStep.value].duration
      initializeDualTimersForCurrentStep()
    }
  }

  return {
    // 상태
    timerType,
    currentTime,
    isRunning,
    isStrategyTime,
    isSupplementTime,
    thirtySecondCueActive,
    currentStep,
    usageCounters,
    // 듀얼 타이머 상태
    dualPositiveTime,
    dualNegativeTime,
    isDualPositiveRunning,
    isDualNegativeRunning,
    dualPositiveSubRemaining,
    dualNegativeSubRemaining,
    isCedaFreeDebateStep,

    // 계산된 값
    currentStepInfo,
    ssuSteps: steps,
    cedaSteps,
    activeSteps,
    activeSpeakers,

    // 메서드
    toggleTimer,
    startTimer,
    pauseTimer,
    resetTimer,
    selectTimerType,
    returnToSelection,
    startStrategyTime,
    endStrategyTime,
    cancelStrategyTime,
    startSupplementTime,
    endSupplementTime,
    cancelSupplementTime,
    supplementRemaining,
    previousStep,
    nextStep,
    goToStep,
    toggleUsage,
    resetUsageCounters,
    formatTime,
    cleanup,
    // 커스텀 API
    setSSUStepDurations,
    setCEDAStepDurations,
    // supplement 전용
    supplementTimeDuration,
    // 듀얼 타이머 제어
    toggleDualTimer,
    resetDualTimer,
  }
}
