<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { listDebateItems, type DebateListItem, type DebateType } from '@/lib/debates'
import type { DebateSide } from '@/lib/timer'
import TimerSettings from './TimerSettings.vue'

type DebaterNames = Record<DebateSide, string[]>

const props = defineProps<{
  mode: 'free' | 'ssu'
  phases: { name: string; duration: number }[]
}>()

const emit = defineEmits<{
  'update-phase': [index: number, durationSeconds: number]
  back: []
  start: []
}>()

const topic = defineModel<string>('topic', { required: true })
const debaterInputEnabled = defineModel<boolean>('debaterInputEnabled', { required: true })
const debaterNames = defineModel<DebaterNames>('debaterNames', { required: true })
const scheduleDate = defineModel<string>('scheduleDate', { required: true })

const modeLabel = computed(() => (props.mode === 'free' ? '자유토론' : 'SSU토론'))

// ===== 토론 일정 불러오기 =====
const selectedScheduleId = ref('')
const scheduleImportMessage = ref('')
const schedulePool = ref<DebateListItem[]>([])
const isLoadingSchedules = ref(false)
const scheduleLoadError = ref('')

const schedulesOnDate = computed(() =>
  schedulePool.value.filter((debate) => debate.date === scheduleDate.value),
)
const selectedSchedule = computed(
  () => schedulesOnDate.value.find((debate) => debate.id === selectedScheduleId.value) ?? null,
)
const schedulePlaceholder = computed(() => {
  if (isLoadingSchedules.value) return '불러오는 중'
  return schedulesOnDate.value.length > 0 ? '일정 선택' : '이 날짜에 등록된 일정이 없습니다'
})
const formatScheduleOption = (debate: DebateListItem): string =>
  `${debate.topic} · 찬성 ${debate.participantsBySide.pro.length}명 / 반대 ${debate.participantsBySide.con.length}명`

const loadSchedulePool = async () => {
  isLoadingSchedules.value = true
  scheduleLoadError.value = ''
  try {
    schedulePool.value = await listDebateItems()
  } catch (e: any) {
    schedulePool.value = []
    scheduleLoadError.value = e?.message || '토론 일정을 불러오지 못했습니다.'
  } finally {
    isLoadingSchedules.value = false
  }
}

onMounted(() => void loadSchedulePool())

watch(scheduleDate, () => {
  selectedScheduleId.value = ''
  scheduleImportMessage.value = ''
})

watch(schedulesOnDate, (next) => {
  if (!selectedScheduleId.value) return
  if (!next.some((debate) => debate.id === selectedScheduleId.value)) {
    selectedScheduleId.value = ''
  }
})

// ===== 토론자 입력 =====
// 한글 조합 입력이 끊기지 않도록 로컬 상태에 v-model로 묶고, 바뀔 때마다 부모로 올린다
const names = reactive<DebaterNames>({
  positive: [...debaterNames.value.positive],
  negative: [...debaterNames.value.negative],
})

watch(
  names,
  () => {
    debaterNames.value = { positive: [...names.positive], negative: [...names.negative] }
  },
  { deep: true },
)

const sideGroups = [
  { key: 'positive', title: '긍정', chip: 'chip-pro' },
  { key: 'negative', title: '부정', chip: 'chip-con' },
] as const

const roleLabels = computed(() =>
  props.mode === 'free' ? ['입론', '최종발언'] : ['입론', '반박', '최종발언'],
)

const fillSideNames = (side: DebateSide, source: string[]) => {
  for (let i = 0; i < 3; i++) {
    names[side][i] = source[i] ?? ''
  }
}

/** 자유토론 준비 화면은 측당 2칸(입론·최종발언). 등록 일정이 SSU면 3명 중 입론·최종발언 슬롯에 맞게 매핑 */
const fillSideNamesForFreeImport = (
  side: DebateSide,
  source: string[],
  sourceDebateType: DebateType,
) => {
  const raw = source.map((s) => String(s ?? '').trim())
  const useFirstAndLast = sourceDebateType !== '자유토론' && raw.filter(Boolean).length >= 3
  names[side][0] = raw[0] ?? ''
  names[side][1] = (useFirstAndLast ? raw[2] : raw[1]) ?? ''
  names[side][2] = ''
}

