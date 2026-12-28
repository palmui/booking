# Palm UI Booking

Native appointment and time-slot selection from application-provided availability. Supports week and month views, civil dates and a confirmation callback; no network booking is performed.

## Setup

This README describes the 0.1.0 source package. Obtain matching source-built archives of core, tokens, styles, popover, date-picker and booking, together with the compatible calendar engine. See the [pinned package build order](https://github.com/palmui/palmui.github.io/blob/main/scripts/bootstrap.mjs). Registry availability is not assumed.

```ts
import '@palmui/tokens/palm.css';
import '@palmui/styles/index.css';
import '@palmui/date-picker/styles.css';
import '@palmui/popover/dropdown-menu.css';
import '@palmui/booking/styles.css';
```

Given a connected `<div id="booking"></div>`:

```ts
import { mountAppointmentBooking } from '@palmui/booking';

const booking = mountAppointmentBooking(document.querySelector<HTMLElement>('#booking')!, {
  days: [{ date: '2026-12-10', slots: [{ id: 'morning', label: '10:00' }] }],
  initialDate: '2026-12-10', timeZone: 'Europe/Stockholm',
  locale: 'en', showConfirm: true,
  onConfirm: request => console.log(request),
});
// On teardown: booking.destroy();
```

## Model API

| Function | Contract |
| --- | --- |
| `timeSlotColumns(columns = 3)` | Normalizes a column count to 1–6. |
| `selectedTimeSlot(slots, id)` | Returns the enabled matching slot or undefined. |
| `hasAvailableSlots(slots)` | Tests for any enabled slot. |
| `createBookingIndex(days)` | Returns date-ordered availability, lookup maps, enabled dates and first/last dates. |
| `bookingWeek(index, selection, initialDate?, weekStartsOn = 1)` | Returns the first representable local date of the selected/initial/first available nominal week, or undefined. |
| `bookingWeekBounds(index, week, weekStartsOn = 1)` | Returns previous/next navigation availability. |
| `bookingWeekDates(week, weekStartsOn?)` | Returns representable dated keys in the nominal week, omitting unavailable local civil days and unsupported years. Without a week returns an empty array. Omit the second argument to start on the supplied date's weekday, or pass the same configured weekday as `bookingWeek` (including 1 for Monday). |
| `shiftBookingWeek(week, direction, weekStartsOn = 1)` | Moves to the adjacent nominal week (`direction` is -1 or 1), using its first representable local date. |
| `selectBookingDate(index, selection, date, locked = false)` | Selects an available date and clears its slot; invalid or locked changes retain the selection. |
| `selectBookingTime(index, selection, id, locked = false)` | Selects an enabled slot or clears it with null; invalid or locked changes retain the selection. |
| `bookingRequest(index, selection, timeZone?, locked = false)` | Returns a validated request or undefined; performs no reservation. |
| `bookingLabels(locale = 'ru', labels?)` | Returns localized labels with overrides. |

`TimeSlot`: required string id and label; optional description and disabled. A `BookingDay` has a civil YYYY-MM-DD date and readonly slots. An `AppointmentSelection` contains date and nullable slotId. An `AppointmentRequest` contains date, the selected slot and optional timeZone. The application must revalidate availability when booking.

## Native bindings

- `mountTimeSlotPicker(host, options)` takes slots, label/emptyLabel/unavailableLabel, variant (soft/solid), layout (grid/list), columns, disabled/required, name/form, optional value, `onChange(value)` and `renderSlot({slot, selected}, document)`. Duplicate slot IDs throw RangeError. Returns readonly element/value, partial update and destroy; supports native radio controls and form reset.
- `mountAppointmentBooking(host, options)` takes days, initialDate, locale, timeZone, weekStartsOn, showConfirm, disabled, pending, error, partial labels, optional value, week/month view, onChange, onConfirm and renderSlot. Returns readonly element/value, partial update and destroy. The selection getter returns a defensive snapshot. Confirm emits a validated request only. Month view requires the compatible editable date-picker field.

Time-slot reset restores the original selection only if the slot still exists and is enabled; otherwise it clears the selection and notifies once if the value changed. It never picks an alternative automatically. A later reset can restore the original slot if it becomes available again. Programmatic updates are silent. After relocating a mounted picker into another document or shadow root, call `binding.update({})` (or any ordinary update) before resetting its new form if no slot has been selected in that tree yet. Rebinding itself is silent and preserves the original reset baseline. The first user selection also rebinds automatically. Destroy removes the owned subtree and releases its resources.

[Booking guide](https://github.com/palmui/palmui.github.io/blob/main/docs/components/booking.md) · [Vue adapter](https://github.com/palmui/vue/tree/main/packages/booking). The gallery uses pinned dependencies, which may differ from the current source.

MIT — [license](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md).
