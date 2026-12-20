import { onBeforeUnmount, ref, shallowRef, watch, type Ref } from 'vue'
import { listReservationsByDateRange } from './reservation'
import type { ReservationsByDate, WeekDay } from './reservationGrid'

/**
 * 주간(모바일은 2일) 예약 불러오기.
 *
 * - `requestedDays`가 바뀌면 이전 요청을 취소하고 새로 불러온다.
 * - `displayDays`/`reservationsByDate`는 응답이 도착했을 때 함께 바뀐다.
 *   그 전까지는 직전 기간의 데이터가 그대로 남아 화면이 비지 않는다.
 * - `hasLoaded`가 false인 동안이 첫 로딩(스켈레톤)이다.
 */
export function useWeekReservations(
  requestedDays: Readonly<Ref<WeekDay[]>>,
  onApplied?: () => void | Promise<void>,
) {
  const displayDays = shallowRef<WeekDay[]>(requestedDays.value)
  const reservationsByDate = ref<ReservationsByDate>({})
  const isLoading = ref(false)
  const hasLoaded = ref(false)

  let requestId = 0
  let abortController: AbortController | null = null

  const refresh = async () => {
    const currentId = ++requestId
    abortController?.abort()
    const controller = new AbortController()
    abortController = controller
    const days = requestedDays.value
    const dateKeys = days.map((day) => day.key)
    isLoading.value = true

    try {
      const byDate = await listReservationsByDateRange(dateKeys, { signal: controller.signal })
      if (currentId !== requestId) return

      const next: ReservationsByDate = {}
      dateKeys.forEach((dateKey) => {
        next[dateKey] = byDate[dateKey] ?? []
      })

      reservationsByDate.value = next
      displayDays.value = days
      hasLoaded.value = true
      await onApplied?.()
    } catch (e: unknown) {
      if (e instanceof DOMException && e.name === 'AbortError') return
      console.error('예약 목록 조회 실패:', e)
      if (currentId === requestId) {
        // 실패해도 요청한 기간으로는 넘어가 그리드를 쓸 수 있게 한다
        displayDays.value = days
        hasLoaded.value = true
      }
    } finally {
      if (abortController === controller) abortController = null
      if (currentId === requestId) isLoading.value = false
    }
  }

  watch(requestedDays, () => void refresh(), { immediate: true })

  onBeforeUnmount(() => {
    abortController?.abort()
    abortController = null
  })

  return { displayDays, reservationsByDate, isLoading, hasLoaded, refresh }
}
