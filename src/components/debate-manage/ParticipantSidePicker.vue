<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { X } from 'lucide-vue-next'
import {
  searchMemberCandidatesByName,
  type DebateSide,
  type MemberSearchCandidate,
} from '@/lib/debates'
import { sideLabel, type FormParticipant } from '@/lib/useDebateForm'

/**
 * 한 진영(찬성 또는 반대)의 참가자 입력.
 * 회원 검색 상태는 여기서만 관리하고, 추가·삭제는 부모에 알린다(중복 검사는 양쪽 진영을 다 봐야 해서 부모 몫).
 */
const props = defineProps<{
  side: DebateSide
  participants: FormParticipant[]
}>()

const emit = defineEmits<{
  add: [participant: FormParticipant]
  remove: [index: number]
}>()

const SEARCH_DEBOUNCE_MS = 220
const SEARCH_LIMIT = 8

const label = computed(() => sideLabel(props.side))

const query = ref('')
const candidates = ref<MemberSearchCandidate[]>([])
const searching = ref(false)
const searchError = ref('')

let requestSeq = 0
let searchTimer: ReturnType<typeof setTimeout> | undefined

const clearCandidates = () => {
  candidates.value = []
  searchError.value = ''
  searching.value = false
}

const onQueryInput = () => {
  searchError.value = ''
  clearTimeout(searchTimer)

  const keyword = query.value.trim()
  if (!keyword) {
    clearCandidates()
    return
  }

  const requestId = ++requestSeq

  searchTimer = setTimeout(async () => {
    searching.value = true
    searchError.value = ''

    try {
      const result = await searchMemberCandidatesByName(keyword, SEARCH_LIMIT)
      if (requestSeq !== requestId) return
      candidates.value = result
    } catch (error: any) {
      if (requestSeq !== requestId) return
      candidates.value = []
      searchError.value = error?.message || '회원 검색에 실패했습니다. 직접 입력을 사용해주세요.'
    } finally {
      if (requestSeq === requestId) searching.value = false
    }
  }, SEARCH_DEBOUNCE_MS)
}

const finishAdd = () => {
  query.value = ''
  clearCandidates()
}

const addManual = () => {
  const name = query.value.trim()
  if (!name) return
  emit('add', { name, userId: null, major: '', studentId: '', generation: '' })
  finishAdd()
}

const addCandidate = (candidate: MemberSearchCandidate) => {
  emit('add', {
    name: candidate.name,
    userId: candidate.id,
    major: candidate.major,
    studentId: candidate.studentId,
    generation: candidate.generation,
  })
  finishAdd()
}

const candidateTooltip = (candidate: MemberSearchCandidate): string => {
  const major = candidate.major || '미입력'
  const studentId = candidate.studentId || '미입력'
  const generation = candidate.generation || '미입력'
  return `학과: ${major} | 학번: ${studentId} | 기수: ${generation}`
}

const participantTooltip = (participant: FormParticipant): string => {
  const major = participant.major || '미입력'
  const studentId = participant.studentId || '미입력'
  const generation = participant.generation || '미입력'
  const source = participant.userId ? '회원 DB 연결' : '직접 입력'
  return `학과: ${major} | 학번: ${studentId} | 기수: ${generation} | ${source}`
}

const participantKey = (participant: FormParticipant, index: number): string =>
  `${participant.userId ?? 'manual'}-${participant.name}-${index}`

onBeforeUnmount(() => clearTimeout(searchTimer))
</script>

