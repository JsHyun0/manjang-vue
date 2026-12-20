<template>
  <AccountShell title="로그인">
    <template #desc>이름과 학번으로 로그인합니다.</template>

    <p v-if="noticeMessage" class="notice notice-success" role="status">{{ noticeMessage }}</p>

    <form class="account-form" @submit.prevent="submitAuth">
      <div class="field">
        <label class="field-label" for="name">이름</label>
        <input
          id="name"
          v-model="name"
          class="input"
          autocomplete="name"
          placeholder="홍길동"
          required
        />
      </div>

      <div class="field">
        <label class="field-label" for="student-id">학번</label>
        <input
          id="student-id"
          v-model="studentId"
          class="input num"
          autocomplete="username"
          inputmode="numeric"
          placeholder="20241234"
          required
        />
      </div>

      <div class="field">
        <label class="field-label" for="password">비밀번호</label>
        <input
          id="password"
          v-model="password"
          class="input"
          type="password"
          autocomplete="current-password"
          minlength="6"
          required
        />
      </div>

      <p v-if="errorMessage" class="notice notice-error" role="alert">{{ errorMessage }}</p>

      <button class="btn btn-primary btn-lg btn-block" type="submit" :disabled="submitting">
        {{ submitting ? '로그인 중' : '로그인' }}
      </button>
    </form>

    <p class="account-hint">
      처음 로그인한다면 비밀번호는 학번 8자리입니다. 로그인이 안 되면 관리자에게 문의해주세요.
    </p>

    <template #footer>
      <router-link to="/home">홈으로 돌아가기</router-link>
    </template>
  </AccountShell>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AccountShell from '@/components/account/AccountShell.vue'
import { signInWithNameAndStudentId, useAuth } from '@/lib/auth'

const router = useRouter()
const route = useRoute()
const { isLoggedIn } = useAuth()
const name = ref('')
const studentId = ref('')
const password = ref('')
const submitting = ref(false)
const noticeMessage = ref('')
const errorMessage = ref('')

onMounted(() => {
  if (route.query.reset === 'done') {
    noticeMessage.value = '비밀번호가 변경되었습니다. 새 비밀번호로 로그인해주세요.'
  }
  if (isLoggedIn.value) {
    router.replace('/home')
  }
})

function toFriendlyError(message: string): string {
  if (!message) return '로그인 처리 중 오류가 발생했습니다.'
  if (/invalid login credentials/i.test(message)) {
    return '비밀번호가 올바르지 않습니다. 최초 로그인이라면 학번을 비밀번호로 입력해주세요.'
  }
  if (/email not confirmed/i.test(message)) {
    return '계정 상태에 문제가 있습니다. 관리자에게 문의해주세요.'
  }
  if (/security purposes/i.test(message) || /rate limit/i.test(message)) {
    return '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.'
  }
  return message
}

async function submitAuth() {
  noticeMessage.value = ''
  errorMessage.value = ''

  submitting.value = true
  try {
    const user = await signInWithNameAndStudentId(name.value, studentId.value, password.value)
    if (user?.mustChangePassword) {
      router.push('/change-password')
    } else {
      router.push('/home')
    }
  } catch (error: any) {
    errorMessage.value = toFriendlyError(error?.message ?? '')
  } finally {
    submitting.value = false
  }
}
</script>
