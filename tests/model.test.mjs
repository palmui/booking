import test from 'node:test';import assert from 'node:assert/strict';import {createBookingIndex,bookingWeek,formatCivilDate,selectBookingDate,selectBookingTime,bookingRequest,timeSlotColumns,bookingLabels,bookingWeekBounds,bookingWeekDates} from '../dist/index.js';
const index=()=>createBookingIndex([{date:'2026-01-02',slots:[{id:'a',label:'10:00',disabled:true}]},{date:'2025-12-30',slots:[{id:'b',label:'09:00'}]},{date:'2025-02-29',slots:[]}]);
test('civil schedule sorts valid dates and bounds the week without timezone shifts',()=>{const data=index();assert.deepEqual(data.ordered.map(d=>d.date),['2025-12-30','2026-01-02']);assert.deepEqual([...data.enabled],['2025-12-30']);assert.equal(formatCivilDate(bookingWeek(data,null,'2026-04-01')),'2025-12-29');});
test('date and time selection rejects unavailable or locked state, never confirms a stale slot',()=>{const data=index();assert.equal(selectBookingDate(data,null,'2026-01-02'),null);const selected=selectBookingDate(data,null,'2025-12-30');assert.deepEqual(selected,{date:'2025-12-30',slotId:null});assert.equal(selectBookingTime(data,selected,'missing'),selected);const ready=selectBookingTime(data,selected,'b');assert.equal(bookingRequest(data,ready,'Europe/Stockholm').slot.id,'b');assert.equal(bookingRequest(data,ready,'UTC',true),undefined);assert.equal(bookingRequest(createBookingIndex([]),ready),undefined);});
test('duplicate identifiers are rejected rather than silently overwritten',()=>{assert.throws(()=>createBookingIndex([{date:'2026-01-01',slots:[]},{date:'2026-01-01',slots:[]}]),RangeError);assert.throws(()=>createBookingIndex([{date:'2026-01-01',slots:[{id:'a',label:'1'},{id:'a',label:'2'}]}]),RangeError);});
test('columns are bounded and locale labels can be overridden',()=>{assert.equal(timeSlotColumns(Infinity),3);assert.equal(timeSlotColumns(99),6);assert.equal(timeSlotColumns(-10),1);assert.equal(bookingLabels('en',{confirm:'Book'}).confirm,'Book');assert.equal(bookingLabels('ru').date,'Дата записи');});

test('week navigation has bounded availability and handles supported calendar years',()=>{const data=index();const week=bookingWeek(data,null);assert.deepEqual(bookingWeekBounds(data,week),{previous:false,next:false});assert.equal(bookingWeekDates(week).length,7);assert.equal(bookingWeekDates(undefined).length,0);});

test('clearing an appointment time keeps its date and prevents confirmation',()=>{
 const data=index(),ready={date:'2025-12-30',slotId:'b'};
 const cleared=selectBookingTime(data,ready,null);
 assert.deepEqual(cleared,{date:'2025-12-30',slotId:null});
 assert.equal(bookingRequest(data,cleared),undefined);
 assert.equal(selectBookingTime(data,ready,null,true),ready);
 assert.equal(selectBookingTime(data,cleared,null),cleared);
});
