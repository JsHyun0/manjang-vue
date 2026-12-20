<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { LayoutGrid, List, Plus, RefreshCw, Search } from 'lucide-vue-next'
import DebateCard from '@/components/record/DebateCard.vue'
import MemberStatsTable from '@/components/record/MemberStatsTable.vue'
import { useAuth } from '@/lib/auth'
import { deleteDebateItem, listDebateItems } from '@/lib/debates'
import { confirmDialog, toastError } from '@/lib/feedback'
import { useDebateListLayout } from '@/lib/listLayout'
import { fetchMemberStats, type MemberStatsRow } from '@/lib/members'
import { toDebateStatus, useDebateFilters, type DebateListVM } from '@/lib/useDebateFilters'

type DebateSection = {
  key: string
  title: string
  items: DebateListVM[]
  emptyText: string
}

const SKELETON_CARDS = 6

const router = useRouter()
const { isAdmin, user } = useAuth()

const viewMode = ref<'debates' | 'stats'>('debates')
const { listLayout } = useDebateListLayout()

// 회원 전적
const stats = ref<MemberStatsRow[]>([])
const statsLoading = ref(false)
const statsLoaded = ref(false)
const statsError = ref('')
const statsQuery = ref('')

const loadStats = async () => {
  statsLoading.value = true
  statsError.value = ''
  try {
    stats.value = await fetchMemberStats()
    statsLoaded.value = true
  } catch (error: any) {
    statsError.value = error?.message || '전적 조회 중 오류가 발생했습니다.'
    stats.value = []
  } finally {
    statsLoading.value = false
  }
}

const openStats = () => {
  viewMode.value = 'stats'
  if (!statsLoaded.value && !statsLoading.value) {
    void loadStats()
  }
}

const filteredStats = computed(() => {
  const query = statsQuery.value.trim().toLowerCase()
  if (!query) return stats.value
  return stats.value.filter((row) => {
    return (
      row.name.toLowerCase().includes(query) ||
      (row.generation || '').toLowerCase().includes(query) ||
      (row.major || '').toLowerCase().includes(query)
    )
  })
})

// 새로고침 중에는 이전 표를 그대로 두고, 처음 불러올 때만 스켈레톤을 보여준다
const statsSkeleton = computed(() => statsLoading.value && stats.value.length === 0)

// 토론 목록
const debates = ref<DebateListVM[]>([])
const loading = ref(true)
const loadError = ref('')
const deletingId = ref<string | null>(null)

const {
  searchQuery,
  statusFilter,
  scopeFilter,
  sortBy,
  isSearching,
  sortedDebates,
  upcomingDebates,
  completedDebates,
  hasAnyResult,
} = useDebateFilters(debates)

const loadDebates = async () => {
  loading.value = true
  loadError.value = ''
  try {
    const items = await listDebateItems()
    debates.value = items.map((item) => ({
      ...item,
      status: toDebateStatus(item.date),
    }))
  } catch (error: any) {
    loadError.value = error?.message || '데이터 조회 중 오류가 발생했습니다.'
    debates.value = []
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void loadDebates()
})

const debatesSkeleton = computed(() => loading.value && debates.value.length === 0)

const sections = computed<DebateSection[]>(() => {
  if (statusFilter.value === 'all') {
    return [
      {
        key: 'upcoming',
        title: '예정된 토론',
        items: upcomingDebates.value,
        emptyText: '예정된 토론이 없습니다.',
      },
      {
        key: 'completed',
        title: '지난 토론',
        items: completedDebates.value,
        emptyText: '지난 토론이 없습니다.',
      },
    ]
  }
  return [
    {
      key: statusFilter.value,
      title: statusFilter.value === 'upcoming' ? '예정된 토론' : '지난 토론',
      items: sortedDebates.value,
      emptyText: '',
    },
  ]
})

const goToCreatePage = () => {
  router.push('/record/manage')
}

const goToEditPage = (id: string) => {
  router.push({ path: '/record/manage', query: { edit: id } })
}

const removeDebate = async (id: string) => {
  if (!isAdmin.value) return
  const ok = await confirmDialog({
    title: '이 토론을 삭제할까요?',
    confirmLabel: '삭제',
    danger: true,
  })
  if (!ok) return
  deletingId.value = id
  try {
    await deleteDebateItem(id)
    await loadDebates()
  } catch (error: any) {
    toastError(error?.message || '삭제 중 오류가 발생했습니다.')
  } finally {
    deletingId.value = null
  }
}
</script>

