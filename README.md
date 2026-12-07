# Palm UI Booking

Independent appointment selection, date indexing and availability contracts; native `mountTimeSlots(host, options)` with keyed native radio controls, form reset and silent `update`. `bookingRequest` validates the selected available slot and returns a request to the application; it never creates an appointment. The civil-date helpers are shared with `@palmui/date-picker/civil`.

Load `@palmui/tokens/palm.css`, `@palmui/styles/index.css` and `@palmui/booking/styles.css`. AppointmentBooking's Vue composition and full native calendar shell are separate adapters built on this model.
