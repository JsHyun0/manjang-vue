<template>
  <div class="page mypage">
    <header class="page-head">
      <div>
        <h1 class="page-title">마이페이지</h1>
        <p class="page-desc">내 정보와 토론 전적을 확인합니다.</p>
      </div>
    </header>

    <section class="card profile">
      <div class="profile-main">
        <div class="avatar" aria-hidden="true">{{ userName.slice(0, 1) || '?' }}</div>
        <div class="profile-info">
          <h2 class="profile-name">
            {{ userName }}
            <span v-if="isAdmin" class="chip chip-accent">관리자</span>
          </h2>
          <p class="profile-line num">{{ profileLine }}</p>
        </div>
      </div>
      <router-link to="/change-password" class="btn">비밀번호 변경</router-link>
    </section>

    <section class="card record" aria-label="토론 전적">
      <dl class="record-figures" :aria-busy="loading">
        <div class="figure">
          <dt>승</dt>
          <dd v-if="loading"><span class="skeleton sk-figure" /></dd>
          <dd v-else class="num">{{ winCount }}</dd>
        </div>
        <div class="figure">
          <dt>패</dt>
          <dd v-if="loading"><span class="skeleton sk-figure" /></dd>
          <dd v-else class="num">{{ lossCount }}</dd>
        </div>
        <div class="figure figure-key">
          <dt>승률</dt>
          <dd v-if="loading"><span class="skeleton sk-figure" /></dd>
          <dd v-else class="num">{{ winRateLabel }}</dd>
        </div>
      </dl>
      <p class="record-note">
        참여 토론 <span class="num">{{ loading ? '–' : myDebates.length }}</span
        >건 · 승률은 결과가 기록된 토론만 계산합니다.
      </p>
    </section>

    <section class="card debates">
      <div class="debates-head">
        <h2 class="section-title">내 토론 목록</h2>
        <span v-if="!loading" class="debates-count num">{{ myDebates.length }}건</span>
      </div>

      <ul v-if="loading" class="debate-list" aria-busy="true">
        <li v-for="n in 4" :key="n" class="debate-row">
          <div class="row-main">
            <span class="skeleton sk-chip" />
            <span class="skeleton sk-chip" />
            <span class="skeleton sk-topic" />
          </div>
          <span class="skeleton sk-meta" />
        </li>
      </ul>
      <p v-else-if="loadError" class="notice notice-error" role="alert">{{ loadError }}</p>
      <p v-else-if="myDebates.length === 0" class="empty">
        아직 참여한 토론이 없습니다. 토론에 참여하면 이곳에 기록이 쌓입니다.
      </p>

      <ul v-else class="debate-list">
        <li v-for="debate in myDebates" :key="debate.debate_id" class="debate-row">
          <div class="row-main">
            <span class="chip result-chip" :class="resultChipClass(debate.result)">
              {{ resultLabel(debate.result) }}
            </span>
            <span class="chip" :class="debate.side === 'pro' ? 'chip-pro' : 'chip-con'">
              {{ debate.side === 'pro' ? '찬성' : '반대' }}
            </span>
            <span class="topic">{{ debate.topic }}</span>
          </div>
          <div class="row-meta">
            <span>{{ debate.debate_type }}</span>
            <time class="num" :datetime="debate.date">{{ formatDate(debate.date) }}</time>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuth } from '@/lib/auth'
import { fetchMyDebates, type MyDebate } from '@/lib/members'

const router = useRouter()
const { isLoggedIn, isAdmin, userName, userStudentId, userMajor } = useAuth()

const myDebates = ref<MyDebate[]>([])
const loading = ref(true)
const loadError = ref('')

const profileLine = computed(() => {
  const parts = [userStudentId.value, userMajor.value].filter((v) => !!v?.trim())
  return parts.length > 0 ? parts.join(' · ') : '프로필 정보 미입력'
})

