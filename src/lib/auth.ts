import { computed, ref } from 'vue'
import type { AuthChangeEvent, Session, User } from '@supabase/supabase-js'
import { supabase } from './supabaseClient'
import { lookupLoginEmail } from './members'

type AuthRole = 'member' | 'admin'
type AuthProvider = 'supabase'

type AuthUser = {
  id: string
  name: string
  email: string
  studentId: string
  major: string
  role: AuthRole
  provider: AuthProvider
  mustChangePassword: boolean
}

type PublicUserRow = {
  id: string
  email: string | null
  name: string | null
  student_id: string | null
  major: string | null
  role: string | null
  must_change_password: boolean | null
}

const userRef = ref<AuthUser | null>(null)
const readyRef = ref(false)
let initPromise: Promise<void> | null = null

const normalizeRole = (value: string | null | undefined): AuthRole => {
  return value === 'admin' ? 'admin' : 'member'
}

const toDisplayName = (user: User): string => {
  const rawMetaName = user.user_metadata?.name
  if (typeof rawMetaName === 'string' && rawMetaName.trim()) {
    return rawMetaName.trim()
  }
  const email = user.email ?? ''
  const localPart = email.split('@')[0] ?? ''
  return localPart || '사용자'
}

const readMetadataField = (user: User, key: string, fallbackKey?: string): string => {
  const value = user.user_metadata?.[key]
  if (typeof value === 'string' && value.trim()) return value.trim()
  if (fallbackKey) {
    const fallbackValue = user.user_metadata?.[fallbackKey]
    if (typeof fallbackValue === 'string' && fallbackValue.trim()) return fallbackValue.trim()
  }
  return ''
}

const toFallbackUser = (user: User): AuthUser => {
  return {
    id: user.id,
    name: toDisplayName(user),
    email: user.email ?? '',
    studentId: readMetadataField(user, 'student_id', 'sid'),
    major: readMetadataField(user, 'major'),
    role: 'member',
    provider: 'supabase',
    mustChangePassword: false,
  }
}

const readPublicUser = async (userId: string): Promise<PublicUserRow | null> => {
  const { data, error } = await supabase
    .from('users')
    .select('id,email,name,student_id,major,role,must_change_password')
    .eq('id', userId)
    .maybeSingle()

  if (error) {
    console.warn('[auth] failed to read public.users profile:', error.message)
    return null
  }

  return (data as PublicUserRow | null) ?? null
}

const toMappedUser = async (user: User | null): Promise<AuthUser | null> => {
  if (!user || !user.email) return null

  const fallback = toFallbackUser(user)
  const profile = await readPublicUser(user.id)
  if (!profile) return fallback

  return {
    id: user.id,
    name: profile.name?.trim() || fallback.name,
    email: profile.email?.trim() || user.email,
    studentId: profile.student_id?.trim() || fallback.studentId,
    major: profile.major?.trim() || fallback.major,
    role: normalizeRole(profile.role),
    provider: 'supabase',
    mustChangePassword: profile.must_change_password === true,
  }
}

const PROFILE_CACHE_PREFIX = 'manjang.profile.'

type CachedProfile = Pick<AuthUser, 'name' | 'studentId' | 'major' | 'role' | 'mustChangePassword'>

const readCachedProfile = (userId: string): CachedProfile | null => {
  try {
    const raw = localStorage.getItem(PROFILE_CACHE_PREFIX + userId)
    return raw ? (JSON.parse(raw) as CachedProfile) : null
  } catch (_error) {
    return null
  }
}

const writeCachedProfile = (user: AuthUser | null) => {
  if (!user) return
  try {
    const { name, studentId, major, role, mustChangePassword } = user
    const cached: CachedProfile = { name, studentId, major, role, mustChangePassword }
    localStorage.setItem(PROFILE_CACHE_PREFIX + user.id, JSON.stringify(cached))
  } catch (_error) {
    // 저장소를 쓸 수 없으면 다음 방문 때 프로필을 다시 기다릴 뿐이다
  }
}

