import { supabase } from './supabaseClient'

export type DebateType = '자유토론' | 'SSU토론'
export type DebateSide = 'pro' | 'con'

export type DebateParticipantInput = {
  name: string
  userId?: string | null
}

export type DebateParticipantEntry = {
  name: string
  side: DebateSide
  userId: string | null
  major: string
  studentId: string
  generation: string
}

export type DebateParticipantsBySide<TParticipant> = {
  pro: TParticipant[]
  con: TParticipant[]
}

export type DebateSideMap<TValue> = {
  pro: TValue
  con: TValue
}

export type DebateListItem = {
  id: string
  topic: string
  participants: string[]
  participantsBySide: DebateParticipantsBySide<string>
  date: string // YYYY-MM-DD
  debateType: DebateType
  videoUrl: string
  winnerSide: DebateSide | null
}

export type DebateAdminItem = DebateListItem & {
  notes: string
  participantEntries: DebateParticipantEntry[]
}

export type DebateUpsertInput = {
  topic: string
  date: string // YYYY-MM-DD
  debateType: DebateType
  participantsBySide: DebateParticipantsBySide<DebateParticipantInput>
  notes?: string
  videoUrl?: string
  winnerSide?: DebateSide | null
}

export type MemberSearchCandidate = {
  id: string
  name: string
  major: string
  studentId: string
  generation: string
}

type DebateRow = {
  id: string
  topic_text: string
  debate_date: string
  notes?: string | null
  debate_type?: string | null
  participant_names?: string[] | null
  winner_side?: string | null
  debate_participants?: DebateParticipantRow[] | null
}

type DebateParticipantRow = {
  user_id: string | null
  side: string | null
  participant_name?: string | null
  // 비로그인 방문자는 users를 읽을 수 없어 null로 온다
  users?: UserRow | null
}

type UserRow = {
  id: string
  name: string | null
  email: string | null
  major?: string | null
  student_id?: string | null
  generation?: string | null
}

type LegacyParticipantEntry = {
  side?: string
  name?: string
  userId?: string | null
}

type LegacyMeta = {
  debateType?: DebateType
  participants?: string[]
  participantsBySide?: Partial<Record<DebateSide, string[]>>
  participantEntries?: LegacyParticipantEntry[]
  videoUrl?: string
}

const LEGACY_META_PREFIX = '@manjang_meta:'
const SIDES: DebateSide[] = ['pro', 'con']

const USER_COLUMNS = 'id,name,email,major,student_id,generation'
// 토론 + 참가자 + 참가자 프로필을 한 번의 요청으로 가져온다
const DEBATE_SELECT = `*,debate_participants(user_id,side,participant_name,users(${USER_COLUMNS}))`
const LIST_CACHE_TTL_MS = 10_000

const normalizeSide = (value: string | null | undefined): DebateSide => {
  return value === 'con' ? 'con' : 'pro'
}

const emptyBySide = <T>(): DebateParticipantsBySide<T> => ({
  pro: [],
  con: [],
})

const cleanDisplayName = (raw: string): string => raw.trim()

const cleanNameArray = (names: string[]): string[] => {
  const uniq = new Set<string>()
  const cleaned: string[] = []
  for (const raw of names) {
    const name = cleanDisplayName(raw)
    if (!name) continue
    const key = name.toLowerCase()
    if (uniq.has(key)) continue
    uniq.add(key)
    cleaned.push(name)
  }
  return cleaned
}

const displayUserName = (user: UserRow | undefined, fallbackId: string): string => {
  const name = user?.name?.trim()
  if (name) return name
  const email = user?.email?.trim()
  if (email) return (email.split('@')[0] || email).trim()
  return fallbackId ? `사용자-${fallbackId.slice(0, 6)}` : '사용자'
}

const toDebateType = (value: string): DebateType => {
  const raw = value.trim().toLowerCase()
  if (raw.includes('ssu')) return 'SSU토론'
  return '자유토론'
}

const normalizeVideoUrl = (rawValue: string | null | undefined): string => {
  const value = (rawValue ?? '').trim()
  if (!value) return ''

  const candidate = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(value) ? value : `https://${value}`

  try {
    const parsed = new URL(candidate)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return ''
    return parsed.toString()
  } catch (_error) {
    return ''
  }
}

const buildMetaLine = (meta: LegacyMeta): string => `${LEGACY_META_PREFIX}${JSON.stringify(meta)}`

