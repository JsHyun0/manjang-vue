import { computed, ref, type Ref } from 'vue'
import type { DebateListItem } from '@/lib/debates'

/**
 * 토론 목록(Record.vue)의 검색·기간·상태·정렬 필터.
 * 데이터 조회는 뷰가 맡고, 여기서는 받은 목록을 걸러 정렬한 결과만 돌려준다.
 */

export type DebateStatus = 'upcoming' | 'completed'
export type DebateListVM = DebateListItem & { status: DebateStatus }

export const parseYmd = (ymd: string): Date => {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const startOfToday = (): Date => {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return today
}

export const toDebateStatus = (ymd: string, today: Date = startOfToday()): DebateStatus =>
  parseYmd(ymd) >= today ? 'upcoming' : 'completed'

// 학기 기준: 3/2~8/31은 1학기, 9/1~다음해 3/1은 2학기
const semesterRangeOf = (today: Date): { start: string; end: string } => {
  const pad = (n: number) => String(n).padStart(2, '0')
  const y = today.getFullYear()
  const md = `${pad(today.getMonth() + 1)}-${pad(today.getDate())}`
  if (md >= '03-02' && md <= '08-31') return { start: `${y}-03-02`, end: `${y}-08-31` }
  if (md >= '09-01') return { start: `${y}-09-01`, end: `${y + 1}-03-01` }
  return { start: `${y - 1}-09-01`, end: `${y}-03-01` }
}

export function useDebateFilters(debates: Ref<DebateListVM[]>) {
  const currentSemesterRange = semesterRangeOf(startOfToday())

  const searchQuery = ref('')
  const statusFilter = ref<'all' | DebateStatus>('all')
  const scopeFilter = ref<'semester' | 'all'>('semester')
  const sortBy = ref<'date-asc' | 'date-desc'>('date-asc')

  const isSearching = computed(() => searchQuery.value.trim().length > 0)

  const scopeFiltered = computed(() => {
    // 검색 중에는 학기 필터를 해제하고 전체 기간에서 검색
    if (scopeFilter.value === 'all' || isSearching.value) return debates.value
    return debates.value.filter(
      (debate) =>
        debate.date >= currentSemesterRange.start && debate.date <= currentSemesterRange.end,
    )
  })

  const queryFiltered = computed(() => {
    const query = searchQuery.value.trim().toLowerCase()
    if (!query) return scopeFiltered.value
    return scopeFiltered.value.filter((debate) => {
      const inTopic = debate.topic.toLowerCase().includes(query)
      const inParticipants = debate.participants.some((name) => name.toLowerCase().includes(query))
      const inType = debate.debateType.toLowerCase().includes(query)
      return inTopic || inParticipants || inType
    })
  })

  const statusFiltered = computed(() => {
    if (statusFilter.value === 'all') return queryFiltered.value
    return queryFiltered.value.filter((debate) => debate.status === statusFilter.value)
  })

  const sortedDebates = computed(() => {
    const copy = [...statusFiltered.value]
    copy.sort((a, b) => {
      const at = parseYmd(a.date).getTime()
      const bt = parseYmd(b.date).getTime()
      return sortBy.value === 'date-asc' ? at - bt : bt - at
    })
    return copy
  })

  const upcomingDebates = computed(() =>
    sortedDebates.value.filter((debate) => debate.status === 'upcoming'),
  )
  const completedDebates = computed(() =>
    sortedDebates.value.filter((debate) => debate.status === 'completed'),
  )
  const hasAnyResult = computed(() => sortedDebates.value.length > 0)

  return {
    searchQuery,
    statusFilter,
    scopeFilter,
    sortBy,
    isSearching,
    sortedDebates,
    upcomingDebates,
    completedDebates,
    hasAnyResult,
  }
}
