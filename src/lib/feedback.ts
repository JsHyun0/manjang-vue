import { reactive, ref } from 'vue'

/**
 * 브라우저 alert/confirm 대체.
 * toast()는 결과 알림, confirmDialog()는 되돌릴 수 없는 동작 전 확인에 쓴다.
 * 화면 출력은 App.vue에 한 번 올린 <FeedbackHost />가 맡는다.
 */

export type ToastKind = 'info' | 'success' | 'error'

export type ToastItem = {
  id: number
  kind: ToastKind
  message: string
}

type ConfirmOptions = {
  title: string
  message?: string
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
}

type ConfirmState = ConfirmOptions & {
  resolve: (ok: boolean) => void
}

const TOAST_MS = 3500

let nextId = 1

export const toasts = reactive<ToastItem[]>([])
export const confirmState = ref<ConfirmState | null>(null)

export function dismissToast(id: number): void {
  const index = toasts.findIndex((item) => item.id === id)
  if (index >= 0) toasts.splice(index, 1)
}

export function toast(message: string, kind: ToastKind = 'info'): void {
  const id = nextId++
  toasts.push({ id, kind, message })
  window.setTimeout(() => dismissToast(id), TOAST_MS)
}

export const toastError = (message: string): void => toast(message, 'error')
export const toastSuccess = (message: string): void => toast(message, 'success')

export function confirmDialog(options: ConfirmOptions | string): Promise<boolean> {
  const normalized: ConfirmOptions = typeof options === 'string' ? { title: options } : options
  // 이미 열린 확인창이 있으면 취소로 닫고 새로 연다
  confirmState.value?.resolve(false)
  return new Promise<boolean>((resolve) => {
    confirmState.value = { ...normalized, resolve }
  })
}

export function settleConfirm(ok: boolean): void {
  const current = confirmState.value
  if (!current) return
  confirmState.value = null
  current.resolve(ok)
}
