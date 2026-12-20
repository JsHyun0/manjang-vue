<script setup lang="ts">
import { LayoutGrid, List } from 'lucide-vue-next'
import type { DebateAdminItem, DebateSide } from '@/lib/debates'
import type { DebateListLayout } from '@/lib/listLayout'

/**
 * 관리자용 토론 목록. 카드/리스트 보기 전환과 수정·삭제 버튼을 가진다.
 * 불러오는 중에 이전 목록이 있으면 그대로 두고, 처음일 때만 스켈레톤을 보여준다.
 */
defineProps<{
  debates: DebateAdminItem[]
  loading: boolean
  error: string
}>()

const layout = defineModel<DebateListLayout>('layout', { required: true })

const emit = defineEmits<{
  edit: [debate: DebateAdminItem]
  remove: [id: string]
}>()

const PREVIEW_COUNT = 4
const SKELETON_COUNT = 6

const sides: Array<{ key: DebateSide; label: string; chip: string }> = [
  { key: 'pro', label: '찬성', chip: 'chip-pro' },
  { key: 'con', label: '반대', chip: 'chip-con' },
]

const today = new Date()
today.setHours(0, 0, 0, 0)

const parseYmd = (ymd: string): Date => {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(y, m - 1, d)
}

const isUpcoming = (ymd: string): boolean => parseYmd(ymd) >= today

const dateFormatter = new Intl.DateTimeFormat('ko-KR', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  weekday: 'short',
})

const formatDate = (ymd: string): string => dateFormatter.format(parseYmd(ymd))

const previewNames = (debate: DebateAdminItem, side: DebateSide): string[] => {
  const names = debate.participantsBySide[side]
  if (names.length === 0) return ['미정']
  return names.slice(0, PREVIEW_COUNT)
}

const overflowCount = (debate: DebateAdminItem, side: DebateSide): number =>
  Math.max(0, debate.participantsBySide[side].length - PREVIEW_COUNT)
</script>

<template>
  <section class="card debate-list">
    <div class="list-head">
      <h2 class="section-title">토론 목록</h2>
      <div class="list-tools">
        <span class="list-count num">{{ debates.length }}건</span>
        <div class="segment" role="group" aria-label="목록 보기 방식">
          <button
            type="button"
            class="segment-item"
            title="카드 보기"
            aria-label="카드 보기"
            :aria-pressed="layout === 'card'"
            @click="layout = 'card'"
          >
            <LayoutGrid :size="16" :stroke-width="1.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            class="segment-item"
            title="리스트 보기"
            aria-label="리스트 보기"
            :aria-pressed="layout === 'list'"
            @click="layout = 'list'"
          >
            <List :size="16" :stroke-width="1.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>

    <div
      v-if="loading && debates.length === 0"
      class="items"
      :class="{ 'list-mode': layout === 'list' }"
      aria-busy="true"
    >
      <span class="sr-only">토론 목록을 불러오고 있습니다.</span>
      <div v-for="n in SKELETON_COUNT" :key="n" class="item item-skeleton">
        <span class="skeleton sk-chips" />
        <span class="skeleton sk-title" />
        <span class="skeleton sk-line" />
        <span class="skeleton sk-line sk-short" />
      </div>
    </div>

    <p v-else-if="error" class="notice notice-error" role="alert">{{ error }}</p>
    <p v-else-if="debates.length === 0" class="empty">등록된 토론이 없습니다.</p>

    <div v-else class="items" :class="{ 'list-mode': layout === 'list' }" :aria-busy="loading">
      <article v-for="debate in debates" :key="debate.id" class="item">
        <div class="item-head">
          <div class="item-chips">
            <span class="chip">{{ debate.debateType }}</span>
            <span v-if="isUpcoming(debate.date)" class="chip chip-accent">예정</span>
            <span v-else class="chip">완료</span>
            <span v-if="debate.winnerSide === 'pro'" class="chip chip-pro">찬성 승</span>
            <span v-else-if="debate.winnerSide === 'con'" class="chip chip-con">반대 승</span>
          </div>
          <time class="item-date num" :datetime="debate.date">{{ formatDate(debate.date) }}</time>
        </div>

        <h3 class="item-topic">{{ debate.topic }}</h3>
        <p class="item-meta num">참가자 {{ debate.participants.length }}명</p>

        <div class="item-sides">
          <div v-for="side in sides" :key="side.key" class="side-row">
            <span class="chip" :class="side.chip">{{ side.label }}</span>
            <div class="side-names">
              <span
                v-for="name in previewNames(debate, side.key)"
                :key="`${debate.id}-${side.key}-${name}`"
              >
                {{ name }}
              </span>
              <span v-if="overflowCount(debate, side.key) > 0" class="side-more num">
                +{{ overflowCount(debate, side.key) }}
              </span>
            </div>
          </div>
        </div>

        <p v-if="debate.notes" class="item-notes">{{ debate.notes }}</p>

        <div class="item-actions">
          <button type="button" class="btn btn-sm" @click="emit('edit', debate)">수정</button>
          <button type="button" class="btn btn-sm btn-danger" @click="emit('remove', debate.id)">
            삭제
          </button>
        </div>
      </article>
    </div>
  </section>
