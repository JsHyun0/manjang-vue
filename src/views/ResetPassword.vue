<template>
  <AccountShell title="비밀번호 재설정">
    <div v-if="checking" class="checking" aria-busy="true">
      <span class="sr-only">복구 링크를 확인하는 중입니다.</span>
      <span class="skeleton sk-field" />
      <span class="skeleton sk-field" />
      <span class="skeleton sk-button" />
    </div>

    <form v-else-if="canReset" class="account-form" @submit.prevent="submitReset">
      <div class="field">
        <label class="field-label" for="reset-new-password">새 비밀번호</label>
        <input
          id="reset-new-password"
          v-model="newPassword"
          class="input"
          type="password"
          minlength="6"
          autocomplete="new-password"
          aria-describedby="reset-new-password-hint"
          required
        />
        <span id="reset-new-password-hint" class="field-hint">6자 이상</span>
      </div>

      <div class="field">
        <label class="field-label" for="reset-confirm-password">새 비밀번호 확인</label>
        <input
          id="reset-confirm-password"
          v-model="confirmPassword"
          class="input"
          type="password"
          minlength="6"
          autocomplete="new-password"
          required
        />
      </div>

      <p v-if="errorMessage" class="notice notice-error" role="alert">{{ errorMessage }}</p>

      <button class="btn btn-primary btn-lg btn-block" type="submit" :disabled="submitting">
        {{ submitting ? '변경 중' : '비밀번호 변경' }}
      </button>
    </form>

    <template v-else>
      <p v-if="noticeMessage" class="notice notice-success" role="status">{{ noticeMessage }}</p>
      <template v-else>
        <p class="notice notice-error" role="alert">
          유효한 복구 세션이 없습니다. 복구 링크를 다시 열거나 관리자에게 비밀번호 초기화를
          요청해주세요.
        </p>
        <p v-if="errorMessage" class="notice notice-error" role="alert">{{ errorMessage }}</p>
      </template>
    </template>

    <template #footer>
      <router-link to="/login">로그인 페이지로 이동</router-link>
    </template>
  </AccountShell>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AccountShell from '@/components/account/AccountShell.vue'
import { signOutAuth, updatePasswordWithRecovery } from '@/lib/auth'
import { supabase } from '@/lib/supabaseClient'

const router = useRouter()

const checking = ref(true)
const canReset = ref(false)
const submitting = ref(false)
const newPassword = ref('')
const confirmPassword = ref('')
const noticeMessage = ref('')
const errorMessage = ref('')

const readSession = async () => {
  const { data, error } = await supabase.auth.getSession()
  if (error) throw error
  return data.session
}

const verifyRecoveryTokenFromQuery = async () => {
  const search = new URLSearchParams(window.location.search)
  const type = search.get('type')
  const tokenHash = search.get('token_hash')
  if (type !== 'recovery' || !tokenHash) return

  const { error } = await supabase.auth.verifyOtp({
    type: 'recovery',
    token_hash: tokenHash,
  })
  if (error) throw error
}

const hasRecoveryHintInUrl = () => {
  const query = new URLSearchParams(window.location.search)
  if (query.get('type') === 'recovery') return true
  const hashRaw = window.location.hash.startsWith('#')
    ? window.location.hash.slice(1)
    : window.location.hash
  const hash = new URLSearchParams(hashRaw)
  return hash.get('type') === 'recovery'
}

const resolveRecoveryState = async () => {
  checking.value = true
  errorMessage.value = ''
  noticeMessage.value = ''

  try {
    await verifyRecoveryTokenFromQuery()
    let session = await readSession()

    // hash 기반 recovery 토큰 처리 타이밍을 위해 1회 재시도
    if (!session && hasRecoveryHintInUrl()) {
      await new Promise((resolve) => setTimeout(resolve, 250))
      session = await readSession()
    }

    canReset.value = !!session

    if (session) {
      window.history.replaceState({}, document.title, '/reset-password')
    }
  } catch (error: any) {
    canReset.value = false
    errorMessage.value = error?.message || '복구 링크 확인 중 오류가 발생했습니다.'
  } finally {
    checking.value = false
  }
}

const toFriendlyError = (message: string): string => {
  if (!message) return '비밀번호 재설정 중 오류가 발생했습니다.'
  if (/expired|invalid/i.test(message)) return '복구 링크가 만료되었거나 유효하지 않습니다.'
  if (/same password/i.test(message)) return '기존과 다른 비밀번호를 입력해주세요.'
  if (/password should be at least/i.test(message)) return '비밀번호는 최소 6자 이상이어야 합니다.'
  return message
}

const submitReset = async () => {
  errorMessage.value = ''
  noticeMessage.value = ''

  if (!canReset.value) {
    errorMessage.value = '비밀번호를 재설정할 수 있는 세션이 없습니다.'
    return
  }
  if (!newPassword.value || !confirmPassword.value) {
    errorMessage.value = '새 비밀번호를 모두 입력해주세요.'
    return
  }
  if (newPassword.value !== confirmPassword.value) {
    errorMessage.value = '비밀번호 확인 값이 일치하지 않습니다.'
    return
  }

  submitting.value = true
  try {
    await updatePasswordWithRecovery(newPassword.value)
    await signOutAuth()
    noticeMessage.value = '비밀번호가 변경되었습니다. 새 비밀번호로 다시 로그인해주세요.'
    canReset.value = false
    setTimeout(() => {
      void router.replace('/login?reset=done')
    }, 900)
  } catch (error: any) {
    errorMessage.value = toFriendlyError(error?.message ?? '')
  } finally {
    submitting.value = false
  }
}

onMounted(() => {
  void resolveRecoveryState()
})
</script>

<style scoped>
.checking {
  display: flex;
  flex-direction: column;
  gap: var(--sp-4);
}

.sk-field {
  height: 40px;
  border-radius: var(--r-md);
}

.sk-button {
  height: 48px;
  border-radius: var(--r-md);
}
</style>
