<template>
  <div class="page members-page">
    <section v-if="!isAuthReady" class="card state" aria-busy="true">
      <h1 class="section-title">권한 확인 중</h1>
      <p>잠시만 기다려주세요.</p>
    </section>

    <section v-else-if="!isAdmin" class="card state">
      <h1 class="section-title">접근 권한이 없습니다</h1>
      <p>관리자 계정으로 로그인한 경우에만 회원 관리 페이지를 사용할 수 있습니다.</p>
      <router-link class="btn" to="/home">홈으로 이동</router-link>
    </section>

    <template v-else>
      <header class="page-head">
        <div>
          <h1 class="page-title">회원 관리</h1>
          <p class="page-desc">
            멤버 시트 동기화로 회원을 등록하고 갱신합니다. 매 학기 초(3월·9월 말)에 한 번씩
            권장합니다.
          </p>
        </div>
      </header>

      <section class="card sync">
        <h2 class="section-title">멤버 시트 동기화</h2>
        <p class="sync-desc">
          서버에 설정된 구글 스프레드시트 명단을 읽어 신규 회원을 등록하고 기존 회원 정보를
          갱신합니다. 신규 회원의 초기 비밀번호는 <strong>학번</strong>이며, 첫 로그인 때 비밀번호를
          바꿔야 합니다. 시트에 없는 기존 회원은 변경하지 않습니다.
        </p>

        <div class="sync-actions">
          <button type="button" class="btn btn-primary" :disabled="syncing" @click="runSheetSync">
            {{ syncing && syncSource === 'sheet' ? '동기화 중' : '구글시트에서 동기화' }}
          </button>
          <button type="button" class="btn" :disabled="syncing" @click="csvInput?.click()">
            <Upload :size="16" :stroke-width="1.5" aria-hidden="true" />
            {{ syncing && syncSource === 'csv' ? '동기화 중' : 'CSV 파일로 동기화' }}
          </button>
          <input
            ref="csvInput"
            class="sr-only"
            type="file"
            accept=".csv,text/csv"
            tabindex="-1"
            aria-hidden="true"
            :disabled="syncing"
            @change="runCsvSync"
          />
        </div>
        <p class="field-hint">구글시트를 읽을 수 없을 때는 명단을 CSV로 내려받아 올리세요.</p>

        <p v-if="syncError" class="notice notice-error" role="alert">{{ syncError }}</p>

        <div v-if="syncResult" class="sync-result" role="status">
          <h3 class="result-title">
            동기화 결과 · {{ syncResult.source === 'sheet' ? '구글시트' : 'CSV 파일' }}
          </h3>
          <dl class="result-figures">
            <div>
              <dt>시트 회원 수</dt>
              <dd class="num">{{ syncResult.total_rows }}</dd>
            </div>
            <div>
              <dt>신규 등록</dt>
              <dd class="num" :class="{ 'is-new': syncResult.created > 0 }">
                {{ syncResult.created }}
              </dd>
            </div>
            <div>
              <dt>정보 갱신</dt>
              <dd class="num">{{ syncResult.updated }}</dd>
            </div>
            <div>
              <dt>변경 없음</dt>
              <dd class="num">{{ syncResult.unchanged }}</dd>
            </div>
          </dl>
          <p v-if="syncResult.created_names.length > 0" class="created-names">
            신규: {{ syncResult.created_names.join(', ') }}
          </p>
          <div v-if="syncResult.errors.length > 0" class="notice notice-error">
            <strong>오류 {{ syncResult.errors.length }}건</strong>
            <ul class="error-list">
              <li v-for="(err, index) in syncResult.errors" :key="index">{{ err }}</li>
            </ul>
          </div>
        </div>
      </section>

      <section class="card list">
        <div class="list-head">
          <h2 class="section-title">회원 목록</h2>
          <span class="list-count num">{{ filteredMembers.length }} / {{ members.length }}명</span>
        </div>

        <div class="list-tools">
          <label class="sr-only" for="member-search">회원 검색</label>
          <input
            id="member-search"
            v-model="memberQuery"
            class="input member-search"
            type="search"
            placeholder="이름, 학번, 학과 검색"
            autocomplete="off"
          />
          <button type="button" class="btn" :disabled="membersLoading" @click="loadMembers">
            <RefreshCw :size="16" :stroke-width="1.5" aria-hidden="true" />
            새로고침
          </button>
        </div>

        <p v-if="membersError && !membersLoading" class="notice notice-error" role="alert">
          {{ membersError }}
        </p>
        <p v-else-if="!membersLoading && filteredMembers.length === 0" class="empty">
          표시할 회원이 없습니다.
        </p>

        <div v-else class="table-wrap" :aria-busy="membersLoading">
          <table class="table member-table">
            <thead>
              <tr>
                <th scope="col">이름</th>
                <th scope="col">학번</th>
                <th scope="col">학과</th>
                <th scope="col">기수</th>
                <th scope="col">상태</th>
                <th scope="col"><span class="sr-only">관리</span></th>
              </tr>
            </thead>
            <tbody v-if="membersLoading && members.length === 0">
              <tr v-for="n in 6" :key="n">
                <td><span class="skeleton sk sk-name" /></td>
                <td><span class="skeleton sk sk-id" /></td>
                <td><span class="skeleton sk sk-major" /></td>
                <td><span class="skeleton sk sk-gen" /></td>
                <td><span class="skeleton sk sk-status" /></td>
                <td class="row-actions"><span class="skeleton sk sk-action" /></td>
              </tr>
            </tbody>
            <tbody v-else>
              <tr v-for="member in filteredMembers" :key="member.id">
                <td>
                  <span class="name-cell">
                    {{ member.name }}
                    <span v-if="member.role === 'admin'" class="chip chip-accent">관리자</span>
                  </span>
                </td>
                <td class="num">{{ member.student_id }}</td>
                <td>{{ member.major || '-' }}</td>
                <td class="num">{{ member.generation || '-' }}</td>
                <td>
                  <span v-if="member.must_change_password" class="chip chip-warning">
                    초기 비밀번호
                  </span>
                  <span v-else class="chip">사용 중</span>
                </td>
                <td class="row-actions">
                  <button
                    type="button"
                    class="btn btn-sm btn-danger"
                    :disabled="resettingId === member.id"
                    @click="resetPassword(member)"
                  >
                    {{ resettingId === member.id ? '초기화 중' : '비밀번호 초기화' }}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RefreshCw, Upload } from 'lucide-vue-next'