const applySchedule = () => {
  const picked = selectedSchedule.value
  if (!picked) return
  topic.value = picked.topic
  debaterInputEnabled.value = true
  if (props.mode === 'ssu') {
    fillSideNames('positive', picked.participantsBySide.pro)
    fillSideNames('negative', picked.participantsBySide.con)
  } else {
    fillSideNamesForFreeImport('positive', picked.participantsBySide.pro, picked.debateType)
    fillSideNamesForFreeImport('negative', picked.participantsBySide.con, picked.debateType)
  }
  scheduleImportMessage.value = '논제와 토론자 정보를 불러왔습니다. 필요한 경우 수정하세요.'
}

// ===== 토론자 순서 드래그 =====
type DebaterSlot = { side: DebateSide; index: number }
const dragged = ref<DebaterSlot | null>(null)
const dropTarget = ref<DebaterSlot | null>(null)
const inputRefs = reactive<Record<DebateSide, Array<HTMLInputElement | null>>>({
  positive: [],
  negative: [],
})
const isDragging = ref(false)
const focusBlockedUntil = ref(0)
const FOCUS_BLOCK_MS = 220

const blockFocus = () => {
  focusBlockedUntil.value = Date.now() + FOCUS_BLOCK_MS
}

const setInputRef = (side: DebateSide, index: number, el: unknown) => {
  inputRefs[side][index] = (el as HTMLInputElement | null) ?? null
}

const onInputClick = (side: DebateSide, index: number) => {
  if (isDragging.value) return
  if (Date.now() < focusBlockedUntil.value) return
  inputRefs[side][index]?.focus()
}

const reorderNames = (side: DebateSide, fromIndex: number, toIndex: number) => {
  if (fromIndex === toIndex) return
  const list = [...names[side]]
  const [moved] = list.splice(fromIndex, 1)
  if (typeof moved === 'undefined') return
  list.splice(toIndex, 0, moved)
  for (let i = 0; i < list.length; i++) {
    names[side][i] = list[i]
  }
}

const onDragStart = (side: DebateSide, index: number, event: DragEvent) => {
  isDragging.value = true
  blockFocus()
  ;(event.target as HTMLInputElement | null)?.blur()
  dragged.value = { side, index }
  dropTarget.value = { side, index }
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', `${side}:${index}`)
  }
}

const onDragEnter = (side: DebateSide, index: number) => {
  if (!dragged.value || dragged.value.side !== side) return
  dropTarget.value = { side, index }
}

const onDragOver = (side: DebateSide, index: number, event: DragEvent) => {
  if (!dragged.value || dragged.value.side !== side) return
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = 'move'
  }
  dropTarget.value = { side, index }
}

const onDragEnd = () => {
  isDragging.value = false
  blockFocus()
  dragged.value = null
  dropTarget.value = null
}

const onDrop = (side: DebateSide, index: number) => {
  const from = dragged.value
  if (from && from.side === side) reorderNames(side, from.index, index)
  onDragEnd()
}

const isSlot = (slot: DebaterSlot | null, side: DebateSide, index: number) =>
  slot?.side === side && slot.index === index
</script>

