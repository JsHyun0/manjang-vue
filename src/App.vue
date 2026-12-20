<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ChevronDown, Menu, X } from 'lucide-vue-next'
import FeedbackHost from './components/ui/FeedbackHost.vue'
import { signOutAuth, useAuth } from './lib/auth'
import { warmBackend } from './lib/backendWarmup'
import { toastError } from './lib/feedback'

const router = useRouter()
const { isLoggedIn, userName, isAdmin, mustChangePassword } = useAuth()

const menuOpen = ref(false)
const mobileMenuOpen = ref(false)
const userMenuEl = ref<HTMLElement | null>(null)

const closeMenus = () => {
  menuOpen.value = false
  mobileMenuOpen.value = false
}

function displayName(name: string): string {
  if (!name) return '회원'
  return name.length > 12 ? name.slice(0, 12) + '…' : name
}

async function onLogout() {
  try {
    await signOutAuth()
    closeMenus()
    router.push('/home')
  } catch (_error) {
    toastError('로그아웃하지 못했습니다. 다시 시도해주세요')
  }
}

function goToTimerReset() {
  const location = { path: '/timer', query: { reset: '1', ts: Date.now().toString() } }
  if (router.currentRoute.value.path === '/timer') {
    router.replace(location)
  } else {
    router.push(location)
  }
  closeMenus()
}

function goTo(path: string) {
  closeMenus()
  router.push(path)
}

const onDocumentPointerDown = (event: PointerEvent) => {
  if (menuOpen.value && !userMenuEl.value?.contains(event.target as Node)) {
    menuOpen.value = false
  }
}

const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') closeMenus()
}

onMounted(() => {
  // Cloud Run 콜드스타트를 어느 페이지로 들어오든 미리 깨운다
  void warmBackend()
  document.addEventListener('pointerdown', onDocumentPointerDown)
  document.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown)
  document.removeEventListener('keydown', onKeydown)
})

// 프로필이 백그라운드로 갱신되어 비밀번호 변경이 필요해진 경우에도 바로 이동시킨다
watch(
  mustChangePassword,
  (required) => {
    if (required && router.currentRoute.value.path !== '/change-password') {
      router.replace('/change-password')
    }
  },
  { immediate: true },
)

router.afterEach(closeMenus)
</script>

<template>
  <nav class="navbar">
    <div class="nav-container">
      <router-link to="/home" class="nav-logo">만장일치</router-link>

      <div class="nav-menu desktop-only">
        <router-link to="/timer" class="nav-link" @click.prevent="goToTimerReset"
          >타이머</router-link
        >
        <router-link to="/reservation" class="nav-link">예약</router-link>
        <router-link to="/record" class="nav-link">토론 목록</router-link>

        <router-link v-if="!isLoggedIn" to="/login" class="btn btn-sm nav-login"
          >로그인</router-link
        >

        <div v-else ref="userMenuEl" class="nav-user">
          <button
            type="button"
            class="user-button"
            aria-haspopup="menu"
            :aria-expanded="menuOpen"
            @click="menuOpen = !menuOpen"
          >
            <span>{{ displayName(userName) }}</span>
            <span v-if="isAdmin" class="chip">관리자</span>
            <ChevronDown :size="16" :stroke-width="1.5" aria-hidden="true" />
          </button>
          <Transition name="menu">
            <div v-if="menuOpen" class="user-dropdown" role="menu">
              <button type="button" class="dropdown-item" role="menuitem" @click="goTo('/mypage')">
                마이페이지
              </button>
              <template v-if="isAdmin">
                <button
                  type="button"
                  class="dropdown-item"
                  role="menuitem"
                  @click="goTo('/record/manage')"
                >
                  토론 관리
                </button>
                <button
                  type="button"
                  class="dropdown-item"
                  role="menuitem"
                  @click="goTo('/admin/members')"
                >
                  회원 관리
                </button>
              </template>
              <div class="menu-divider" />
              <button type="button" class="dropdown-item" role="menuitem" @click="onLogout">
                로그아웃
              </button>
            </div>
          </Transition>
        </div>
      </div>

      <button
        class="btn btn-sm btn-icon mobile-only"
        type="button"
        :aria-label="mobileMenuOpen ? '메뉴 닫기' : '메뉴 열기'"
        :aria-expanded="mobileMenuOpen"
        @click="mobileMenuOpen = !mobileMenuOpen"
      >
        <X v-if="mobileMenuOpen" :size="18" :stroke-width="1.5" aria-hidden="true" />
        <Menu v-else :size="18" :stroke-width="1.5" aria-hidden="true" />
      </button>

      <Transition name="menu">
        <div v-if="mobileMenuOpen" class="mobile-menu mobile-only">
          <router-link to="/timer" class="mobile-link" @click.prevent="goToTimerReset"
            >타이머</router-link
          >
          <router-link to="/reservation" class="mobile-link">예약</router-link>
          <router-link to="/record" class="mobile-link">토론 목록</router-link>
          <div class="menu-divider" />
          <router-link v-if="!isLoggedIn" to="/login" class="mobile-link">로그인</router-link>
          <template v-else>
            <div class="mobile-user-row">
              {{ displayName(userName) }}
              <span v-if="isAdmin" class="chip">관리자</span>
            </div>
            <button type="button" class="mobile-link" @click="goTo('/mypage')">마이페이지</button>
            <template v-if="isAdmin">
              <button type="button" class="mobile-link" @click="goTo('/record/manage')">
                토론 관리
              </button>
              <button type="button" class="mobile-link" @click="goTo('/admin/members')">
                회원 관리
              </button>
            </template>
            <button type="button" class="mobile-link" @click="onLogout">로그아웃</button>
          </template>
        </div>
      </Transition>
    </div>
  </nav>

  <main class="main-content">
    <router-view />
  </main>

  <FeedbackHost />
