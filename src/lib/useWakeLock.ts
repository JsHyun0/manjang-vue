import { onBeforeUnmount, onMounted, watch, type ComputedRef, type Ref } from 'vue'

type WakeLockHandle = { released: boolean; release: () => Promise<void> }
type WakeLockApi = { request: (type: 'screen') => Promise<WakeLockHandle> }

const getWakeLockApi = (): WakeLockApi | null => {
  if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return null
  return (navigator as Navigator & { wakeLock: WakeLockApi }).wakeLock
}

/**
 * active가 true인 동안 화면이 꺼지지 않게 한다.
 * 탭이 가려지면 브라우저가 잠금을 풀기 때문에, 다시 보일 때 아직 active면 재요청한다.
 * 지원하지 않는 브라우저에서는 아무 일도 하지 않는다.
 */
export function useWakeLock(active: Ref<boolean> | ComputedRef<boolean>): void {
  let handle: WakeLockHandle | null = null
  let pending = false

  const release = () => {
    const current = handle
    handle = null
    if (current && !current.released) void current.release().catch(() => {})
  }

  const acquire = async () => {
    const api = getWakeLockApi()
    if (!api || pending || (handle && !handle.released)) return
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return
    pending = true
    try {
      const next = await api.request('screen')
      // 요청 중에 타이머가 멈췄으면 바로 반납
      if (active.value) handle = next
      else void next.release().catch(() => {})
    } catch {
      // 배터리 절약 모드 등으로 거부될 수 있다. 타이머 동작에는 영향 없음
    } finally {
      pending = false
    }
  }

  const sync = () => {
    if (active.value) void acquire()
    else release()
  }

  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible') sync()
  }

  watch(active, sync)

  onMounted(() => {
    document.addEventListener('visibilitychange', onVisibilityChange)
    sync()
  })

  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', onVisibilityChange)
    release()
  })
}