<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h1 class="page-title">{{ modeLabel }} 준비</h1>
        <p class="page-desc">논제와 단계별 시간을 확인한 뒤 시작하세요.</p>
      </div>
      <span class="chip">{{ phases.length }}개 단계</span>
    </header>

    <div class="card setup">
      <section class="setup-section">
        <div class="field">
          <label for="debate-topic" class="field-label">논제</label>
          <input
            id="debate-topic"
            v-model="topic"
            class="input setup-topic"
            type="text"
            placeholder="논제 입력"
          />
        </div>
      </section>

      <section class="setup-section">
        <h2 class="section-title">토론 일정 불러오기</h2>
        <p class="field-hint">
          등록된 토론에서 논제와 토론자를 가져옵니다. 불러온 뒤에도 자유롭게 수정할 수 있습니다.
        </p>
        <div class="schedule-controls">
          <div class="field">
            <label for="schedule-date" class="field-label">날짜</label>
            <input
              id="schedule-date"
              v-model="scheduleDate"
              class="input"
              type="date"
              :disabled="isLoadingSchedules"
            />
          </div>
          <div class="field schedule-grow">
            <label for="schedule-select" class="field-label">토론 일정</label>
            <select
              id="schedule-select"
              v-model="selectedScheduleId"
              class="select"
              :disabled="isLoadingSchedules"
            >
              <option value="">{{ schedulePlaceholder }}</option>
              <option v-for="debate in schedulesOnDate" :key="debate.id" :value="debate.id">
                {{ formatScheduleOption(debate) }}
              </option>
            </select>
          </div>
          <button type="button" class="btn" :disabled="!selectedScheduleId" @click="applySchedule">
            불러오기
          </button>
        </div>
        <p v-if="scheduleImportMessage" class="notice notice-success">
          {{ scheduleImportMessage }}
        </p>
        <p v-if="scheduleLoadError" class="notice notice-error">{{ scheduleLoadError }}</p>
      </section>

      <section class="setup-section">
        <TimerSettings
          :phases="phases"
          @update-phase="(index, seconds) => emit('update-phase', index, seconds)"
        />
      </section>

      <section class="setup-section">
        <label class="debater-toggle">
          <input v-model="debaterInputEnabled" type="checkbox" />
          토론자 입력
        </label>

        <div v-if="debaterInputEnabled" class="debater-sides">
          <p class="field-hint">이름 칸을 끌어서 같은 편 안에서 순서를 바꿀 수 있습니다.</p>
          <div v-for="group in sideGroups" :key="group.key" class="debater-side">
            <span class="chip" :class="group.chip">{{ group.title }}</span>
            <div
              class="debater-row"
              :style="{ gridTemplateColumns: `repeat(${roleLabels.length}, minmax(0, 160px))` }"
            >
              <div v-for="(role, idx) in roleLabels" :key="idx" class="field">
                <label class="field-label" :for="`debater-${group.key}-${idx}`">{{ role }}</label>
                <input
                  :id="`debater-${group.key}-${idx}`"
                  :ref="(el) => setInputRef(group.key, idx, el)"
                  v-model="names[group.key][idx]"
                  class="input debater-input"
                  :class="{
                    'is-dragging': isSlot(dragged, group.key, idx),
                    'is-drop-target':
                      isSlot(dropTarget, group.key, idx) && !isSlot(dragged, group.key, idx),
                  }"
                  type="text"
                  placeholder="이름"
                  draggable="true"
                  @click="onInputClick(group.key, idx)"
                  @dragstart="onDragStart(group.key, idx, $event)"
                  @dragenter.prevent="onDragEnter(group.key, idx)"
                  @dragover.prevent="onDragOver(group.key, idx, $event)"
                  @drop.prevent="onDrop(group.key, idx)"
                  @dragend="onDragEnd"
                />
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>

    <div class="setup-actions">
      <button type="button" class="btn btn-lg" @click="emit('back')">뒤로</button>
      <button type="button" class="btn btn-lg btn-primary setup-start" @click="emit('start')">
        시작
      </button>
    </div>
  </div>
</template>

<style scoped>
.setup {
  padding-top: 0;
  padding-bottom: 0;
}

.setup-section {
  display: grid;
  gap: var(--sp-3);
  padding: var(--sp-6) 0;
}

.setup-section + .setup-section {
  border-top: 1px solid var(--line);
}

.setup-topic {
  height: 48px;
  font-size: 16px;
}

.schedule-controls {
  display: flex;
  align-items: flex-end;
  flex-wrap: wrap;
  gap: var(--sp-3);
}

.schedule-grow {
  flex: 1;
  min-width: min(100%, 320px);
}

.debater-toggle {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
  min-height: 44px;
  width: fit-content;
  font-weight: 500;
  cursor: pointer;
}

.debater-toggle input {
  width: 16px;
  height: 16px;
  accent-color: var(--accent);
}

.debater-sides {
  display: grid;
  gap: var(--sp-4);
}

.debater-side {
  display: grid;
  justify-items: start;
  gap: var(--sp-2);
}

.debater-row {
  width: 100%;
  display: grid;
  gap: var(--sp-2);
}

.debater-input {
  cursor: grab;
  transition:
    border-color var(--dur-fast) var(--ease),
    opacity var(--dur-fast) var(--ease);
}

.debater-input:focus {
  cursor: text;
}

.debater-input.is-dragging {
  opacity: 0.5;
  cursor: grabbing;
}

.debater-input.is-drop-target {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
}

.setup-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--sp-2);
  margin-top: var(--sp-4);
}

.setup-start {
  min-width: 128px;
}

@media (max-width: 768px) {
  .setup-section {
    padding: var(--sp-4) 0;
  }

  .schedule-controls > * {
    width: 100%;
  }

  .setup-actions .btn {
    flex: 1;
  }
}
</style>