const parseLegacyMeta = (
  rawNotes: string | null | undefined,
): { notes: string; meta: LegacyMeta } => {
  const notes = (rawNotes ?? '').trim()
  if (!notes) return { notes: '', meta: {} }

  const lines = notes.split('\n')
  const lastLine = (lines[lines.length - 1] ?? '').trim()
  if (!lastLine.startsWith(LEGACY_META_PREFIX)) return { notes, meta: {} }

  try {
    const parsed = JSON.parse(lastLine.slice(LEGACY_META_PREFIX.length)) as LegacyMeta
    return {
      notes: lines.slice(0, -1).join('\n').trim(),
      meta: parsed ?? {},
    }
  } catch (_error) {
    return { notes, meta: {} }
  }
}

const buildStoredNotes = (notes: string, meta: LegacyMeta): string => {
  const body = notes.trim()
  const metaLine = buildMetaLine(meta)
  return body ? `${body}\n${metaLine}` : metaLine
}

const inferDebateType = (row: DebateRow, legacyMeta: LegacyMeta): DebateType => {
  if (legacyMeta.debateType) return legacyMeta.debateType
  if (row.debate_type) return toDebateType(row.debate_type)
  const source = `${row.topic_text ?? ''} ${row.notes ?? ''}`.toLowerCase()
  return source.includes('ssu') ? 'SSU토론' : '자유토론'
}

const normalizeInputParticipants = (
  side: DebateSide,
  participants: DebateParticipantInput[],
): DebateParticipantEntry[] => {
  const out: DebateParticipantEntry[] = []
  const uniq = new Set<string>()

  for (const raw of participants) {
    const name = cleanDisplayName(raw.name)
    const userId = raw.userId?.trim() || null
    if (!name) continue
    const key = userId ? `u:${userId}` : `n:${side}:${name.toLowerCase()}`
    if (uniq.has(key)) continue
    uniq.add(key)

    out.push({
      name,
      side,
      userId,
      major: '',
      studentId: '',
      generation: '',
    })
  }

  return out
}

const entriesToBySideNames = (
  entries: DebateParticipantEntry[],
): DebateParticipantsBySide<string> => {
  const grouped = emptyBySide<string>()
  for (const side of SIDES) {
    grouped[side] = cleanNameArray(
      entries.filter((entry) => entry.side === side).map((entry) => entry.name),
    )
  }
  return grouped
}

const flattenBySideNames = (bySide: DebateParticipantsBySide<string>): string[] => {
  return cleanNameArray([...bySide.pro, ...bySide.con])
}

const legacyEntriesToBySide = (meta: LegacyMeta): DebateParticipantEntry[] => {
  const normalized: DebateParticipantEntry[] = []

  if (Array.isArray(meta.participantEntries) && meta.participantEntries.length > 0) {
    for (const raw of meta.participantEntries) {
      const name = cleanDisplayName(String(raw?.name ?? ''))
      if (!name) continue
      normalized.push({
        name,
        side: normalizeSide(raw?.side ?? null),
        userId: raw?.userId?.trim() || null,
        major: '',
        studentId: '',
        generation: '',
      })
    }
    if (normalized.length > 0) return normalized
  }

  const fromBySide: DebateParticipantEntry[] = []
  if (meta.participantsBySide) {
    for (const side of SIDES) {
      const names = Array.isArray(meta.participantsBySide[side])
        ? (meta.participantsBySide[side] as string[])
        : []
      for (const name of cleanNameArray(names.map((v) => String(v)))) {
        fromBySide.push({
          name,
          side,
          userId: null,
          major: '',
          studentId: '',
          generation: '',
        })
      }
    }
  }
  if (fromBySide.length > 0) return fromBySide

  const fallback = Array.isArray(meta.participants)
    ? cleanNameArray(meta.participants.map((v) => String(v)))
    : []
  return fallback.map((name) => ({
    name,
    side: 'pro',
    userId: null,
    major: '',
    studentId: '',
    generation: '',
  }))
}

const mergeEntries = (
  baseEntries: DebateParticipantEntry[],
  relationEntries: DebateParticipantEntry[],
): DebateParticipantEntry[] => {
  if (baseEntries.length === 0) return relationEntries
  if (relationEntries.length === 0) return baseEntries

  const merged: DebateParticipantEntry[] = [...baseEntries]

  for (const incoming of relationEntries) {
    const targetIndex = merged.findIndex((entry) => {
      if (incoming.userId && entry.userId) return incoming.userId === entry.userId
      if (incoming.userId || entry.userId) return false
      return (
        incoming.side === entry.side && incoming.name.toLowerCase() === entry.name.toLowerCase()
      )
    })

    if (targetIndex < 0) {
      merged.push(incoming)
      continue
    }

    merged[targetIndex] = {
      ...merged[targetIndex],
      ...incoming,
    }
  }

  const uniq = new Set<string>()
  return merged.filter((entry) => {
    const key = entry.userId ? `u:${entry.userId}` : `n:${entry.side}:${entry.name.toLowerCase()}`
    if (uniq.has(key)) return false
    uniq.add(key)
    return true
  })
}