<template>
  <section class="side-panel" :class="`side-${side}`">
    <div class="side-head">
      <h3 class="side-name">{{ label }}</h3>
      <span class="side-count num">{{ participants.length }}명</span>
    </div>

    <div class="add-row">
      <input
        v-model="query"
        class="input"
        type="text"
        placeholder="이름 검색 또는 직접 입력"
        autocomplete="off"
        :aria-label="`${label} 참가자 이름`"
        @input="onQueryInput"
        @keydown.enter.prevent="addManual"
      />
      <button type="button" class="btn" :disabled="!query.trim()" @click="addManual">
        직접 추가
      </button>
    </div>

    <div v-if="query.trim()" class="candidates">
      <div v-if="searching" class="candidate-skeleton" aria-busy="true">
        <span class="sr-only">회원을 검색하고 있습니다.</span>
        <span v-for="n in 2" :key="n" class="skeleton sk-candidate" />
      </div>
      <p v-else-if="searchError" class="candidate-state candidate-error">{{ searchError }}</p>
      <ul v-else-if="candidates.length > 0" class="candidate-list">
        <li v-for="candidate in candidates" :key="candidate.id">
          <button
            type="button"
            class="candidate"
            :title="candidateTooltip(candidate)"
            @click="addCandidate(candidate)"
          >
            <span class="candidate-name">{{ candidate.name }}</span>
            <span class="candidate-meta num">
              {{ candidate.studentId || '학번 미입력' }} · {{ candidate.major || '학과 미입력' }}
            </span>
          </button>
        </li>
      </ul>
      <p v-else class="candidate-state">검색 결과가 없습니다. 그대로 직접 추가할 수 있습니다.</p>
    </div>

    <div class="added">
      <p v-if="participants.length === 0" class="added-empty">아직 등록된 참가자가 없습니다.</p>
      <ul v-else class="added-list">
        <li
          v-for="(participant, index) in participants"
          :key="participantKey(participant, index)"
          class="added-chip"
          :title="participantTooltip(participant)"
        >
          <span>{{ participant.name }}</span>
          <span v-if="participant.userId" class="added-tag">회원</span>
          <button
            type="button"
            class="added-remove"
            :aria-label="`${participant.name} 제외`"
            @click="emit('remove', index)"
          >
            <X :size="16" :stroke-width="1.5" aria-hidden="true" />
          </button>
        </li>
      </ul>
    </div>
  </section>
</template>

<style scoped>
.side-pro {
  --side: var(--pro);
  --side-soft: var(--pro-soft);
}

.side-con {
  --side: var(--con);
  --side-soft: var(--con-soft);
}

.side-panel {
  display: grid;
  align-content: start;
  gap: var(--sp-3);
  min-width: 0;
  padding: var(--sp-4);
  border: 1px solid var(--line);
  border-top: 2px solid var(--side);
  border-radius: var(--r-md);
  background: var(--surface);
}

.side-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--sp-2);
}

.side-name {
  font-size: var(--fs-md);
  color: var(--side);
}

.side-count {
  font-size: var(--fs-sm);
  color: var(--text-3);
}

.add-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: var(--sp-2);
}

.candidates {
  max-height: 184px;
  overflow: auto;
  border: 1px solid var(--line);
  border-radius: var(--r-md);
}

.candidate-skeleton {
  display: grid;
  gap: var(--sp-2);
  padding: var(--sp-2);
}

.sk-candidate {
  display: block;
  height: 40px;
}

.candidate-state {
  padding: var(--sp-3);
  font-size: var(--fs-sm);
  color: var(--text-3);
}

.candidate-error {
  color: var(--negative);
}

.candidate-list {
  display: grid;
  gap: var(--sp-1);
  padding: var(--sp-1);
  list-style: none;
}

.candidate {
  display: grid;
  gap: var(--sp-1);
  width: 100%;
  padding: var(--sp-2) var(--sp-3);
  border: 0;
  border-radius: 8px;
  background: transparent;
  text-align: left;
  line-height: 1.3;
  cursor: pointer;
  transition: background-color var(--dur-fast) var(--ease);
}

.candidate:hover {
  background: var(--raised);
}

.candidate-name {
  font-size: 14px;
  font-weight: 500;
  color: var(--text);
}

.candidate-meta {
  font-size: var(--fs-xs);
  color: var(--text-3);
}

.added {
  padding-top: var(--sp-3);
  border-top: 1px solid var(--line);
}

.added-empty {
  font-size: var(--fs-sm);
  color: var(--text-3);
}

.added-list {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
  padding: 0;
  list-style: none;
}

.added-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-1);
  min-height: 28px;
  padding-left: var(--sp-2);
  border-radius: var(--r-sm);
  background: var(--side-soft);
  color: var(--side);
  font-size: var(--fs-sm);
  font-weight: 500;
}

.added-tag {
  font-size: var(--fs-xs);
  font-weight: 400;
  color: var(--text-2);
}

.added-remove {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: var(--r-sm);
  background: transparent;
  color: inherit;
  cursor: pointer;
  transition: background-color var(--dur-fast) var(--ease);
}

.added-remove:hover {
  background: var(--surface);
}

@media (max-width: 768px) {
  .side-panel {
    padding: var(--sp-3);
  }
}
</style>
