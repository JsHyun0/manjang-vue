import { createRouter, createWebHistory } from 'vue-router'
import { useAuth } from '../lib/auth'

const router = createRouter({
  history: createWebHistory(),
  scrollBehavior: (_to, _from, saved) => saved ?? { top: 0 },
  routes: [
    {
      path: '/',
      redirect: '/home',
    },
    {
      path: '/home',
      name: 'Home',
      component: () => import('../views/Home.vue'),
    },
    {
      path: '/login',
      name: 'Login',
      component: () => import('../views/Login.vue'),
    },
    {
      path: '/reset-password',
      name: 'ResetPassword',
      component: () => import('../views/ResetPassword.vue'),
    },
    {
      path: '/change-password',
      name: 'ChangePassword',
      component: () => import('../views/ChangePassword.vue'),
    },
    {
      path: '/mypage',
      name: 'MyPage',
      component: () => import('../views/MyPage.vue'),
    },
    {
      path: '/admin/members',
      name: 'AdminMembers',
      component: () => import('../views/AdminMembers.vue'),
    },
    {
      path: '/timer',
      name: 'Timer',
      component: () => import('../views/Timer.vue'),
    },
    {
      path: '/reservation',
      name: 'Reservation',
      component: () => import('../views/Reservation.vue'),
    },
    {
      path: '/record',
      name: 'Record',
      component: () => import('../views/Record.vue'),
    },
    {
      path: '/record/manage',
      name: 'DebateManage',
      component: () => import('../views/DebateManage.vue'),
    },
  ],
})

// 초기 비밀번호(학번) 사용 중인 회원은 비밀번호를 변경할 때까지 다른 페이지로 이동 불가
router.beforeEach((to) => {
  const { isLoggedIn, mustChangePassword } = useAuth()
  if (isLoggedIn.value && mustChangePassword.value && to.path !== '/change-password') {
    return '/change-password'
  }
  return true
})

export default router