const setUser = (user: AuthUser | null) => {
  userRef.value = user
  writeCachedProfile(user)
}

const syncAuthUser = async (user: User | null) => {
  setUser(await toMappedUser(user))
  readyRef.value = true
}

/**
 * 앱 mount 전에 한 번 호출한다.
 * 세션은 로컬 저장소에서 읽고, 프로필(role, must_change_password)은 지난 방문의 캐시로 즉시 채운 뒤
 * 백그라운드에서 최신 값으로 갱신한다. 캐시가 없는 첫 방문에서만 프로필 조회를 기다린다.
 */
export async function initAuth(): Promise<void> {
  if (initPromise) return initPromise
  initPromise = (async () => {
    const { data, error } = await supabase.auth.getSession()
    const user = error ? null : (data.session?.user ?? null)
    if (!user || !user.email) {
      userRef.value = null
      readyRef.value = true
      return
    }

    const cached = readCachedProfile(user.id)
    if (!cached) {
      await syncAuthUser(user)
      return
    }

    userRef.value = { ...toFallbackUser(user), ...cached }
    readyRef.value = true
    void syncAuthUser(user)
  })()
  return initPromise
}

supabase.auth.onAuthStateChange((event: AuthChangeEvent, session: Session | null) => {
  // 첫 세션은 initAuth가 처리한다. 토큰 갱신은 프로필을 바꾸지 않는다.
  if (event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED') return
  void syncAuthUser(session?.user ?? null)
})

export async function signInWithNameAndStudentId(
  name: string,
  studentId: string,
  password: string,
): Promise<AuthUser | null> {
  const cleanName = name.trim()
  const cleanStudentId = studentId.trim()
  if (!cleanName || !cleanStudentId || !password) {
    throw new Error('이름, 학번, 비밀번호를 모두 입력해주세요.')
  }

  const email = await lookupLoginEmail(cleanName, cleanStudentId)
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })
  if (error) throw error
  setUser(await toMappedUser(data.user ?? null))
  readyRef.value = true
  return userRef.value
}

/** 비밀번호 변경 완료 후 로컬 상태의 변경 요구 플래그를 해제합니다. */
export function markPasswordChanged(): void {
  if (userRef.value) {
    setUser({ ...userRef.value, mustChangePassword: false })
  }
}

export async function updatePasswordWithRecovery(newPassword: string): Promise<void> {
  const cleanPassword = newPassword.trim()
  if (cleanPassword.length < 6) {
    throw new Error('비밀번호는 최소 6자 이상이어야 합니다.')
  }

  const { data, error } = await supabase.auth.updateUser({
    password: cleanPassword,
  })
  if (error) throw error

  setUser(await toMappedUser(data.user ?? null))
  readyRef.value = true
}

export async function signOutAuth(): Promise<void> {
  const { error } = await supabase.auth.signOut()
  if (error) throw error
  userRef.value = null
  readyRef.value = true
}

export function useAuth() {
  const isLoggedIn = computed(() => !!userRef.value)
  const isAdmin = computed(() => userRef.value?.role === 'admin')
  const userName = computed(() => userRef.value?.name ?? '')
  const userEmail = computed(() => userRef.value?.email ?? '')
  const userStudentId = computed(() => userRef.value?.studentId ?? '')
  const userMajor = computed(() => userRef.value?.major ?? '')
  const userRole = computed<AuthRole>(() => userRef.value?.role ?? 'member')
  const authProvider = computed<AuthProvider>(() => userRef.value?.provider ?? 'supabase')
  const isAuthReady = computed(() => readyRef.value)
  const mustChangePassword = computed(() => userRef.value?.mustChangePassword === true)

  return {
    user: userRef,
    isLoggedIn,
    isAdmin,
    userName,
    userEmail,
    userStudentId,
    userMajor,
    userRole,
    authProvider,
    isAuthReady,
    mustChangePassword,
  }
}
