<template>
  <AccountShell title="비밀번호 변경">
    <template #desc>
      <template v-if="mustChangePassword">
        초기 비밀번호를 사용 중입니다. 새 비밀번호를 정해주세요.
      </template>
      <template v-else>새 비밀번호를 설정합니다.</template>
    </template>

    <form class="account-form" @submit.prevent="submit">
      <div class="field">
        <label class="field-label" for="new-password">새 비밀번호</label>
        <input
          id="new-password"
          v-model="newPassword"
          class="input"
          type="password"
          autocomplete="new-password"
          minlength="6"
          aria-describedby="new-password-hint"
          required
        />
        <span id="new-password-hint" class="field-hint">6자 이상, 학번과 다르게</span>
      </div>

      <div class="field">
        <label class="field-label" for="confirm-password">새 비밀번호 확인</label>
        <input
          id="confirm-password"
          v-model="confirmPassword"
          class="input"
          type="password"
          autocomplete="new-password"
          minlength="6"
          required
        />
      </div>

      <p v-if="errorMessage" class="notice notice-error" role="alert">{{ errorMessage }}</p>

      <button class="btn btn-primary btn-lg btn-block" type="submit" :disabled="submitting">
        {{ submitting ? '변경 중' : '비밀번호 변경' }}
      </button>
    </form>

    <template v-if="!mustChangePassword" #footer>
      <router-link to="/mypage">마이페이지로 돌아가기</router-link>
    </template>
  </AccountShell>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import AccountShell from '@/components/account/AccountShell.vue'
import { markPasswordChanged, useAuth } from '@/lib/auth'
import { changeMyPassword } from '@/lib/members'

const router = useRouter()
const { isLoggedIn, mustChangePassword, userStudentId } = useAuth()

const newPassword = ref('')
const confirmPassword = ref('')
const submitting = ref(false)
const errorMessage = ref('')

onMounted(() => {
  if (!isLoggedIn.value) {
    router.replace('/login')
  }
})

async function submit() {
  errorMessage.value = ''

  const cleanPassword = newPassword.value.trim()
  if (cleanPassword.length < 6) {
    errorMessage.value = '비밀번호는 최소 6자 이상이어야 합니다.'
    return
  }
  if (cleanPassword !== confirmPassword.value.trim()) {
    errorMessage.value = '비밀번호 확인이 일치하지 않습니다.'
    return
  }
  if (userStudentId.value && cleanPassword === userStudentId.value) {
    errorMessage.value = '초기 비밀번호(학번)와 다른 비밀번호를 사용해주세요.'
    return
  }

  submitting.value = true
  try {
    await changeMyPassword(cleanPassword)
    markPasswordChanged()
    router.push('/home')
  } catch (error: any) {
    errorMessage.value = error?.message || '비밀번호 변경에 실패했습니다.'
  } finally {
    submitting.value = false
  }
}
</script>