const winCount = computed(() => myDebates.value.filter((d) => d.result === 'win').length)
const lossCount = computed(() => myDebates.value.filter((d) => d.result === 'loss').length)

const winRateLabel = computed(() => {
  const decided = winCount.value + lossCount.value
  if (decided === 0) return '-'
  return `${Math.round((winCount.value / decided) * 100)}%`
})

const resultChipClass = (result: MyDebate['result']): string => {
  if (result === 'win') return 'chip-positive'
  if (result === 'loss') return 'chip-negative'
  return ''
}

const resultLabel = (result: MyDebate['result']): string => {
  if (result === 'win') return '승'
  if (result === 'loss') return '패'
  return '대기'
}

const formatDate = (ymd: string): string => {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Intl.DateTimeFormat('ko-KR', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(new Date(y, m - 1, d))
}

onMounted(async () => {
  if (!isLoggedIn.value) {
    router.replace('/login')
    return
  }
  try {
    myDebates.value = await fetchMyDebates()
  } catch (error: any) {
    loadError.value = error?.message || '토론 목록 조회에 실패했습니다.'
  } finally {
    loading.value = false
  }
})
</script>

<style scoped>
.mypage {
  max-width: 880px;
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
}

.mypage .page-head {
  margin-bottom: var(--sp-2);
}

.profile {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--sp-4);
  flex-wrap: wrap;
}

.profile-main {
  display: flex;
  align-items: center;
  gap: var(--sp-4);
  min-width: 0;
}

.avatar {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  background: var(--raised);
  color: var(--text-2);
  font-weight: 700;
  font-size: var(--fs-lg);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.profile-name {
  font-size: var(--fs-lg);
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  flex-wrap: wrap;
}

.profile-line {
  color: var(--text-2);
  font-size: var(--fs-sm);
}

/* 전적: 이 페이지에서 가장 먼저 읽혀야 하는 숫자 */
.record-figures {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.figure {
  padding: 0 var(--sp-6);
  border-left: 1px solid var(--line);
}

.figure:first-child {
  padding-left: 0;
  border-left: 0;
}

.figure dt {
  font-size: var(--fs-sm);
  font-weight: 500;
  color: var(--text-2);
}

.figure dd {
  margin-top: var(--sp-1);
  font-size: clamp(32px, 9vw, 48px);
  font-weight: 700;
  line-height: 1.1;
  letter-spacing: -0.02em;
  color: var(--text);
}

.figure-key dd {
  color: var(--accent);
}

.sk-figure {
  display: block;
  width: 64px;
  max-width: 100%;
  height: 1.1em;
}

.record-note {
  margin-top: var(--sp-4);
  font-size: var(--fs-sm);
  color: var(--text-3);
}

.debates-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: var(--sp-3);
  margin-bottom: var(--sp-2);
}

.debates-count {
  color: var(--text-3);
  font-size: var(--fs-sm);
}

.debate-list {
  list-style: none;
  padding: 0;
}

.debate-row {
  padding: var(--sp-3) 0;
  border-bottom: 1px solid var(--line);
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--sp-2) var(--sp-4);
  flex-wrap: wrap;
}

.debate-row:last-child {
  border-bottom: 0;
  padding-bottom: 0;
}

.row-main {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  min-width: 0;
  flex: 1 1 240px;
}

.row-main .chip {
  flex-shrink: 0;
}

.result-chip {
  min-width: 40px;
  justify-content: center;
}

.topic {
  font-size: 14px;
  font-weight: 500;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.row-meta {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  color: var(--text-3);
  font-size: var(--fs-sm);
  flex-shrink: 0;
}

.sk-chip {
  width: 40px;
  height: 24px;
  flex-shrink: 0;
}

.sk-topic {
  width: min(260px, 60%);
  height: 16px;
}

.sk-meta {
  width: 120px;
  height: 16px;
}

@media (max-width: 768px) {
  .figure {
    padding: 0 var(--sp-3);
  }

  .topic {
    white-space: normal;
  }
}
</style>
