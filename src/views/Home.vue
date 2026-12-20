<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ArrowRight } from 'lucide-vue-next'
import logoImage from '@/assets/logo-440.jpg'
import naverCafeLogo from '@/assets/naver_cafe.webp'
import { useAuth } from '@/lib/auth'
import { listDebateItems, type DebateListItem } from '@/lib/debates'
import { listReservationsByDate, type ReservationSlot } from '@/lib/reservation'

const { isLoggedIn, isAdmin, userName, user } = useAuth()

type TodayBooking = {
  id: string
  start: string
  end: string
  label: string
  mine: boolean
}

const RECENT_DEBATE_COUNT = 4

const pad = (value: number) => value.toString().padStart(2, '0')
const now = new Date()
const todayKey = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
const todayLabel = new Intl.DateTimeFormat('ko-KR', {
  month: 'long',
  day: 'numeric',
  weekday: 'long',
}).format(now)

const slots = ref<ReservationSlot[]>([])
const slotsLoading = ref(true)
const debates = ref<DebateListItem[]>([])
const debatesLoading = ref(true)

const addHalfHour = (time: string): string => {
  const [hour, minute] = time.split(':').map(Number)
  const total = hour * 60 + minute + 30
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`
}

// 30분 단위 슬롯을 예약 한 건(시작~끝)으로 다시 묶는다
const todayBookings = computed<TodayBooking[]>(() => {
  const byId = new Map<string, ReservationSlot[]>()
  for (const slot of slots.value) {
    const group = byId.get(slot.id)
    if (group) group.push(slot)
    else byId.set(slot.id, [slot])
  }
  return Array.from(byId.entries())
    .map(([id, group]) => {
      const times = group.map((slot) => slot.timeSlot).sort()
      const first = group[0]
      return {
        id,
        start: times[0],
        end: addHalfHour(times[times.length - 1]),
        label: first.title ? `${first.title} · ${first.name}` : first.name,
        mine: !!user.value && first.reservedBy === user.value.id,
      }
    })
    .sort((a, b) => a.start.localeCompare(b.start))
})

const recentDebates = computed(() =>
  [...debates.value].sort((a, b) => b.date.localeCompare(a.date)).slice(0, RECENT_DEBATE_COUNT),
)

const formatDebateDate = (date: string) => date.slice(5).replace('-', '.')

onMounted(async () => {
  const loadSlots = listReservationsByDate(todayKey)
    .then((result) => (slots.value = result))
    .catch(() => (slots.value = []))
    .finally(() => (slotsLoading.value = false))
  const loadDebates = listDebateItems()
    .then((result) => (debates.value = result))
    .catch(() => (debates.value = []))
    .finally(() => (debatesLoading.value = false))
  await Promise.all([loadSlots, loadDebates])
})
</script>

<template>
  <div class="page home">
    <section v-if="!isLoggedIn" class="intro">
      <div class="intro-text">
        <h1 class="intro-title">토론으로 닿는<br />만장일치의 순간</h1>
        <p class="intro-sub">
          숭실대학교 토론동아리 만장일치의 타이머, 회의실 예약, 토론 기록을 한곳에 모았습니다.
        </p>
        <div class="intro-actions">
          <router-link to="/login" class="btn btn-primary btn-lg">로그인</router-link>
          <router-link to="/timer" class="btn btn-lg">타이머 열기</router-link>
        </div>
        <p class="intro-hint">부원 계정은 이름과 학번으로 미리 등록되어 있습니다.</p>
      </div>
      <img class="intro-logo" :src="logoImage" alt="숭실대학교 토론동아리 만장일치" />
    </section>

    <header v-else class="page-head">
      <div>
        <h1 class="page-title">{{ todayLabel }}</h1>
        <p class="page-desc">{{ userName }}님의 만장일치</p>
      </div>
      <div class="head-actions">
        <router-link to="/reservation" class="btn btn-primary">회의실 예약</router-link>
        <router-link to="/timer" class="btn">타이머 열기</router-link>
      </div>
    </header>

    <div class="panels">
      <section class="card panel">
        <div class="panel-head">
          <h2 class="section-title">오늘 회의실</h2>
          <router-link to="/reservation" class="panel-link">
            예약 현황 <ArrowRight :size="16" :stroke-width="1.5" aria-hidden="true" />
          </router-link>
        </div>

        <ul v-if="slotsLoading" class="rows" aria-busy="true">
          <li v-for="n in 3" :key="n" class="row">
            <span class="skeleton sk-time" />
            <span class="skeleton sk-text" />
          </li>
        </ul>
        <ul v-else-if="todayBookings.length" class="rows">
          <li v-for="booking in todayBookings" :key="booking.id" class="row">
            <span class="row-time num">{{ booking.start }}–{{ booking.end }}</span>
            <span class="row-main">{{ booking.label }}</span>
            <span v-if="booking.mine" class="chip chip-accent">내 예약</span>
          </li>
        </ul>
        <p v-else class="panel-empty">오늘 잡힌 예약이 없습니다.</p>
      </section>

      <section class="card panel">
        <div class="panel-head">
          <h2 class="section-title">최근 토론</h2>
          <router-link to="/record" class="panel-link">
            전체 목록 <ArrowRight :size="16" :stroke-width="1.5" aria-hidden="true" />
          </router-link>
        </div>

        <ul v-if="debatesLoading" class="rows" aria-busy="true">
          <li v-for="n in RECENT_DEBATE_COUNT" :key="n" class="row">
            <span class="skeleton sk-time" />
            <span class="skeleton sk-text" />
          </li>
        </ul>
        <ul v-else-if="recentDebates.length" class="rows">
          <li v-for="debate in recentDebates" :key="debate.id" class="row">
            <span class="row-time num">{{ formatDebateDate(debate.date) }}</span>
            <span class="row-main">{{ debate.topic }}</span>
            <span v-if="debate.winnerSide === 'pro'" class="chip chip-pro">찬성 승</span>
            <span v-else-if="debate.winnerSide === 'con'" class="chip chip-con">반대 승</span>
          </li>
        </ul>
        <p v-else class="panel-empty">아직 기록된 토론이 없습니다.</p>
      </section>
    </div>

    <footer class="home-foot">
      <a
        class="foot-link"
        href="https://cafe.naver.com/soongsildebate"
        target="_blank"
        rel="noopener noreferrer"
      >
        <img :src="naverCafeLogo" alt="" width="16" height="16" />
        만장일치 네이버 카페
      </a>
      <template v-if="isAdmin">
        <router-link to="/record/manage" class="foot-link">토론 관리</router-link>
        <router-link to="/admin/members" class="foot-link">회원 관리</router-link>
      </template>
    </footer>
  </div>
</template>

<style scoped>
.intro {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  gap: var(--sp-12);
  padding: var(--sp-8) 0 var(--sp-12);
}

.intro-title {
  font-size: 44px;
  line-height: 1.2;
  letter-spacing: -0.02em;
}

.intro-sub {
  max-width: 440px;
  margin-top: var(--sp-4);
  color: var(--text-2);
  font-size: 16px;
}

.intro-actions {
  display: flex;
  gap: var(--sp-2);
  margin-top: var(--sp-6);
}

.intro-hint {
  margin-top: var(--sp-3);
  color: var(--text-3);
  font-size: var(--fs-sm);
}

.intro-logo {
  width: 240px;
  height: auto;
  aspect-ratio: 440 / 407;
  mix-blend-mode: multiply;
}

.head-actions {
  display: flex;
  gap: var(--sp-2);
}

.panels {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--sp-4);
  align-items: start;
}

.panel {
  min-width: 0;
}

.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-3);
  margin-bottom: var(--sp-3);
}

.panel-link {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-1);
  color: var(--text-2);
  font-size: var(--fs-sm);
  transition: color var(--dur-fast) var(--ease);
}

.panel-link:hover {
  color: var(--accent-ink);
}

.rows {
  list-style: none;
  padding: 0;
}

.row {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  min-height: 44px;
  border-top: 1px solid var(--line);
}

.row-time {
  flex: 0 0 96px;
  color: var(--text-2);
  font-size: var(--fs-sm);
}

.row-main {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 14px;
}

.sk-time {
  flex: 0 0 72px;
  height: 12px;
}

.sk-text {
  flex: 1;
  height: 12px;
  max-width: 220px;
}

.panel-empty {
  padding: var(--sp-4) 0 var(--sp-1);
  border-top: 1px solid var(--line);
  color: var(--text-3);
  font-size: 14px;
}

.home-foot {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-5);
  margin-top: var(--sp-8);
}

.foot-link {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
  color: var(--text-2);
  font-size: var(--fs-sm);
  transition: color var(--dur-fast) var(--ease);
}

.foot-link:hover {
  color: var(--text);
}

.foot-link img {
  border-radius: 4px;
}

@media (max-width: 768px) {
  .intro {
    grid-template-columns: 1fr;
    gap: var(--sp-6);
    padding: var(--sp-2) 0 var(--sp-8);
  }

  .intro-title {
    font-size: 32px;
  }

  .intro-logo {
    width: 144px;
    order: -1;
  }

  .intro-actions,
  .head-actions {
    width: 100%;
  }

  .intro-actions .btn,
  .head-actions .btn {
    flex: 1;
  }

  .panels {
    grid-template-columns: 1fr;
  }

  .row-time {
    flex-basis: 88px;
  }
}
</style>
