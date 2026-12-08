# Palm UI Booking

Independent appointment selection, date indexing and availability contracts; native `mountTimeSlotPicker(host, options)` with keyed native radio controls, form reset and silent `update`. `bookingRequest` validates the selected available slot and returns a request to the application; it never creates an appointment. The civil-date helpers are shared with `@palmui/date-picker/civil`.

Load `@palmui/tokens/palm.css`, `@palmui/styles/index.css` and `@palmui/booking/styles.css`. AppointmentBooking's Vue composition and full native calendar shell are separate adapters built on this model.

## Appointment booking

`mountAppointmentBooking(host, options)` renders week or month availability with the same model as the Vue adapter, reusing native TimeSlotPicker and the inline calendar. Pass `value`, `view`, `onChange` and `onConfirm`. Use `update(partial)` for silent application changes; `value` returns a defensive snapshot. Confirm only emits a validated request (including the supplied time zone), never reserves a slot remotely. Import `@palmui/date-picker/styles.css` in addition to the booking stylesheet. `destroy()` removes only the owned section and releases its children.

The month view reuses the full inline Palm date field rather than a second calendar layout. It requires the date-picker dependency's editable-field exports.