const relationEntriesOf = (row: DebateRow): DebateParticipantEntry[] => {
  const entries: DebateParticipantEntry[] = []
  const uniq = new Set<string>()

  for (const participant of row.debate_participants ?? []) {
    const side = normalizeSide(participant.side)
    const userId = participant.user_id?.trim() || null
    const user = participant.users ?? undefined
    const name =
      cleanDisplayName(participant.participant_name ?? '') ||
      (userId ? displayUserName(user, userId) : '')
    if (!name) continue

    const dedupeKey = userId ? `u:${userId}` : `n:${side}:${name.toLowerCase()}`
    if (uniq.has(dedupeKey)) continue
    uniq.add(dedupeKey)

    entries.push({
      name,
      side,
      userId,
      major: user?.major?.trim() || '',
      studentId: user?.student_id?.trim() || '',
      generation: user?.generation?.trim() || '',
    })
  }

  return entries
}

const fetchDebates = async (): Promise<DebateAdminItem[]> => {
  const { data, error } = await supabase
    .from('debates')
    .select(DEBATE_SELECT)
    .order('debate_date', { ascending: true })
    .order('id', { referencedTable: 'debate_participants', ascending: true })
  if (error) throw new Error(error.message || '토론 목록을 불러오지 못했습니다.')
  return ((data ?? []) as unknown as DebateRow[]).map(mapDebate)
}

// 홈·예약 폼·타이머·기록 페이지가 같은 목록을 쓰므로 짧게 공유한다. 쓰기 작업은 캐시를 비운다.
let listCache: { expiresAt: number; promise: Promise<DebateAdminItem[]> } | null = null

const loadDebates = (fresh: boolean): Promise<DebateAdminItem[]> => {
  if (!fresh && listCache && listCache.expiresAt > Date.now()) return listCache.promise
  const promise = fetchDebates()
  const entry = { expiresAt: Date.now() + LIST_CACHE_TTL_MS, promise }
  listCache = entry
  promise.catch(() => {
    if (listCache === entry) listCache = null
  })
  return promise
}

const buildEntriesFromRow = (
  row: DebateRow,
  meta: LegacyMeta,
  relationEntries: DebateParticipantEntry[],
): DebateParticipantEntry[] => {
  const legacyEntries = legacyEntriesToBySide(meta)
  let baseEntries = legacyEntries

  if (
    baseEntries.length === 0 &&
    Array.isArray(row.participant_names) &&
    row.participant_names.length > 0
  ) {
    baseEntries = cleanNameArray(row.participant_names.map((v) => String(v))).map((name) => ({
      name,
      side: 'pro',
      userId: null,
      major: '',
      studentId: '',
      generation: '',
    }))
  }

  return mergeEntries(baseEntries, relationEntries)
}

const toLegacyMetaFromEntries = (
  debateType: DebateType,
  entries: DebateParticipantEntry[],
  videoUrl: string,
): LegacyMeta => {
  const participantsBySide = entriesToBySideNames(entries)
  return {
    debateType,
    participants: flattenBySideNames(participantsBySide),
    participantsBySide,
    participantEntries: entries.map((entry) => ({
      side: entry.side,
      name: entry.name,
      userId: entry.userId,
    })),
    videoUrl: videoUrl || undefined,
  }
}

const syncDebateParticipants = async (
  debateId: string,
  entries: DebateParticipantEntry[],
): Promise<void> => {
  const removed = await supabase.from('debate_participants').delete().eq('debate_id', debateId)
  if (removed.error) {
    throw new Error(`참가자 정보 저장에 실패했습니다: ${removed.error.message}`)
  }
  if (entries.length === 0) return

  const { error } = await supabase.from('debate_participants').insert(
    entries.map((entry) => ({
      debate_id: debateId,
      user_id: entry.userId,
      side: entry.side,
      participant_name: entry.name,
    })),
  )
  if (error) throw new Error(`참가자 정보 저장에 실패했습니다: ${error.message}`)
}