<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h1 class="page-title">토론 기록</h1>
        <p class="page-desc">예정된 토론, 지난 토론 기록과 회원 전적을 확인하세요.</p>
      </div>
      <button v-if="isAdmin" type="button" class="btn btn-primary" @click="goToCreatePage">
        <Plus :size="16" :stroke-width="1.5" aria-hidden="true" />
        토론 등록
      </button>
    </header>

    <div class="segment view-tabs" role="tablist" aria-label="보기 선택">
      <button
        type="button"
        role="tab"
        class="segment-item"
        :aria-selected="viewMode === 'debates'"
        @click="viewMode = 'debates'"
      >
        토론 목록
      </button>
      <button
        type="button"
        role="tab"
        class="segment-item"
        :aria-selected="viewMode === 'stats'"
        @click="openStats"
      >
        회원 전적
      </button>
    </div>

    <section v-if="viewMode === 'stats'">
      <div class="toolbar">
        <div class="field search-field">
          <label class="field-label" for="stats-search">회원 검색</label>
          <div class="search-wrap">
            <Search class="search-icon" :size="16" :stroke-width="1.5" aria-hidden="true" />
            <input
              id="stats-search"
              v-model="statsQuery"
              class="input"
              type="text"
              placeholder="이름, 기수, 학과"
              autocomplete="off"
            />
          </div>
        </div>
        <button type="button" class="btn" :disabled="statsLoading" @click="loadStats">
          <RefreshCw :size="16" :stroke-width="1.5" aria-hidden="true" />
          새로고침
        </button>
      </div>

      <MemberStatsTable v-if="statsSkeleton" :rows="[]" loading />

      <div v-else-if="statsError" class="card state">
        <h2 class="state-title">전적을 불러오지 못했습니다</h2>
        <p class="state-desc">{{ statsError }}</p>
        <button type="button" class="btn btn-primary" @click="loadStats">다시 불러오기</button>
      </div>

      <div v-else-if="filteredStats.length === 0" class="card state">
        <h2 class="state-title">조건에 맞는 회원이 없습니다</h2>
        <p class="state-desc">검색어를 조정해 다시 확인해보세요.</p>
      </div>

      <MemberStatsTable v-else :rows="filteredStats" :loading="false" :current-user-id="user?.id" />
    </section>

    <template v-else>
      <section class="toolbar">
        <div class="field search-field">
          <label class="field-label" for="debate-search">검색</label>
          <div class="search-wrap">
            <Search class="search-icon" :size="16" :stroke-width="1.5" aria-hidden="true" />
            <input
              id="debate-search"
              v-model="searchQuery"
              class="input"
              type="text"
              placeholder="논제, 참가자"
              autocomplete="off"
            />
          </div>
        </div>

        <div class="field">
          <span class="field-label">기간</span>
          <div
            class="segment"
            :class="{ 'scope-disabled': isSearching }"
            role="group"
            aria-label="기간"
          >
            <button
              type="button"
              class="segment-item"
              :aria-pressed="scopeFilter === 'semester' && !isSearching"
              :title="isSearching ? '검색 중에는 전체 기간에서 검색됩니다' : undefined"
              @click="scopeFilter = 'semester'"
            >
              이번 학기
            </button>
            <button
              type="button"
              class="segment-item"
              :aria-pressed="scopeFilter === 'all' || isSearching"
              @click="scopeFilter = 'all'"
            >
              전체 보기
            </button>
          </div>
        </div>

        <div class="field">
          <span class="field-label">상태</span>
          <div class="segment" role="group" aria-label="상태">
            <button
              type="button"
              class="segment-item"
              :aria-pressed="statusFilter === 'all'"
              @click="statusFilter = 'all'"
            >
              전체
            </button>
            <button
              type="button"
              class="segment-item"
              :aria-pressed="statusFilter === 'upcoming'"
              @click="statusFilter = 'upcoming'"
            >
              예정
            </button>
            <button
              type="button"
              class="segment-item"
              :aria-pressed="statusFilter === 'completed'"
              @click="statusFilter = 'completed'"
            >
              완료
            </button>
          </div>
        </div>

        <div class="field">
          <label class="field-label" for="debate-sort">정렬</label>
          <select id="debate-sort" v-model="sortBy" class="select sort-select">
            <option value="date-asc">날짜 오름차순</option>
            <option value="date-desc">날짜 내림차순</option>
          </select>
        </div>

        <div class="field">
          <span class="field-label">보기</span>
          <div class="segment" role="group" aria-label="보기 방식">
            <button
              type="button"
              class="segment-item"
              :aria-pressed="listLayout === 'card'"
              title="카드 보기"
              aria-label="카드 보기"
              @click="listLayout = 'card'"
            >
              <LayoutGrid :size="16" :stroke-width="1.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              class="segment-item"
              :aria-pressed="listLayout === 'list'"
              title="리스트 보기"
              aria-label="리스트 보기"
              @click="listLayout = 'list'"
            >
              <List :size="16" :stroke-width="1.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      <section v-if="debatesSkeleton" class="list-section" aria-busy="true">
        <div class="section-head">
          <span class="skeleton sk-line sk-title" />
        </div>
        <div class="debate-grid" :class="{ 'list-mode': listLayout === 'list' }">
          <div v-for="n in SKELETON_CARDS" :key="n" class="sk-card">
            <span class="skeleton sk-line sk-short" />
            <span class="skeleton sk-line sk-long" />
            <span class="skeleton sk-line sk-mid" />
            <span class="skeleton sk-line sk-mid" />
          </div>
        </div>
      </section>

      <div v-else-if="loadError" class="card state">
        <h2 class="state-title">토론 목록을 불러오지 못했습니다</h2>
        <p class="state-desc">{{ loadError }}</p>
        <button type="button" class="btn btn-primary" @click="loadDebates">다시 불러오기</button>
      </div>

      <div v-else-if="!hasAnyResult" class="card state">
        <h2 class="state-title">조건에 맞는 토론이 없습니다</h2>
        <p class="state-desc">검색어 또는 필터를 조정해 다시 확인해보세요.</p>
      </div>

      <template v-else>
        <section v-for="section in sections" :key="section.key" class="list-section">
          <div class="section-head">
            <h2 class="section-title">{{ section.title }}</h2>
            <span class="section-count num">{{ section.items.length }}건</span>
          </div>
          <div
            v-if="section.items.length > 0"
            class="debate-grid"
            :class="{ 'list-mode': listLayout === 'list' }"
          >
            <DebateCard
              v-for="debate in section.items"
              :key="debate.id"
              :debate="debate"
              :layout="listLayout"
              :is-admin="isAdmin"
              :deleting="deletingId === debate.id"
              @edit="goToEditPage"
              @remove="removeDebate"
            />
          </div>
          <p v-else class="notice">{{ section.emptyText }}</p>
        </section>
      </template>
    </template>
  </div>
