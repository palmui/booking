import test from 'node:test';
import assert from 'node:assert/strict';
import {
  timeSlotColumns, selectedTimeSlot, hasAvailableSlots, createBookingIndex, bookingWeek, bookingWeekDates,
  bookingWeekBounds, shiftBookingWeek, formatCivilDate, parseCivilDate, selectBookingDate, selectBookingTime,
  bookingRequest, bookingLabels,
} from '../dist/index.js';

const morning = Object.freeze({ id: 'morning', label: '09:00', description: 'First appointment' });
const blocked = Object.freeze({ id: 'blocked', label: '10:00', disabled: true });
const later = Object.freeze({ id: 'morning', label: '11:00', disabled: false });
const days = Object.freeze([
  Object.freeze({ date: '2026-01-22', slots: Object.freeze([later]) }),
  Object.freeze({ date: '2026-01-14', slots: Object.freeze([blocked]) }),
  Object.freeze({ date: '2026-01-06', slots: Object.freeze([blocked, morning]) }),
  Object.freeze({ date: '2026-01-07', slots: Object.freeze([]) }),
  Object.freeze({ date: '2026-02-30', slots: Object.freeze([morning]) }),
]);

test('booking index retains valid unavailable days and original slots while ordering civil dates', () => {
  const index = createBookingIndex(days);
  assert.deepEqual(index.ordered.map(day => day.date), ['2026-01-06', '2026-01-07', '2026-01-14', '2026-01-22']);
  assert.deepEqual([...index.byDate.keys()], ['2026-01-06', '2026-01-07', '2026-01-14', '2026-01-22']);
  assert.deepEqual([...index.enabled], ['2026-01-06', '2026-01-22']);
  assert.equal(index.byDate.get('2026-01-06'), days[2].slots);
  assert.equal(index.byDate.get('2026-01-22'), days[0].slots);
  assert.equal(index.byDate.has('2026-02-30'), false);
  assert.equal(formatCivilDate(index.first), '2026-01-06');
  assert.equal(formatCivilDate(index.last), '2026-01-22');
  assert.equal(days[0].date, '2026-01-22');
  const empty = createBookingIndex([]);
  assert.deepEqual(empty.ordered, []);
  assert.deepEqual([...empty.enabled], []);
  assert.equal(empty.first, undefined);
  assert.equal(empty.last, undefined);
});

test('slot helpers recognize availability without treating disabled or missing IDs as selected', () => {
  const slots = [blocked, morning, { ...later, id: 'later' }];
  assert.equal(selectedTimeSlot(slots, 'morning'), morning);
  for (const id of ['blocked', 'unknown', null, undefined]) assert.equal(selectedTimeSlot(slots, id), undefined);
  assert.equal(selectedTimeSlot([], 'morning'), undefined);
  assert.equal(hasAvailableSlots(slots), true);
  assert.equal(hasAvailableSlots([later]), true);
  assert.equal(hasAvailableSlots([blocked]), false);
  assert.equal(hasAvailableSlots([]), false);
  for (const [value, expected] of [[undefined, 3], [NaN, 3], [-Infinity, 3], [Infinity, 3], [0, 1], [1.49, 1], [1.5, 2], [4.6, 5], [6.8, 6]]) {
    assert.equal(timeSlotColumns(value), expected, String(value));
  }
});

test('changing a date clears a previous slot; unchanged, unavailable and locked date requests are silent', () => {
  const index = createBookingIndex(days), selected = Object.freeze({ date: '2026-01-06', slotId: 'morning' });
  assert.equal(selectBookingDate(index, selected, '2026-01-06'), selected);
  assert.equal(selectBookingDate(index, selected, '2026-01-22', true), selected);
  assert.equal(selectBookingDate(index, null, '2026-01-22', true), null);
  for (const date of ['2026-01-07', '2026-01-14', '2026-02-30', '2026-01-23']) {
    assert.equal(selectBookingDate(index, selected, date), selected, date);
  }
  assert.deepEqual(selectBookingDate(index, selected, '2026-01-22'), { date: '2026-01-22', slotId: null });
  assert.deepEqual(selected, { date: '2026-01-06', slotId: 'morning' });
});

