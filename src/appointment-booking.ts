import { mountDatePickerField, type DatePickerOptions } from '@palmui/date-picker';
import { canRecoverFocus } from './focus.js';
import { mountTimeSlotPicker, type TimeSlotPickerBinding, type NativeTimeSlotPickerOptions } from './time-slot-picker.js';
import { createBookingIndex, bookingWeek, bookingWeekBounds, bookingWeekDates, clampBookingWeek, parseCivilDate, formatCivilDate, shiftBookingWeek, normalizeWeekStart, selectedTimeSlot, bookingLabels, selectBookingDate, selectBookingTime, bookingRequest } from './model.js';
import type { AppointmentBookingProps, AppointmentRequest, AppointmentSelection } from './types.js';

export interface NativeAppointmentBookingOptions extends AppointmentBookingProps {
  value?: AppointmentSelection | null | undefined;
  view?: 'week' | 'month' | undefined;
  onChange?: ((value:AppointmentSelection|null)=>void) | undefined;
  onConfirm?: ((request:AppointmentRequest)=>void) | undefined;
  renderSlot?: NativeTimeSlotPickerOptions['renderSlot'];
}
export interface AppointmentBookingBinding {
  readonly element:HTMLElement;
  readonly value:AppointmentSelection|null;
  update(options:Partial<NativeAppointmentBookingOptions>):void;
  destroy():void;
}
const clone = (value:AppointmentSelection|null|undefined):AppointmentSelection|null => value ? {date:value.date,slotId:value.slotId} : null;
const className = (part:string)=>'palm-ui-appointment-booking__'+part;
function make<K extends keyof HTMLElementTagNameMap>(document:Document,tag:K,classes=''):HTMLElementTagNameMap[K]{
  const node=document.createElement(tag);node.className=classes;return node;
}
function icon(document:Document,path:string,size:number,classes=''):SVGSVGElement{
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),d=document.createElementNS(ns,'path');
  for(const [key,value] of Object.entries({class:classes,width:String(size),height:String(size),viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'2','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(key,value);
  d.setAttribute('d',path);svg.append(d);return svg;
}
function arrow(document:Document,path:string){
  const button=make(document,'button','palm-ui-button palm-ui-button--ghost palm-ui-button--sm palm-ui-button--icon');
  button.type='button';
  const content=make(document,'span','palm-ui-button__content'),glyph=make(document,'span','palm-ui-button__icon');
  glyph.setAttribute('aria-hidden','true');glyph.append(icon(document,path,18));content.append(glyph);button.append(content);return button;
}
/** Native booking owns only its section. Availability and confirmation remain application-owned. */
export function mountAppointmentBooking(host:HTMLElement,initial:NativeAppointmentBookingOptions):AppointmentBookingBinding {
  const document=host.ownerDocument;
  let options={...initial},index=createBookingIndex(initial.days),value=clone(initial.value);
  let week=bookingWeek(index,value,options.initialDate,options.weekStartsOn),disposed=false,rendering=false;
  const root=make(document,'section','palm-ui-appointment-booking'),panels=make(document,'div',className('panels'));
  const datePanel=make(document,'section',className('date')),timePanel=make(document,'section',className('time')),heading=make(document,'h3',className('heading'));
  const nav=make(document,'div',className('week-nav')),previous=arrow(document,'M15 6l-6 6l6 6'),next=arrow(document,'M9 6l6 6l-6 6'),weekRange=make(document,'span');
  weekRange.setAttribute('aria-live','polite');nav.append(previous,weekRange,next);
  const dayGrid=make(document,'div',className('days')),empty=make(document,'p','palm-ui-time-slot-picker__empty');
  const error=make(document,'p',className('error'));error.setAttribute('role','alert');
  const footer=make(document,'footer',className('footer')),summary=make(document,'div',className('summary'));summary.setAttribute('aria-live','polite');
  const summaryDate=document.createTextNode(''),summaryTime=make(document,'strong');summary.append(summaryDate);
  const confirm=make(document,'button','palm-ui-button palm-ui-button--primary');confirm.type='button';
  const confirmContent=make(document,'span','palm-ui-button__content');confirm.append(confirmContent);
  const loader=icon(document,'M12 3a9 9 0 1 0 9 9',16,'palm-ui-button__loader');
  footer.append(confirm);datePanel.append(heading);panels.append(datePanel,timePanel);root.append(panels);
  let time:TimeSlotPickerBinding|undefined;
  let calendar:ReturnType<typeof mountDatePickerField>|undefined;
  let calendarInitialDate:string|undefined;
  const days=new Map<string,HTMLButtonElement>();
  const locked=()=>Boolean(options.disabled||options.pending);
  const labels=()=>bookingLabels(options.locale,options.labels);
  const selectedDate=()=>parseCivilDate(value?.date);
  const locale=()=>options.locale??'ru';
  const weekStart=()=>normalizeWeekStart(options.weekStartsOn);
  const fullDate=()=>new Intl.DateTimeFormat(locale(),{
    weekday:'long',day:'numeric',month:'long',year:'numeric',
    ...(options.view==='month'?{calendar:'gregory'}:{}),
  });
  function change(selection:AppointmentSelection|null){
    if(disposed||selection===value)return;
    const dateChanged=selection?.date!==value?.date;
    value=clone(selection);
    if(dateChanged&&options.view!=='month')week=bookingWeek(index,value,options.initialDate,weekStart());
    render();
    if(!disposed)options.onChange?.(clone(value));
  }
  function chooseDate(key:string){if(!rendering)change(selectBookingDate(index,value,key,locked()));}
  function chooseTime(id:string|null){if(!rendering)change(selectBookingTime(index,value,id,locked()));}
  function destroyCalendar(){
    const old=calendar;calendar=undefined;old?.destroy();
  }
  function renderWeek(){
    destroyCalendar();
    if(!week){
      nav.remove();dayGrid.remove();days.clear();dayGrid.replaceChildren();
      empty.textContent=labels().empty;if(empty.parentNode!==datePanel)datePanel.append(empty);return;
    }
    empty.remove();if(nav.parentNode!==datePanel)datePanel.append(nav);if(dayGrid.parentNode!==datePanel)datePanel.append(dayGrid);
    const copy=labels(),bounds=bookingWeekBounds(index,week,weekStart());
    previous.setAttribute('aria-label',copy.previousWeek);previous.disabled=locked()||!bounds.previous;
    next.setAttribute('aria-label',copy.nextWeek);next.disabled=locked()||!bounds.next;
    const visible=bookingWeekDates(week,weekStart()),keys=new Set(visible.map(day=>day.key)),short=new Intl.DateTimeFormat(locale(),{weekday:'short'}),full=fullDate();
    weekRange.textContent=visible.length?new Intl.DateTimeFormat(locale(),{day:'numeric',month:'short',year:'numeric'}).formatRange(visible[0]!.date,visible.at(-1)!.date):'';
    for(const [key,button] of days)if(!keys.has(key)){button.remove();days.delete(key);}
    for(const [i,day] of visible.entries()){
      let button=days.get(day.key);
      if(!button){button=make(document,'button');button.type='button';button.dataset.bookingDate=day.key;button.append(make(document,'span'),make(document,'strong'));days.set(day.key,button);}
      button.setAttribute('aria-label',full.format(day.date));
      button.setAttribute('aria-pressed',String(day.key===value?.date));button.disabled=locked()||!index.enabled.has(day.key);
      button.firstElementChild!.textContent=short.format(day.date);button.lastElementChild!.textContent=String(day.date.getDate());
      if(dayGrid.children[i]!==button)dayGrid.insertBefore(button,dayGrid.children[i]??null);
    }
  }
  function renderMonth(){
    nav.remove();dayGrid.remove();empty.remove();
    const date=selectedDate(),selected=date&&index.enabled.has(value!.date)?date:null;
    const active=(root.getRootNode() as Document|ShadowRoot).activeElement;
    const focused=active&&calendar?.element.contains(active)?active:null;
    const focusedDay=focused?.getAttribute('data-day-ordinal');
    const reset=calendarInitialDate!==options.initialDate;
    const settings:DatePickerOptions={
      view:'calendar',inline:true,mode:'single',locale:locale(),disabled:locked(),weekStartsOn:weekStart(),showToday:false,showOutsideDays:false,monthYearNavigation:true,clearable:false,
      minDate:index.first??null,maxDate:index.last??null,
      now:()=>selectedDate()??parseCivilDate(options.initialDate)??index.first??new Date(),
      disabledDate:day=>!index.enabled.has(formatCivilDate(day)),
    };
    if(reset||!calendar){
      destroyCalendar();
      calendar=mountDatePickerField(datePanel,{value:selected,options:settings,onChange:date=>{if(date instanceof Date)chooseDate(formatCivilDate(date));}});
      calendarInitialDate=options.initialDate;
    }else calendar.update({value:selected,options:settings});
    if(focused&&!focused.isConnected&&!locked()&&canRecoverFocus(root,focused)){
      const day=!reset&&focusedDay?[...calendar.element.querySelectorAll<HTMLButtonElement>('button[data-day-ordinal]:enabled')]
        .find(button=>button.dataset.dayOrdinal===focusedDay):undefined;
      if(day)day.focus({preventScroll:true});else calendar.focus();
    }
  }
  function render(){
    if(disposed)return;
    rendering=true;
    try{
      const copy=labels(),date=selectedDate(),slots=index.byDate.get(value?.date??'')??[],chosen=selectedTimeSlot(slots,value?.slotId);
      if(options.pending)root.setAttribute('aria-busy','true');else root.removeAttribute('aria-busy');
      datePanel.setAttribute('aria-label',copy.date);heading.textContent=copy.date;timePanel.setAttribute('aria-label',copy.time);
      if(options.view==='month')renderMonth();else renderWeek();
      const timeOptions:NativeTimeSlotPickerOptions={slots,value:chosen?.id??null,label:copy.time,disabled:locked(),unavailableLabel:copy.unavailable,emptyLabel:date?copy.empty:copy.chooseDate,onChange:chooseTime,renderSlot:options.renderSlot};
      if(time)time.update(timeOptions);else time=mountTimeSlotPicker(timePanel,timeOptions);
      if(disposed)return;
      if(options.error){error.textContent=options.error;if(error.parentNode!==root)root.insertBefore(error,footer.parentNode===root?footer:null);}else error.remove();
      if(options.showConfirm!==false){
        if(date){
          summaryDate.data=fullDate().format(date);
          if(chosen){summaryTime.textContent=chosen.label;if(summaryTime.parentNode!==summary)summary.append(summaryTime);}else summaryTime.remove();
          if(summary.parentNode!==footer)footer.prepend(summary);
        }else summary.remove();
        confirm.disabled=locked()||!chosen;
        if(options.pending){confirm.setAttribute('aria-busy','true');if(loader.parentNode!==confirm)confirm.append(loader);}else{confirm.removeAttribute('aria-busy');loader.remove();}
        confirmContent.textContent=options.pending?copy.pending:copy.confirm;
        if(footer.parentNode!==root)root.append(footer);
      }else footer.remove();
    }finally{rendering=false;}
  }
  function navigate(direction:-1|1){
    if(disposed||locked()||!week||options.view==='month')return;
    const bounds=bookingWeekBounds(index,week,weekStart());
    if(direction<0?!bounds.previous:!bounds.next)return;
    const trigger=direction<0?previous:next;
    const fallback=direction<0?next:previous;
    const hadFocus=(root.getRootNode() as Document|ShadowRoot).activeElement===trigger;
    week=shiftBookingWeek(week,direction,weekStart());render();
    if(hadFocus&&!disposed&&trigger.disabled&&!fallback.matches(':disabled')&&canRecoverFocus(root,trigger)){
      fallback.focus({preventScroll:true});
    }
  }
  const goPrevious=()=>navigate(-1),goNext=()=>navigate(1);
  function clickDay(event:MouseEvent){
    const target=event.target;
    if(disposed||event.defaultPrevented||!target||typeof (target as Element).closest!=='function')return;
    const button=(target as Element).closest<HTMLButtonElement>('button[data-booking-date]');
    if(!button||button.matches(':disabled')||days.get(button.dataset.bookingDate??'')!==button)return;
    chooseDate(button.dataset.bookingDate!);
  }
  function request(event:MouseEvent){
    if(disposed||event.defaultPrevented||options.showConfirm===false)return;
    const selected=bookingRequest(index,value,options.timeZone,locked());
    if(selected)options.onConfirm?.(selected);
  }
  previous.addEventListener('click',goPrevious);next.addEventListener('click',goNext);dayGrid.addEventListener('click',clickDay);confirm.addEventListener('click',request);
  host.append(root);
  function destroy(){
    if(disposed)return;disposed=true;previous.removeEventListener('click',goPrevious);next.removeEventListener('click',goNext);dayGrid.removeEventListener('click',clickDay);confirm.removeEventListener('click',request);
    try{destroyCalendar();}finally{try{time?.destroy();}finally{time=undefined;days.clear();root.remove();}}
  }
  try{render();}catch(cause){destroy();throw cause;}
  return {element:root,get value(){return clone(value);},update(patch){
    if(disposed)return;
    const merged={...options,...patch};
    const updatedIndex='days' in patch?createBookingIndex(merged.days):index;
    const selection='value' in patch?clone(patch.value):value;
    const resetWeek=selection?.date!==value?.date||merged.view!==options.view||merged.initialDate!==options.initialDate||normalizeWeekStart(merged.weekStartsOn)!==weekStart();
    const refreshWeek=updatedIndex!==index;
    options=merged;index=updatedIndex;value=selection;
    if(resetWeek)week=bookingWeek(index,value,options.initialDate,weekStart());
    else if(refreshWeek)week=clampBookingWeek(index,week,weekStart())??bookingWeek(index,value,options.initialDate,weekStart());
    render();
  },destroy};
}