</template>

<style scoped>
.list-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-3);
  margin-bottom: var(--sp-4);
}

.list-tools {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
}

.list-count {
  font-size: var(--fs-sm);
  color: var(--text-3);
}

.items {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  align-content: start;
  gap: var(--sp-3);
  height: 460px;
  /* auto 대신 scroll: 모드 전환 시 스크롤바 유무로 내부 가로폭이 변하지 않도록 트랙을 항상 확보 */
  overflow-y: scroll;
}

.items.list-mode {
  grid-template-columns: 1fr;
  gap: var(--sp-2);
}

.item {
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: var(--sp-4);
  border: 1px solid var(--line);
  border-radius: var(--r-lg);
  background: var(--surface);
}

.item-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--sp-2);
}

.item-chips {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--sp-1);
}

.item-date {
  font-size: var(--fs-xs);
  color: var(--text-3);
}

.item-topic {
  margin-top: var(--sp-3);
  font-size: 16px;
  line-height: 1.45;
}

.item-meta {
  margin-top: var(--sp-1);
  font-size: var(--fs-sm);
  color: var(--text-3);
}

.item-sides {
  display: grid;
  gap: var(--sp-2);
  margin-top: var(--sp-3);
}

.side-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: var(--sp-2);
}

.side-names {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-1) var(--sp-2);
  font-size: var(--fs-sm);
  color: var(--text-2);
}

.side-more {
  color: var(--text-3);
}

.item-notes {
  margin-top: var(--sp-3);
  font-size: var(--fs-sm);
  color: var(--text-2);
  white-space: pre-wrap;
}

.item-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--sp-2);
  margin-top: auto;
  padding-top: var(--sp-4);
}

/* 리스트 보기: 한 줄에 정보 / 진영 / 버튼 */
.list-mode .item {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr) auto;
  grid-template-areas:
    'head preview actions'
    'topic preview actions'
    'meta preview actions'
    'notes preview actions';
  column-gap: var(--sp-4);
  row-gap: var(--sp-1);
  padding: var(--sp-3) var(--sp-4);
  border-radius: var(--r-md);
}

.list-mode .item-head {
  grid-area: head;
  justify-content: flex-start;
  gap: var(--sp-3);
}

.list-mode .item-topic {
  grid-area: topic;
  margin-top: var(--sp-1);
  font-size: var(--fs-md);
}

.list-mode .item-meta {
  grid-area: meta;
  margin-top: 0;
}

.list-mode .item-sides {
  grid-area: preview;
  align-self: center;
  /* 찬성/반대 블록을 절반씩 고정 배치: 인원수와 무관하게 시작 위치 유지 */
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: center;
  gap: var(--sp-1) var(--sp-4);
  margin-top: 0;
}

.list-mode .item-notes {
  grid-area: notes;
  margin-top: 0;
}

.list-mode .item-actions {
  grid-area: actions;
  align-self: center;
  margin-top: 0;
  padding-top: 0;
}

/* 스켈레톤 */
.item-skeleton,
.list-mode .item-skeleton {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
}

.item-skeleton .skeleton {
  display: block;
  height: 16px;
}

.item-skeleton .sk-chips {
  width: 96px;
  height: 24px;
}

.item-skeleton .sk-title {
  width: 80%;
  height: 20px;
}

.item-skeleton .sk-short {
  width: 48%;
}

.list-mode .item-skeleton .sk-line {
  display: none;
}

@media (max-width: 1024px) {
  .items {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 768px) {
  .items {
    grid-template-columns: 1fr;
  }

  .list-mode .item {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas:
      'head'
      'topic'
      'meta'
      'preview'
      'notes'
      'actions';
    row-gap: var(--sp-2);
    padding: var(--sp-4);
  }

  .list-mode .item-actions {
    justify-content: flex-end;
  }
}
</style>