</template>

<style scoped>
.navbar {
  position: relative;
  z-index: 100;
  background: var(--surface);
  border-bottom: 1px solid var(--line);
}

.nav-container {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-3);
  max-width: var(--page-max);
  height: var(--nav-h);
  margin: 0 auto;
  padding: 0 var(--page-pad);
}

.nav-logo {
  color: var(--text);
  font-size: 17px;
  font-weight: 700;
  flex-shrink: 0;
}

.nav-menu {
  align-items: center;
  gap: var(--sp-1);
}

.nav-link {
  position: relative;
  display: inline-flex;
  align-items: center;
  height: 36px;
  padding: 0 var(--sp-3);
  border-radius: 8px;
  color: var(--text-2);
  font-size: 14px;
  font-weight: 500;
  white-space: nowrap;
  transition: color var(--dur-fast) var(--ease);
}

.nav-link:hover {
  color: var(--text);
}

.nav-link.router-link-active {
  color: var(--text);
}

.nav-link.router-link-active::after {
  content: '';
  position: absolute;
  left: var(--sp-3);
  right: var(--sp-3);
  bottom: -12px;
  height: 2px;
  background: var(--accent);
}

.nav-login {
  margin-left: var(--sp-2);
}

.nav-user {
  position: relative;
  margin-left: var(--sp-2);
}

.user-button {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
  height: 36px;
  padding: 0 var(--sp-2) 0 var(--sp-3);
  border: 1px solid var(--line-strong);
  border-radius: var(--r-md);
  background: var(--surface);
  color: var(--text);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color var(--dur-fast) var(--ease);
}

.user-button:hover {
  background: var(--raised);
}

.user-button svg {
  color: var(--text-3);
}

.user-dropdown {
  position: absolute;
  right: 0;
  top: calc(100% + var(--sp-2));
  min-width: 168px;
  padding: var(--sp-1);
  border: 1px solid var(--line);
  border-radius: var(--r-md);
  background: var(--surface);
  box-shadow: var(--shadow-float);
}

.dropdown-item,
.mobile-link {
  display: flex;
  align-items: center;
  width: 100%;
  border: 0;
  border-radius: var(--r-sm);
  background: transparent;
  color: var(--text);
  font-size: 14px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
  transition: background-color var(--dur-fast) var(--ease);
}

.dropdown-item {
  height: 36px;
  padding: 0 var(--sp-3);
}

.mobile-link {
  height: 44px;
  padding: 0 var(--sp-3);
}

.dropdown-item:hover,
.mobile-link:hover {
  background: var(--raised);
}

.mobile-link.router-link-active {
  color: var(--accent-ink);
}

.menu-divider {
  height: 1px;
  margin: var(--sp-1) var(--sp-2);
  background: var(--line);
}

.mobile-menu {
  position: absolute;
  top: calc(100% + var(--sp-2));
  left: var(--page-pad);
  right: var(--page-pad);
  flex-direction: column;
  gap: 2px;
  padding: var(--sp-2);
  border: 1px solid var(--line);
  border-radius: var(--r-lg);
  background: var(--surface);
  box-shadow: var(--shadow-float);
}

.mobile-user-row {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  padding: var(--sp-2) var(--sp-3);
  color: var(--text-2);
  font-size: var(--fs-sm);
}

.main-content {
  min-height: calc(100vh - var(--nav-h) - 1px);
  display: flex;
  flex-direction: column;
}

.menu-enter-active,
.menu-leave-active {
  transition:
    opacity var(--dur-menu) var(--ease),
    transform var(--dur-menu) var(--ease);
}

.menu-enter-from,
.menu-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

.desktop-only {
  display: flex;
}

.mobile-only {
  display: none;
}

@media (max-width: 768px) {
  .desktop-only {
    display: none;
  }

  .mobile-only {
    display: flex;
  }
}
</style>
