export type ReservationFeedback = { type: 'success' | 'error'; message: string } | null

export type ReservationScheduleMode = 'none' | 'debate' | 'custom'

export type ReservationFormState = {
  name: string
  scheduleMode: ReservationScheduleMode
  debateId: string
  customPurpose: string
  allowSimultaneous: boolean
}

export type ReservationDetailState = {
  reservationId: string
  dateKey: string
  startLabel: string
  endLabel: string
  name: string
  title: string
  reservedBy: string | null
}

export const buildInitialReservationForm = (): ReservationFormState => ({
  name: '',
  scheduleMode: 'none',
  allowSimultaneous: false,
  debateId: '',
  customPurpose: '',
})
