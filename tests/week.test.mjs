import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
const moduleUrl=new URL('../dist/index.js',import.meta.url).href;
function inZone(zone,code){
  const result=spawnSync(process.execPath,['--input-type=module','-e',
    'import assert from "node:assert/strict"; import * as booking from '+JSON.stringify(moduleUrl)+';'+
    'const {createBookingIndex,bookingWeek,bookingWeekDates,bookingWeekBounds,parseCivilDate,formatCivilDate}=booking;'+
    "const data=createBookingIndex(['2011-12-23','2011-12-29','2011-12-31','2012-01-06'].map(date=>({date,slots:[{id:'slot',label:'10:00'}]})));"+
    'const keys=(date,start)=>bookingWeekDates(date,start).map(day=>day.key);'+
    'const week=(date,start)=>bookingWeek(data,{date,slotId:null},undefined,start);'+code],
    {env:{...process.env,TZ:zone},encoding:'utf8',timeout:5000});
  assert.equal(result.status,0,result.stderr||String(result.error));
}
test('Monday week omits the skipped civil day without moving other dates',()=>inZone('Pacific/Apia',`
  assert.deepEqual(keys(week('2011-12-31',1),1),['2011-12-26','2011-12-27','2011-12-28','2011-12-29','2011-12-31','2012-01-01']);
`));
test('a skipped Friday week start keeps the nominal Friday through Thursday interval',()=>inZone('Pacific/Apia',`
  const w=week('2011-12-31',5);
  assert.equal(formatCivilDate(w),'2011-12-31');
  assert.deepEqual(keys(w,5),['2011-12-31','2012-01-01','2012-01-02','2012-01-03','2012-01-04','2012-01-05']);
  assert.deepEqual(bookingWeekBounds(data,w,5),{previous:true,next:true});
`));
test('a skipped last day leaves the previous six days intact',()=>inZone('Pacific/Apia',`
  assert.deepEqual(keys(week('2011-12-29',6),6),['2011-12-24','2011-12-25','2011-12-26','2011-12-27','2011-12-28','2011-12-29']);
`));
test('week navigation crosses the skipped start and round trips',()=>inZone('Pacific/Apia',`
  const first=week('2011-12-23',5),middle=booking.shiftBookingWeek(first,1,5),last=booking.shiftBookingWeek(middle,1,5);
  assert.equal(formatCivilDate(middle),'2011-12-31');
  assert.equal(formatCivilDate(last),'2012-01-06');
  assert.equal(formatCivilDate(booking.shiftBookingWeek(last,-1,5)),'2011-12-31');
  assert.equal(formatCivilDate(booking.shiftBookingWeek(middle,-1,5)),'2011-12-23');
  assert.deepEqual(bookingWeekBounds(data,first,5),{previous:false,next:true});
  assert.deepEqual(bookingWeekBounds(data,last,5),{previous:true,next:false});
`));
test('week bounds ignore time of day',()=>inZone('Pacific/Apia',`
  const first=week('2011-12-23',5);first.setHours(23);
  const last=week('2012-01-06',5);last.setHours(0);
  assert.deepEqual(bookingWeekBounds(data,first,5),{previous:false,next:true});
  assert.deepEqual(bookingWeekBounds(data,last,5),{previous:true,next:false});
`));
test('legacy one-argument week dates preserve the supplied weekday',()=>inZone('Pacific/Apia',`
  assert.deepEqual(keys(parseCivilDate('2012-01-04')),['2012-01-04','2012-01-05','2012-01-06','2012-01-07','2012-01-08','2012-01-09','2012-01-10']);
`));
test('year boundaries expose only supported civil dates',()=>inZone('UTC',`
  for(const [date,expected] of [
    ['0000-01-01',['0000-01-01','0000-01-02']],
    ['9999-12-31',['9999-12-27','9999-12-28','9999-12-29','9999-12-30','9999-12-31']]
  ]){
    const schedule=createBookingIndex([{date,slots:[{id:'one',label:'09:00'}]}]);
    assert.deepEqual(keys(bookingWeek(schedule,null),1),expected);
  }
`));

test('week dates remain civil across spring and autumn clock changes in different zones',()=>{
 const cases=[
  ['Europe/Stockholm','2026-03-29',['2026-03-23','2026-03-24','2026-03-25','2026-03-26','2026-03-27','2026-03-28','2026-03-29'],'2026-03-30','2026-03-16'],
  ['Europe/Stockholm','2026-10-25',['2026-10-19','2026-10-20','2026-10-21','2026-10-22','2026-10-23','2026-10-24','2026-10-25'],'2026-10-26','2026-10-12'],
  ['America/New_York','2026-03-08',['2026-03-02','2026-03-03','2026-03-04','2026-03-05','2026-03-06','2026-03-07','2026-03-08'],'2026-03-09','2026-02-23'],
  ['America/New_York','2026-11-01',['2026-10-26','2026-10-27','2026-10-28','2026-10-29','2026-10-30','2026-10-31','2026-11-01'],'2026-11-02','2026-10-19'],
 ];
 for(const [zone,date,expected,after,before] of cases){
  inZone(zone,`
   const empty=createBookingIndex([]);
   const w=bookingWeek(empty,null,${JSON.stringify(date)},1);
   const expected=${JSON.stringify(expected)};
   const entries=bookingWeekDates(w,1);
   assert.deepEqual(entries.map(day=>day.key),expected);
   assert.deepEqual(entries.map(day=>formatCivilDate(day.date)),expected);
   assert.deepEqual(entries.map(day=>day.date.getDay()),[1,2,3,4,5,6,0]);
   assert.equal(formatCivilDate(booking.shiftBookingWeek(w,1,1)),${JSON.stringify(after)});
   assert.equal(formatCivilDate(booking.shiftBookingWeek(w,-1,1)),${JSON.stringify(before)});
   assert.equal(formatCivilDate(booking.shiftBookingWeek(booking.shiftBookingWeek(w,1,1),-1,1)),expected[0]);
   assert.equal(formatCivilDate(booking.shiftBookingWeek(booking.shiftBookingWeek(w,-1,1),1,1)),expected[0]);
  `);
 }
});
