<script setup lang="ts">
import type { MemberStatsRow } from '@/lib/members'

const SKELETON_ROWS = 8

defineProps<{
  rows: MemberStatsRow[]
  loading: boolean
  currentUserId?: string | null
}>()

const hasDecided = (row: MemberStatsRow): boolean => row.wins + row.losses > 0

const winRatePercent = (row: MemberStatsRow): number =>
  hasDecided(row) ? Math.round(row.win_rate * 100) : 0

const winRateLabel = (row: MemberStatsRow): string =>
  hasDecided(row) ? `${winRatePercent(row)}%` : '-'
</script>

<template>
  <div class="card stats-card" :aria-busy="loading">
    <table class="table stats-table">
      <thead>
        <tr>
          <th class="col-rank">순위</th>
          <th>이름</th>
          <th>기수</th>
          <th class="col-num">승</th>
          <th class="col-num">패</th>
          <th class="col-rate">승률</th>
          <th class="col-num">참여</th>
        </tr>
      </thead>
      <tbody v-if="loading">
        <tr v-for="n in SKELETON_ROWS" :key="n">
          <td class="col-rank"><span class="skeleton sk sk-xs" /></td>
          <td><span class="skeleton sk sk-name" /></td>
          <td><span class="skeleton sk sk-sm" /></td>
          <td class="col-num"><span class="skeleton sk sk-xs" /></td>
          <td class="col-num"><span class="skeleton sk sk-xs" /></td>
          <td class="col-rate"><span class="skeleton sk sk-rate" /></td>
          <td class="col-num"><span class="skeleton sk sk-xs" /></td>
        </tr>
      </tbody>
      <tbody v-else>
        <tr
          v-for="(row, index) in rows"
          :key="row.user_id"
          :class="{ mine: !!currentUserId && row.user_id === currentUserId }"
        >
          <td class="col-rank num">{{ index + 1 }}</td>
          <td class="col-name">
            <span class="member-name">{{ row.name }}</span>
            <span v-if="!!currentUserId && row.user_id === currentUserId" class="chip chip-accent">
              나
            </span>
            <span v-if="row.major" class="member-major">{{ row.major }}</span>
          </td>
          <td class="col-gen">{{ row.generation || '-' }}</td>
          <td class="col-num num wins">{{ row.wins }}</td>
          <td class="col-num num losses">{{ row.losses }}</td>
          <td class="col-rate">
            <span class="rate">
              <span class="rate-value num">{{ winRateLabel(row) }}</span>
              <span class="rate-track" aria-hidden="true">
                <span class="rate-fill" :style="{ width: `${winRatePercent(row)}%` }" />
              </span>
            </span>
          </td>
          <td class="col-num num total">{{ row.total }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.stats-card {
  padding: var(--sp-2) var(--sp-3);
  overflow-x: auto;
}

.stats-table td,
.stats-table th {
  white-space: nowrap;
}

.col-rank {
  width: 56px;
  color: var(--text-3);
}

.stats-table th.col-num,
.stats-table td.col-num {
  width: 64px;
  text-align: right;
}

.col-rate {
  width: 180px;
}

.member-name {
  font-weight: 500;
}

.col-name .chip {
  margin-left: var(--sp-2);
  height: 20px;
}

.member-major {
  margin-left: var(--sp-2);
  color: var(--text-3);
  font-size: var(--fs-xs);
}

.stats-table td.col-gen,
.stats-table td.losses,
.stats-table td.total {
  color: var(--text-2);
}

.wins {
  font-weight: 700;
}

.rate {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
}

.rate-value {
  width: 40px;
  text-align: right;
}

.rate-track {
  flex: 1;
  min-width: 64px;
  height: 4px;
  border-radius: 2px;
  background: var(--raised);
  overflow: hidden;
}

.rate-fill {
  display: block;
  height: 100%;
  border-radius: 2px;
  background: var(--text-3);
}

/* 액센트는 로그인한 본인 행 하나에만 */
.mine .member-name,
.mine .rate-value {
  color: var(--accent-ink);
  font-weight: 700;
}

.mine .rate-fill {
  background: var(--accent);
}

.sk {
  display: inline-block;
  height: 12px;
  vertical-align: middle;
}

.sk-xs {
  width: 20px;
}

.sk-sm {
  width: 40px;
}

.sk-name {
  width: 120px;
}

.sk-rate {
  width: 140px;
}

@media (max-width: 768px) {
  .stats-card {
    padding: var(--sp-1) var(--sp-2);
  }

  .col-rate {
    width: auto;
  }

  .rate-track,
  .member-major {
    display: none;
  }

  .stats-table th.col-num,
  .stats-table td.col-num {
    width: auto;
  }

  .sk-name {
    width: 64px;
  }

  .sk-rate {
    width: 32px;
  }
}
</style>