</template>

<style scoped>
.view-tabs {
  margin-bottom: var(--sp-4);
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: var(--sp-3) var(--sp-4);
  margin-bottom: var(--sp-6);
}

.search-field {
  flex: 1;
  min-width: 240px;
}

.search-wrap {
  position: relative;
}

.search-icon {
  position: absolute;
  top: 50%;
  left: var(--sp-3);
  transform: translateY(-50%);
  color: var(--text-3);
  pointer-events: none;
}

.search-wrap .input {
  padding-left: 36px;
}

.toolbar .segment {
  height: 40px;
  align-self: flex-start;
}

.toolbar .segment-item {
  height: 36px;
}

/* 검색 중에는 학기 필터가 무시되고 전체 기간에서 검색됨을 표시 */
.segment.scope-disabled {
  opacity: 0.6;
}

.sort-select {
  width: auto;
}

.state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--sp-2);
  padding: var(--sp-10) var(--sp-4);
  text-align: center;
}

.state-title {
  font-size: var(--fs-lg);
}

.state-desc {
  color: var(--text-2);
  font-size: 14px;
}

.state .btn {
  margin-top: var(--sp-2);
}

.list-section {
  margin-bottom: var(--sp-8);
}

.section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: var(--sp-3);
}

.section-count {
  color: var(--text-3);
  font-size: var(--fs-sm);
}

.debate-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  align-content: start;
  gap: var(--sp-3);
  height: 480px;
  /* auto 대신 scroll: 모드 전환 시 스크롤바 유무로 내부 가로폭이 변하지 않도록 트랙을 항상 확보 */
  overflow-y: scroll;
}

.debate-grid.list-mode {
  grid-template-columns: 1fr;
  gap: var(--sp-2);
}

.sk-card {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
  padding: var(--sp-5);
  border: 1px solid var(--line);
  border-radius: var(--r-lg);
  background: var(--surface);
}

.list-mode .sk-card {
  flex-direction: row;
  align-items: center;
  gap: var(--sp-4);
  padding: var(--sp-4);
  border-radius: var(--r-md);
}

.sk-line {
  display: block;
  height: 12px;
}

.sk-title {
  width: 96px;
  height: 20px;
}

.sk-short {
  width: 96px;
}

.sk-long {
  width: 80%;
  height: 16px;
}

.sk-mid {
  width: 60%;
}

.list-mode .sk-long {
  width: 40%;
}

.list-mode .sk-mid {
  width: 20%;
}

@media (max-width: 1024px) {
  .debate-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 768px) {
  .toolbar {
    flex-direction: column;
    align-items: stretch;
  }

  .search-field {
    min-width: 0;
  }

  .sort-select {
    width: 100%;
  }

  .debate-grid {
    grid-template-columns: 1fr;
  }

  .list-mode .sk-card {
    flex-direction: column;
    align-items: flex-start;
  }

  .list-mode .sk-long,
  .list-mode .sk-mid {
    width: 70%;
  }
}
</style>
