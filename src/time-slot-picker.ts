import { listenFormReset } from '@palmui/core';
import { timeSlotColumns, selectedTimeSlot, hasAvailableSlots } from './model.js';
import type { TimeSlot, TimeSlotPickerProps } from './types.js';

export interface NativeTimeSlotPickerOptions extends TimeSlotPickerProps {
  value?: string | null | undefined;
  onChange?: ((value:string|null)=>void) | undefined;
  renderSlot?: ((scope:{slot:TimeSlot;selected:boolean},document:Document)=>Node|string) | undefined;
}
export interface TimeSlotPickerBinding {
  readonly element:HTMLFieldSetElement;
  readonly value:string|null;
  update(options:Partial<NativeTimeSlotPickerOptions>):void;
  destroy():void;
}
let sequence=0;
function check(document:Document):SVGSVGElement{
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
 for(const [key,value] of Object.entries({class:'palm-ui-time-slot-picker__check',width:'16',height:'16',viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'2','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(key,value);
 path.setAttribute('d','M5 12l5 5l10 -10');svg.append(path);return svg;
}
function assertUnique(slots:readonly TimeSlot[]){const ids=new Set<string>();for(const slot of slots){if(ids.has(slot.id))throw new RangeError('Duplicate time slot: '+slot.id);ids.add(slot.id);}}
export function mountTimeSlotPicker(host:HTMLElement,initial:NativeTimeSlotPickerOptions):TimeSlotPickerBinding{
 assertUnique(initial.slots);
 const document=host.ownerDocument,root=document.createElement('fieldset'),legend=document.createElement('legend'),grid=document.createElement('div'),empty=document.createElement('p');
 root.className='palm-ui-time-slot-picker';grid.className='palm-ui-time-slot-picker__grid';empty.className='palm-ui-time-slot-picker__empty';empty.setAttribute('role','status');root.append(legend);
 const group='palm-ui-time-slot-picker-native-'+(++sequence);
 let options={...initial},value=initial.value??null,disposed=false;
 const baseline=value;
 type Row={label:HTMLLabelElement,input:HTMLInputElement,content:HTMLSpanElement};
 const rows=new Map<string,Row>();
 function optionalForm(node:Element){if(options.form===undefined)node.removeAttribute('form');else node.setAttribute('form',options.form);}
 function createRow(id:string):Row{
   const label=document.createElement('label'),input=document.createElement('input'),card=document.createElement('span'),content=document.createElement('span');
   label.className='palm-ui-time-slot-picker__option';input.type='radio';input.value=id;
   card.className='palm-ui-time-slot-picker__card';content.className='palm-ui-time-slot-picker__content';card.append(content,check(document));label.append(input,card);
   return {label,input,content};
 }
 function render(){
   const selected=selectedTimeSlot(options.slots,value)?.id;
   root.disabled=Boolean(options.disabled);root.dataset.layout=options.layout??'grid';root.dataset.variant=options.variant??'soft';
   root.style.setProperty('--palm-ui-time-slot-picker-columns',String(timeSlotColumns(options.columns)));optionalForm(root);
   legend.textContent=options.label??'Время записи';
   const existing=new Set(options.slots.map(slot=>slot.id));
   for(const [id,row] of rows)if(!existing.has(id)){row.label.remove();rows.delete(id);}
   const focused=document.activeElement;
   for(const [index,slot] of options.slots.entries()){
     let row=rows.get(slot.id);if(!row){row=createRow(slot.id);rows.set(slot.id,row);}
     const {input,content,label}=row;
     input.name=options.name||group;optionalForm(input);input.disabled=Boolean(slot.disabled);input.required=Boolean(options.required&&!slot.disabled);
     input.defaultChecked=slot.id===baseline;input.checked=slot.id===selected;
     const scope={slot,selected:slot.id===selected};
     if(options.renderSlot)content.replaceChildren(options.renderSlot(scope,document));
     else{
       const title=document.createElement('span');title.textContent=slot.label;content.replaceChildren(title);
       if(slot.description||slot.disabled){const small=document.createElement('small');small.textContent=slot.description??options.unavailableLabel??'Недоступно';content.append(small);}
     }
     if(grid.children[index]!==label)grid.insertBefore(label,grid.children[index]??null);
   }
   if(options.slots.length){if(grid.parentNode!==root)root.append(grid);}else grid.remove();
   if(!hasAvailableSlots(options.slots)){empty.textContent=options.emptyLabel??'Нет доступных слотов';if(empty.parentNode!==root)root.append(empty);}else empty.remove();
   if(focused&&root.contains(focused)&&document.activeElement===document.body&&typeof (focused as HTMLElement).focus==='function')(focused as HTMLElement).focus({preventScroll:true});
 }
 function change(event:Event){
   const input=event.target as HTMLInputElement|null;
   if(disposed||!input||input.tagName!=='INPUT'||input.type!=='radio'||!input.checked)return;
   const slot=selectedTimeSlot(options.slots,input.value);if(!slot||rows.get(input.value)?.input!==input||input.matches(':disabled')){render();return;}
   if(value===slot.id)return;value=slot.id;render();options.onChange?.(value);
 }
 root.addEventListener('change',change);
 render();host.append(root);
 const reset=listenFormReset(root,()=>{if(disposed)return;const changed=value!==baseline;value=baseline;render();if(changed)options.onChange?.(value);});
 return {element:root,get value(){return value;},update(next){if(disposed)return;const merged={...options,...next};assertUnique(merged.slots);options=merged;if('value'in next)value=next.value??null;render();},
 destroy(){if(disposed)return;disposed=true;reset();root.removeEventListener('change',change);rows.clear();root.remove();}};
}