import { useAuth } from '@/lib/auth'
import { confirmDialog, toastError, toastSuccess } from '@/lib/feedback'
import {
  fetchMembers,
  resetMemberPassword,
  syncMembers,
  type MemberProfile,
  type MemberSyncResult,
} from '@/lib/members'

const { isAdmin, isAuthReady } = useAuth()

const members = ref<MemberProfile[]>([])
const membersLoading = ref(false)
const membersError = ref('')
const memberQuery = ref('')

const syncing = ref(false)
const syncSource = ref<'sheet' | 'csv'>('sheet')
const syncError = ref('')
const syncResult = ref<MemberSyncResult | null>(null)
const resettingId = ref<string | null>(null)
const csvInput = ref<HTMLInputElement | null>(null)

const filteredMembers = computed(() => {
  const query = memberQuery.value.trim().toLowerCase()
  if (!query) return members.value
  return members.value.filter((member) => {
    return (
      member.name.toLowerCase().includes(query) ||
      member.student_id.toLowerCase().includes(query) ||
      (member.major || '').toLowerCase().includes(query) ||
      (member.generation || '').toLowerCase().includes(query)
    )
  })
})

const loadMembers = async () => {
  if (!isAdmin.value) return
  membersLoading.value = true
  membersError.value = ''
  try {
    members.value = await fetchMembers()
  } catch (error: any) {
    membersError.value = error?.message || '회원 목록 조회에 실패했습니다.'
    members.value = []
  } finally {
    membersLoading.value = false
  }
}

const runSync = async (input: { csvText?: string }) => {
  syncing.value = true
  syncError.value = ''
  syncResult.value = null
  try {
    syncResult.value = await syncMembers(input)
    await loadMembers()
  } catch (error: any) {
    syncError.value = error?.message || '동기화에 실패했습니다.'
  } finally {
    syncing.value = false
  }
}

