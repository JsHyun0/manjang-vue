<script setup lang="ts">
import { computed } from 'vue'
import { ExternalLink } from 'lucide-vue-next'
import type { DebateSide } from '@/lib/debates'
import type { DebateListLayout } from '@/lib/listLayout'
import { parseYmd, startOfToday, type DebateListVM } from '@/lib/useDebateFilters'

const PREVIEW_COUNT = 4

const props = defineProps<{
  debate: DebateListVM
  layout: DebateListLayout
  isAdmin: boolean
  deleting: boolean
}>()

const emit = defineEmits<{
  edit: [id: string]
  remove: [id: string]
}>()

const SIDES: { key: DebateSide; label: string; chip: string }[] = [
  { key: 'pro', label: '찬성', chip: 'chip-pro' },
  { key: 'con', label: '반대', chip: 'chip-con' },
]

const sides = computed(() =>
  SIDES.map((side) => {
    const names = props.debate.participantsBySide[side.key]
    return {
      ...side,
      won: props.debate.winnerSide === side.key,
      names: names.length > 0 ? names.slice(0, PREVIEW_COUNT) : [],
      overflow: Math.max(0, names.length - PREVIEW_COUNT),
    }
  }),
)

const dateLabel = computed(() =>
  new Intl.DateTimeFormat('ko-KR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'short',
  }).format(parseYmd(props.debate.date)),
)

const distanceLabel = computed(() => {
  const diffMs = parseYmd(props.debate.date).getTime() - startOfToday().getTime()
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24))
  if (diffDays === 0) return '오늘'
  if (diffDays > 0) return `D-${diffDays}`
  return `${Math.abs(diffDays)}일 전`
})
</script>

<template>
  <article class="debate-card" :class="{ 'is-list': layout === 'list' }">
    <div class="card-top">
      <div class="card-badges">
        <span class="chip" :class="{ 'chip-accent': debate.status === 'upcoming' }">
          {{ debate.status === 'upcoming' ? '예정' : '완료' }}
        </span>
        <span class="chip">{{ debate.debateType }}</span>
      </div>
      <time class="card-date num" :datetime="debate.date">{{ dateLabel }}</time>
    </div>

    <div class="card-main">
      <h3 class="card-topic">{{ debate.topic }}</h3>
      <p v-if="debate.status === 'upcoming'" class="card-meta num">{{ distanceLabel }}</p>
    </div>

    <dl class="sides">
      <div v-for="side in sides" :key="side.key" class="side-row">
        <dt class="chip side-chip" :class="[side.chip, { won: side.won }]">
          {{ side.won ? `${side.label} 승` : side.label }}
        </dt>
        <dd class="side-names">
          <template v-if="side.names.length > 0">
            <span v-for="(name, i) in side.names" :key="i">{{ name }}</span>
            <span v-if="side.overflow > 0" class="side-more num">+{{ side.overflow }}</span>
          </template>
          <span v-else class="side-more">미정</span>
        </dd>
      </div>
    </dl>

    <div v-if="debate.videoUrl || isAdmin" class="card-footer">
      <a
        v-if="debate.videoUrl"
        class="btn btn-sm btn-icon"
        :href="debate.videoUrl"
        target="_blank"
        rel="noopener noreferrer"
        title="토론 영상 열기"
        aria-label="토론 영상 열기"
      >
        <ExternalLink :size="16" :stroke-width="1.5" aria-hidden="true" />
      </a>

      <div v-if="isAdmin" class="card-actions">
        <button type="button" class="btn btn-sm btn-ghost" @click="emit('edit', debate.id)">
          수정
        </button>
        <button
          type="button"
          class="btn btn-sm btn-danger"
          :disabled="deleting"
          @click="emit('remove', debate.id)"
        >
          {{ deleting ? '삭제 중' : '삭제' }}
        </button>
      </div>
    </div>
  </article>
</template>

<style scoped>
.debate-card {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
  min-width: 0;
  padding: var(--sp-5);
  border: 1px solid var(--line);
  border-radius: var(--r-lg);
  background: var(--surface);
}

.card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-2);
}

.card-badges {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--sp-1);
}

.card-date {
  flex-shrink: 0;
  color: var(--text-3);
  font-size: var(--fs-xs);
  white-space: nowrap;
}

.card-main {
  display: flex;
  flex-direction: column;
  gap: var(--sp-1);
  min-width: 0;
}

.card-topic {
  color: var(--text);
  font-size: var(--fs-md);
  line-height: 1.4;
}

.card-meta {
  color: var(--text-2);
  font-size: var(--fs-sm);
}

/* 찬성/반대: 같은 자리, 같은 폭의 칩으로 맞춰 이름이 한 줄에서 시작한다 */
.sides {
  display: grid;
  gap: var(--sp-2);
}

.side-row {
  display: flex;
  align-items: flex-start;
  gap: var(--sp-2);
  min-width: 0;
}

.side-chip {
  flex-shrink: 0;
  justify-content: center;
  min-width: 52px;
}

.side-chip.won {
  font-weight: 700;
}

.side-names {
  display: flex;
  flex-wrap: wrap;
  gap: 0 var(--sp-2);
  min-width: 0;
  color: var(--text);
  font-size: var(--fs-sm);
  line-height: 24px;
}

.side-more {
  color: var(--text-3);
}

.card-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-2);
  margin-top: auto;
  padding-top: var(--sp-3);
  border-top: 1px solid var(--line);
}

.card-actions {
  display: flex;
  gap: var(--sp-2);
  margin-left: auto;
}

/* 리스트 보기: 한 줄에 논제 · 참가자 · 동작 */
.debate-card.is-list {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr) auto;
  grid-template-areas:
    'top sides footer'
    'main sides footer';
  column-gap: var(--sp-4);
  row-gap: var(--sp-1);
  padding: var(--sp-3) var(--sp-4);
  border-radius: var(--r-md);
}

.is-list .card-top {
  grid-area: top;
  justify-content: flex-start;
  gap: var(--sp-3);
}

.is-list .card-main {
  grid-area: main;
  flex-direction: row;
  align-items: baseline;
  gap: var(--sp-2);
}

.is-list .card-topic {
  font-size: 14px;
}

.is-list .card-meta {
  flex-shrink: 0;
  font-size: var(--fs-xs);
}

.is-list .sides {
  grid-area: sides;
  align-self: center;
  /* 찬성/반대 블록을 절반씩 고정 배치: 인원수와 무관하게 시작 위치 유지 */
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--sp-1) var(--sp-4);
}

.is-list .card-footer {
  grid-area: footer;
  align-self: center;
  margin: 0;
  padding: 0;
  border-top: 0;
}

@media (max-width: 768px) {
  .debate-card {
    padding: var(--sp-4);
  }

  .debate-card.is-list {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas:
      'top'
      'main'
      'sides'
      'footer';
    row-gap: var(--sp-2);
    padding: var(--sp-4);
  }

  .is-list .sides {
    grid-template-columns: minmax(0, 1fr);
  }

  .is-list .card-footer {
    padding-top: var(--sp-2);
    border-top: 1px solid var(--line);
  }
}
</style>
