import { parseCivilDate, formatCivilDate, shiftCivilDate, startOfCivilWeek, normalizeWeekStart } from '@palmui/date-picker/civil';
import type { TimeSlot, BookingDay, AppointmentSelection, AppointmentRequest, AppointmentBookingLabels } from './types.js';
export { parseCivilDate, formatCivilDate, shiftCivilDate, startOfCivilWeek, normalizeWeekStart };
export function timeSlotColumns(columns=3){return Number.isFinite(columns)?Math.max(1,Math.min(6,Math.round(columns))):3;}
export function selectedTimeSlot(slots:readonly TimeSlot[],id:string|null|undefined){return slots.find(slot=>slot.id===id&&!slot.disabled);}
export function hasAvailableSlots(slots:readonly TimeSlot[]){return slots.some(slot=>!slot.disabled);}
export interface BookingIndex {
  readonly ordered:readonly BookingDay[];
  readonly byDate:ReadonlyMap<string,readonly TimeSlot[]>;
  readonly enabled:ReadonlySet<string>;
  readonly first:Date|undefined;
  readonly last:Date|undefined;
}
/** Only valid civil dates participate. Duplicate dates or slot IDs would be ambiguous. */
export function createBookingIndex(days:readonly BookingDay[]):BookingIndex {
  const ordered=days.filter(day=>parseCivilDate(day.date)).slice().sort((a,b)=>a.date.localeCompare(b.date));
  const byDate=new Map<string,readonly TimeSlot[]>(),enabled=new Set<string>();
  for(const day of ordered){
    if(byDate.has(day.date))throw new RangeError('Duplicate booking date: '+day.date);
    const ids=new Set<string>();
    for(const slot of day.slots){if(ids.has(slot.id))throw new RangeError('Duplicate time slot: '+slot.id);ids.add(slot.id);}
    byDate.set(day.date,day.slots);if(hasAvailableSlots(day.slots))enabled.add(day.date);
  }
  return {ordered,byDate,enabled,first:parseCivilDate(ordered[0]?.date),last:parseCivilDate(ordered.at(-1)?.date)};
}
export function bookingWeek(index:BookingIndex,selection:AppointmentSelection|null|undefined,initialDate?:string,weekStartsOn=1):Date|undefined{
  const date=parseCivilDate(selection?.date)??parseCivilDate(initialDate)??index.first;
  if(!date)return;
  const bounded=index.first&&date<index.first?index.first:index.last&&date>index.last?index.last:date;
  return weekAnchor(bounded,0,weekStartsOn);
}
export function selectBookingDate(index:BookingIndex,selection:AppointmentSelection|null,date:string,locked=false):AppointmentSelection|null{
  if(locked||selection?.date===date||!index.enabled.has(date))return selection;
  return {date,slotId:null};
}
export function selectBookingTime(index:BookingIndex,selection:AppointmentSelection|null,id:string|null,locked=false):AppointmentSelection|null{
  if(locked||!selection||selection.slotId===id)return selection;
  if(id!==null&&!selectedTimeSlot(index.byDate.get(selection.date)??[],id))return selection;
  return {date:selection.date,slotId:id};
}
export function bookingRequest(index:BookingIndex,selection:AppointmentSelection|null,timeZone?:string,locked=false):AppointmentRequest|undefined{
  if(locked||!selection)return;
  const slot=selectedTimeSlot(index.byDate.get(selection.date)??[],selection.slotId);
  if(slot)return {date:selection.date,slot,timeZone};
}
export function bookingLabels(locale='ru',labels?:Partial<AppointmentBookingLabels>):AppointmentBookingLabels{
  const russian=/^ru(?:-|$)/i.test(locale);
  return {...(russian?{date:'Дата записи',time:'Время записи',previousWeek:'Предыдущая неделя',nextWeek:'Следующая неделя',empty:'Нет доступных слотов',unavailable:'Недоступно',chooseDate:'Выберите дату записи',confirm:'Подтвердить запись',pending:'Подтверждение…'}:{date:'Appointment date',time:'Appointment time',previousWeek:'Previous week',nextWeek:'Next week',empty:'No available times',unavailable:'Unavailable',chooseDate:'Choose an appointment date',confirm:'Confirm appointment',pending:'Confirming…'}),...labels};
}

/** Week comparisons use the nominal civil calendar, not time-of-day instants. */
function weekOffset(date:Date,weekStartsOn:number){
  if(!Number.isFinite(date.getTime()))throw new RangeError('Invalid booking week');
  return (date.getDay()-normalizeWeekStart(weekStartsOn)+7)%7;
}
function weekOrdinal(date:Date,weekStartsOn:number){
  const offset=weekOffset(date,weekStartsOn),nominal=new Date(0);
  nominal.setUTCFullYear(date.getFullYear(),date.getMonth(),date.getDate()-offset);
  return nominal.getTime();
}
// A civil day can be absent in the host time zone (e.g. a date-line change).
// Each offset is independent: never shift the remaining dates into its place.
function availableDay(date:Date,offset:number):Date|undefined{
  try{return shiftCivilDate(date,offset);}catch(error){if(!(error instanceof RangeError))throw error;}
}
function weekAnchor(date:Date,weeks:number,weekStartsOn:number):Date{
  const offset=weeks*7-weekOffset(date,weekStartsOn);
  for(let i=0;i<7;i++){
    const day=availableDay(date,offset+i);
    if(day)return day;
  }
  throw new RangeError('Booking week has no representable civil day');
}
/** Move to an adjacent nominal week, using its first representable local day. */
export function shiftBookingWeek(week:Date,direction:-1|1,weekStartsOn=1):Date{
  if(direction!==-1&&direction!==1)throw new RangeError('Invalid booking week direction');
  return weekAnchor(week,direction,weekStartsOn);
}
/** The week viewport is independent of the selected slot. */
export function bookingWeekBounds(index:BookingIndex,week:Date|undefined,weekStartsOn=1){
  if(!week||!index.first||!index.last)return {previous:false,next:false};
  const current=weekOrdinal(week,weekStartsOn);
  return {previous:current>weekOrdinal(index.first,weekStartsOn),next:current<weekOrdinal(index.last,weekStartsOn)};
}
/** Keep a browsed week within the refreshed availability range. */
export function clampBookingWeek(index:BookingIndex,week:Date|undefined,weekStartsOn=1):Date|undefined{
  if(!week||!index.first||!index.last)return;
  const current=weekOrdinal(week,weekStartsOn);
  if(current<weekOrdinal(index.first,weekStartsOn))return weekAnchor(index.first,0,weekStartsOn);
  if(current>weekOrdinal(index.last,weekStartsOn))return weekAnchor(index.last,0,weekStartsOn);
  return week;
}
/** Pass the configured week start if the nominal first day may be absent. */
export function bookingWeekDates(week:Date|undefined,weekStartsOn=week?.getDay()??1):readonly {date:Date;key:string}[]{
  if(!week)return [];
  const offset=weekOffset(week,weekStartsOn),days:{date:Date;key:string}[]=[];
  for(let i=0;i<7;i++){
    const date=availableDay(week,i-offset);
    if(date&&date.getFullYear()>=0&&date.getFullYear()<=9999)days.push({date,key:formatCivilDate(date)});
  }
  return days;
}
