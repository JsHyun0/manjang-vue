import { ref } from 'vue'
import {
  createDebateItem,
  updateDebateItem,
  type DebateAdminItem,
  type DebateParticipantInput,
  type DebateParticipantsBySide,
  type DebateSide,
  type DebateType,
} from '@/lib/debates'
import { toastError } from '@/lib/feedback'

/**
 * 토론 관리 페이지의 폼 상태·검증·저장.
 * 목록 조회와 삭제는 뷰(DebateManage.vue)가 맡고, 저장이 끝나면 onSaved로 알려준다.
 */

export type FormParticipant = {
  name: string
  userId: string | null
  major: string
  studentId: string
  generation: string
}

export type DebateFormState = {
  topic: string
  date: string
  debateType: DebateType
  videoUrl: string
  winnerSide: '' | DebateSide
  participantsBySide: DebateParticipantsBySide<FormParticipant>
  notes: string
}

export const DEBATE_SIDES: DebateSide[] = ['pro', 'con']

export const sideLabel = (side: DebateSide): string => (side === 'pro' ? '찬성 측' : '반대 측')

const buildEmptyForm = (): DebateFormState => ({
  topic: '',
  date: '',
  debateType: '자유토론',
  videoUrl: '',
  winnerSide: '',
  participantsBySide: { pro: [], con: [] },
  notes: '',
})

const manualParticipant = (name: string): FormParticipant => ({
  name,
  userId: null,
  major: '',
  studentId: '',
  generation: '',
})

const serializeParticipants = (entries: FormParticipant[]): DebateParticipantInput[] => {
  const out: DebateParticipantInput[] = []
  const uniq = new Set<string>()

  for (const entry of entries) {
    const name = entry.name.trim()
    if (!name) continue

    const userId = entry.userId?.trim() || null
    const dedupeKey = userId ? `u:${userId}` : `n:${name.toLowerCase()}`
    if (uniq.has(dedupeKey)) continue
    uniq.add(dedupeKey)

    out.push({ name, userId })
  }

  return out
}

export function useDebateForm(options: { onSaved: () => Promise<void> | void }) {
  const form = ref<DebateFormState>(buildEmptyForm())
  const editingId = ref<string | null>(null)
  const submitting = ref(false)
  // 폼을 새로 채우거나 비울 때마다 올린다. 참가자 검색창이 이 값을 key로 써서 입력·후보를 함께 비운다.
  const resetKey = ref(0)

  const findSideOfUser = (userId: string): DebateSide | null => {
    for (const side of DEBATE_SIDES) {
      if (form.value.participantsBySide[side].some((item) => item.userId === userId)) return side
    }
    return null
  }

  const addParticipant = (side: DebateSide, participant: FormParticipant) => {
    const name = participant.name.trim()
    if (!name) return

    if (participant.userId) {
      const existingSide = findSideOfUser(participant.userId)
      if (existingSide) {
        toastError(`이미 ${sideLabel(existingSide)}에 등록된 회원입니다.`)
        return
      }
    } else {
      const duplicateManual = form.value.participantsBySide[side].some(
        (item) => !item.userId && item.name.trim().toLowerCase() === name.toLowerCase(),
      )
      if (duplicateManual) {
        toastError('같은 이름의 직접 입력 참가자가 이미 등록되어 있습니다.')
        return
      }
    }

    form.value.participantsBySide[side].push({
      name,
      userId: participant.userId || null,
      major: participant.major?.trim() || '',
      studentId: participant.studentId?.trim() || '',
      generation: participant.generation?.trim() || '',
    })
  }

  const removeParticipant = (side: DebateSide, index: number) => {
    form.value.participantsBySide[side].splice(index, 1)
  }

  const participantsFromDebate = (debate: DebateAdminItem, side: DebateSide): FormParticipant[] => {
    const entries = debate.participantEntries
      .filter((participant) => participant.side === side)
      .map((participant) => ({
        name: participant.name,
        userId: participant.userId,
        major: participant.major,
        studentId: participant.studentId,
        generation: participant.generation,
      }))
    // 구버전 데이터는 이름만 있다
    if (entries.length === 0) return debate.participantsBySide[side].map(manualParticipant)
    return entries
  }

  const startEdit = (debate: DebateAdminItem) => {
    editingId.value = debate.id
    form.value = {
      topic: debate.topic,
      date: debate.date,
      debateType: debate.debateType,
      videoUrl: debate.videoUrl ?? '',
      winnerSide: debate.winnerSide ?? '',
      participantsBySide: {
        pro: participantsFromDebate(debate, 'pro'),
        con: participantsFromDebate(debate, 'con'),
      },
      notes: debate.notes ?? '',
    }
    resetKey.value += 1
  }

  const resetForm = () => {
    editingId.value = null
    form.value = buildEmptyForm()
    resetKey.value += 1
  }

  const submitForm = async () => {
    const { pro, con } = form.value.participantsBySide
    if (pro.length === 0 || con.length === 0) {
      toastError('찬성 측과 반대 측 참가자를 각각 1명 이상 등록해주세요.')
      return
    }

    submitting.value = true
    try {
      const payload = {
        topic: form.value.topic,
        date: form.value.date,
        debateType: form.value.debateType,
        participantsBySide: {
          pro: serializeParticipants(pro),
          con: serializeParticipants(con),
        },
        notes: form.value.notes,
        videoUrl: form.value.videoUrl,
        winnerSide: form.value.winnerSide || null,
      }

      if (editingId.value) {
        await updateDebateItem(editingId.value, payload)
      } else {
        await createDebateItem(payload)
      }

      await options.onSaved()
      resetForm()
    } catch (error: any) {
      toastError(error?.message || '저장 중 오류가 발생했습니다.')
    } finally {
      submitting.value = false
    }
  }

  return {
    form,
    editingId,
    submitting,
    resetKey,
    addParticipant,
    removeParticipant,
    startEdit,
    resetForm,
    submitForm,
  }
}