const runSheetSync = async () => {
  if (!isAdmin.value || syncing.value) return
  const ok = await confirmDialog({
    title: '구글시트 명단으로 동기화할까요?',
    message: '신규 회원을 등록하고 기존 회원 정보를 갱신합니다. 시트에 없는 회원은 그대로 둡니다.',
    confirmLabel: '동기화',
  })
  if (!ok) return
  syncSource.value = 'sheet'
  await runSync({})
}

const runCsvSync = async (event: Event) => {
  if (!isAdmin.value || syncing.value) return
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  const ok = await confirmDialog({
    title: 'CSV 파일로 동기화할까요?',
    message: `'${file.name}' 파일의 명단으로 신규 회원을 등록하고 기존 회원 정보를 갱신합니다.`,
    confirmLabel: '동기화',
  })
  if (!ok) {
    input.value = ''
    return
  }
  syncSource.value = 'csv'
  try {
    const csvText = await file.text()
    await runSync({ csvText })
  } finally {
    input.value = ''
  }
}

const resetPassword = async (member: MemberProfile) => {
  if (!isAdmin.value) return
  const ok = await confirmDialog({
    title: `${member.name}(${member.student_id})의 비밀번호를 초기화할까요?`,
    message: '비밀번호가 학번으로 돌아가고, 다음 로그인 때 새 비밀번호를 정해야 합니다.',
    confirmLabel: '초기화',
    danger: true,
  })
  if (!ok) return
  resettingId.value = member.id
  try {
    await resetMemberPassword(member.id)
    toastSuccess(`${member.name}의 비밀번호를 학번으로 초기화했습니다.`)
    await loadMembers()
  } catch (error: any) {
    toastError(error?.message || '비밀번호 초기화에 실패했습니다.')
  } finally {
    resettingId.value = null
  }
}

onMounted(() => {
  void loadMembers()
})

watch(isAdmin, (nextIsAdmin) => {
  if (nextIsAdmin && members.value.length === 0) {
    void loadMembers()
  }
})
</script>

<style scoped>
.members-page {
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
}

.members-page .page-head {
  margin-bottom: var(--sp-2);
}

.state {
  max-width: 560px;
  width: 100%;
  margin: var(--sp-8) auto 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--sp-3);
  text-align: center;
  color: var(--text-2);
  font-size: 14px;
}

.state .section-title {
  color: var(--text);
}

.sync {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
}

.sync-desc {
  max-width: 72ch;
  color: var(--text-2);
  font-size: 14px;
}

.sync-desc strong {
  font-weight: 700;
  color: var(--text);
}

.sync-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
  margin-top: var(--sp-1);
}

.sync-result {
  display: flex;
  flex-direction: column;
  gap: var(--sp-3);
  margin-top: var(--sp-2);
  padding-top: var(--sp-4);
  border-top: 1px solid var(--line);
}

.result-title {
  font-size: 14px;
  font-weight: 500;
  color: var(--text-2);
}

.result-figures {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-4) var(--sp-8);
}

.result-figures dt {
  font-size: var(--fs-xs);
  color: var(--text-3);
}

.result-figures dd {
  font-size: var(--fs-xl);
  font-weight: 700;
  line-height: 1.3;
  color: var(--text);
}

.result-figures dd.is-new {
  color: var(--positive);
}

.created-names {
  font-size: var(--fs-sm);
  color: var(--text-2);
}

.error-list {
  margin-top: var(--sp-1);
  padding-left: var(--sp-5);
}

.list-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: var(--sp-3);
}

.list-count {
  color: var(--text-3);
  font-size: var(--fs-sm);
}

.list-tools {
  display: flex;
  gap: var(--sp-2);
  margin: var(--sp-3) 0 var(--sp-4);
}

.member-search {
  max-width: 320px;
}

.table-wrap {
  overflow-x: auto;
}

.member-table th,
.member-table td {
  white-space: nowrap;
}

.name-cell {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
  font-weight: 500;
}

.row-actions {
  text-align: right;
}

.sk {
  display: inline-block;
  height: 16px;
  vertical-align: middle;
}

.sk-name {
  width: 56px;
}

.sk-id {
  width: 72px;
}

.sk-major {
  width: 112px;
}

.sk-gen {
  width: 32px;
}

.sk-status {
  width: 56px;
  height: 24px;
}

.sk-action {
  width: 104px;
  height: 32px;
}

@media (max-width: 768px) {
  .member-search {
    max-width: none;
  }
}
</style>