function mapDebate(row: DebateRow): DebateAdminItem {
  const { notes, meta } = parseLegacyMeta(row.notes)
  const participantEntries = buildEntriesFromRow(row, meta, relationEntriesOf(row))
  const participantsBySide = entriesToBySideNames(participantEntries)

  return {
    id: row.id,
    topic: row.topic_text,
    date: row.debate_date,
    debateType: inferDebateType(row, meta),
    videoUrl: normalizeVideoUrl(meta.videoUrl),
    winnerSide: row.winner_side === 'pro' || row.winner_side === 'con' ? row.winner_side : null,
    participants: flattenBySideNames(participantsBySide),
    participantsBySide,
    participantEntries,
    notes,
  }
}

export const listDebateItems = async (): Promise<DebateListItem[]> => {
  const items = await loadDebates(false)
  return items.map(({ notes: _notes, participantEntries: _participantEntries, ...item }) => item)
}

/** 관리 화면용. 항상 새로 불러온다. */
export const listDebateAdminItems = (): Promise<DebateAdminItem[]> => loadDebates(true)

const normalizeUpsertEntries = (input: DebateUpsertInput): DebateParticipantEntry[] => {
  const pro = normalizeInputParticipants('pro', input.participantsBySide.pro)
  const con = normalizeInputParticipants('con', input.participantsBySide.con)
  return [...pro, ...con]
}

const buildDebatePayload = (input: DebateUpsertInput, entries: DebateParticipantEntry[]) => {
  const topic = input.topic.trim()
  const date = input.date.trim()
  const rawVideoUrl = (input.videoUrl ?? '').trim()
  const videoUrl = normalizeVideoUrl(rawVideoUrl)
  if (!topic) throw new Error('논제를 입력해주세요.')
  if (!date) throw new Error('날짜를 입력해주세요.')
  if (rawVideoUrl && !videoUrl) throw new Error('영상 URL 형식이 올바르지 않습니다.')

  return {
    topic_text: topic,
    debate_date: date,
    debate_type: input.debateType,
    participant_names: flattenBySideNames(entriesToBySideNames(entries)),
    notes: buildStoredNotes(
      (input.notes ?? '').trim(),
      toLegacyMetaFromEntries(input.debateType, entries, videoUrl),
    ),
    winner_side: input.winnerSide ?? null,
  }
}

export const createDebateItem = async (input: DebateUpsertInput): Promise<void> => {
  const entries = normalizeUpsertEntries(input)
  const payload = buildDebatePayload(input, entries)

  const { data, error } = await supabase.from('debates').insert(payload).select('id').single()
  listCache = null
  if (error) throw new Error(error.message || '토론 생성에 실패했습니다.')

  await syncDebateParticipants(String(data.id), entries)
}

export const updateDebateItem = async (id: string, input: DebateUpsertInput): Promise<void> => {
  const entries = normalizeUpsertEntries(input)
  const payload = buildDebatePayload(input, entries)

  const { error } = await supabase.from('debates').update(payload).eq('id', id)
  listCache = null
  if (error) throw new Error(error.message || '토론 수정에 실패했습니다.')

  await syncDebateParticipants(id, entries)
}

export const deleteDebateItem = async (id: string): Promise<void> => {
  const { error } = await supabase.from('debates').delete().eq('id', id)
  listCache = null
  if (error) throw new Error(error.message || '토론 삭제에 실패했습니다.')
}

const mapToCandidate = (row: UserRow): MemberSearchCandidate => {
  return {
    id: row.id,
    name: row.name?.trim() || row.email?.split('@')[0] || '이름 미입력',
    major: row.major?.trim() || '',
    studentId: row.student_id?.trim() || '',
    generation: row.generation?.trim() || '',
  }
}

const queryMemberCandidates = async (
  keyword: string,
  limit: number,
): Promise<MemberSearchCandidate[]> => {
  const { data, error } = await supabase
    .from('users')
    .select(USER_COLUMNS)
    .ilike('name', `%${keyword}%`)
    .order('name', { ascending: true })
    .limit(limit)
  if (error) throw new Error(error.message || '회원 이름 검색에 실패했습니다.')

  const candidates = ((data ?? []) as UserRow[]).map(mapToCandidate)

  candidates.sort((a, b) => {
    const aStarts = a.name.startsWith(keyword) ? 0 : 1
    const bStarts = b.name.startsWith(keyword) ? 0 : 1
    if (aStarts !== bStarts) return aStarts - bStarts
    return a.name.localeCompare(b.name, 'ko')
  })

  return candidates
}

export const searchMemberCandidatesByName = async (
  rawKeyword: string,
  limit = 8,
): Promise<MemberSearchCandidate[]> => {
  const keyword = rawKeyword.trim()
  if (!keyword) return []
  return queryMemberCandidates(keyword, Math.max(1, Math.min(limit, 20)))
}
