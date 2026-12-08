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
  return startOfCivilWeek(bounded,weekStartsOn);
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

/** The week viewport is independent of the selected slot. */
export function bookingWeekBounds(index:BookingIndex,week:Date|undefined,weekStartsOn=1){
  if(!week||!index.first||!index.last)return {previous:false,next:false};
  return {previous:week>startOfCivilWeek(index.first,weekStartsOn),next:week<startOfCivilWeek(index.last,weekStartsOn)};
}
export function bookingWeekDates(week:Date|undefined):readonly {date:Date;key:string}[]{
  if(!week)return [];
  return Array.from({length:7},(_,i)=>shiftCivilDate(week,i)).flatMap(date=>date.getFullYear()<0||date.getFullYear()>9999?[]:[{date,key:formatCivilDate(date)}]);
}
