import { supabase } from './supabaseClient'

export const API_BASE: string = import.meta.env.VITE_API_BASE ?? 'http://127.0.0.1:8000'

const extractErrorMessage = async (response: Response, fallback: string): Promise<string> => {
  try {
    const body = await response.json()
    if (typeof body?.detail === 'string' && body.detail.trim()) return body.detail
  } catch (_error) {
    // 본문이 JSON이 아니면 기본 문구를 쓴다
  }
  return fallback
}

/** 로그인 세션의 access token을 담은 JSON 요청 헤더. 세션이 없으면 예외를 던진다. */
export const authHeaders = async (): Promise<Record<string, string>> => {
  const {
    data: { session },
  } = await supabase.auth.getSession()
  if (!session?.access_token) throw new Error('로그인이 필요합니다.')
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${session.access_token}`,
  }
}

/** 백엔드 JSON 요청. 실패하면 응답의 detail 또는 fallbackError를 메시지로 던진다. */
export const requestJson = async <T>(
  path: string,
  options: RequestInit,
  fallbackError: string,
): Promise<T> => {
  const response = await fetch(`${API_BASE}${path}`, options)
  if (!response.ok) {
    throw new Error(await extractErrorMessage(response, fallbackError))
  }
  return (await response.json()) as T
}
