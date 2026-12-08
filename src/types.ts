export interface TimeSlot {
  id: string
  label: string
  description?: string | undefined
  disabled?: boolean | undefined
}

export interface TimeSlotPickerProps {
  slots: readonly TimeSlot[]
  label?: string | undefined
  emptyLabel?: string | undefined
  unavailableLabel?: string | undefined
  variant?: 'soft' | 'solid' | undefined
  layout?: 'grid' | 'list' | undefined
  columns?: number | undefined
  disabled?: boolean | undefined
  required?: boolean | undefined
  name?: string | undefined
  form?: string | undefined
}

export interface BookingDay {
  /** Civil date in YYYY-MM-DD, in the schedule's time zone. */
  date: string
  slots: readonly TimeSlot[]
}

export interface AppointmentSelection {
  date: string
  slotId: string | null
}

export interface AppointmentRequest {
  date: string
  slot: TimeSlot
  timeZone?: string | undefined
}

export interface AppointmentBookingLabels {
  date: string
  time: string
  previousWeek: string
  nextWeek: string
  empty: string
  unavailable: string
  chooseDate: string
  confirm: string
  pending: string
}

export interface AppointmentBookingProps {
  days: readonly BookingDay[];
  initialDate?: string | undefined;
  locale?: string | undefined;
  timeZone?: string | undefined;
  weekStartsOn?: number | undefined;
  showConfirm?: boolean | undefined;
  disabled?: boolean | undefined;
  pending?: boolean | undefined;
  error?: string | undefined;
  labels?: Partial<AppointmentBookingLabels> | undefined;
}