test('appointment requests retain the exact current slot and reject stale, locked and disabled selections', () => {
  const index = createBookingIndex(days), selected = Object.freeze({ date: '2026-01-06', slotId: null });
  assert.equal(selectBookingTime(index, null, 'morning'), null);
  assert.equal(selectBookingTime(index, selected, 'blocked'), selected);
  assert.equal(selectBookingTime(index, selected, 'morning', true), selected);
  const ready = selectBookingTime(index, selected, 'morning');
  assert.deepEqual(ready, { date: selected.date, slotId: 'morning' });
  assert.equal(selectBookingTime(index, ready, 'morning'), ready);
  const request = bookingRequest(index, ready, 'Europe/Stockholm');
  assert.deepEqual(request, { date: selected.date, slot: morning, timeZone: 'Europe/Stockholm' });
  assert.equal(request.slot, morning);
  assert.deepEqual(bookingRequest(index, { date: '2026-01-22', slotId: 'morning' }), { date: '2026-01-22', slot: later, timeZone: undefined });
  for (const invalid of [null, selected, { date: selected.date, slotId: 'blocked' }, { date: '2026-01-14', slotId: 'morning' }, { date: '2026-01-23', slotId: 'morning' }]) {
    assert.equal(bookingRequest(index, invalid), undefined);
  }
  const refreshed = createBookingIndex([{ date: ready.date, slots: [{ ...morning, disabled: true }] }]);
  assert.equal(bookingRequest(refreshed, ready), undefined);
});

test('booking week gives precedence to selected civil date, clamps both bounds and respects the configured weekday', () => {
  const index = createBookingIndex(days), key = date => formatCivilDate(date);
  const week = (selected, initial, start) => bookingWeek(index, selected ? { date: selected, slotId: null } : null, initial, start);
  assert.equal(key(week('2026-01-14', '2026-01-22')), '2026-01-12');
  assert.equal(key(week('not a date', '2026-01-22')), '2026-01-19');
  assert.equal(key(week(null, 'not a date')), '2026-01-05');
  assert.equal(key(week('2025-12-01', '2026-01-22')), '2026-01-05');
  assert.equal(key(week('2026-02-01')), '2026-01-19');
  assert.equal(key(week('2026-01-14', undefined, 0)), '2026-01-11');
  assert.deepEqual(bookingWeekBounds(index, week('2026-01-06')), { previous: false, next: true });
  assert.deepEqual(bookingWeekBounds(index, week('2026-01-14')), { previous: true, next: true });
  assert.deepEqual(bookingWeekBounds(index, week('2026-01-22')), { previous: true, next: false });
  assert.deepEqual(bookingWeekBounds(index, undefined), { previous: false, next: false });
  const empty = createBookingIndex([]);
  assert.equal(bookingWeek(empty, null), undefined);
  assert.equal(key(bookingWeek(empty, null, '2026-01-14')), '2026-01-12');
  assert.deepEqual(bookingWeekBounds(empty, week('2026-01-06')), { previous: false, next: false });
  assert.deepEqual(bookingWeekDates(week('2026-01-14', undefined, 0), 0).map(day => day.key), ['2026-01-11', '2026-01-12', '2026-01-13', '2026-01-14', '2026-01-15', '2026-01-16', '2026-01-17']);
  for (const direction of [0, 2, NaN]) assert.throws(() => shiftBookingWeek(parseCivilDate('2026-01-14'), direction), RangeError);
  assert.throws(() => bookingWeekDates(new Date(NaN)), RangeError);
  assert.throws(() => shiftBookingWeek(new Date(NaN), 1), RangeError);
});

test('booking labels choose the locale family and preserve explicit overrides independently', () => {
  const russian = { date: 'Дата записи', time: 'Время записи', previousWeek: 'Предыдущая неделя', nextWeek: 'Следующая неделя', empty: 'Нет доступных слотов', unavailable: 'Недоступно', chooseDate: 'Выберите дату записи', confirm: 'Подтвердить запись', pending: 'Подтверждение…' };
  const english = { date: 'Appointment date', time: 'Appointment time', previousWeek: 'Previous week', nextWeek: 'Next week', empty: 'No available times', unavailable: 'Unavailable', chooseDate: 'Choose an appointment date', confirm: 'Confirm appointment', pending: 'Confirming…' };
  for (const locale of [undefined, 'ru', 'ru-RU', 'RU']) assert.deepEqual(bookingLabels(locale), russian);
  for (const locale of ['en', 'en-GB', 'ruby', 'sv-SE']) assert.deepEqual(bookingLabels(locale), english);
  const overrides = Object.freeze({ date: '', confirm: 'Book now', pending: 'Submitting' });
  assert.deepEqual(bookingLabels('en', overrides), { ...english, ...overrides });
  assert.deepEqual(bookingLabels('ru', overrides), { ...russian, ...overrides });
  assert.deepEqual(bookingLabels('en'), english);
});
