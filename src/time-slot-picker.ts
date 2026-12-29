import { listenFormReset } from '@palmui/core';
import { canRecoverFocus } from './focus.js';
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
 // Independent bundles and pickers moved between documents need distinct names.
 const crypto=document.defaultView?.crypto??globalThis.crypto;
 const group='palm-ui-time-slot-picker-native-'+crypto.getRandomValues(new Uint32Array(4)).join('-');
 let options={...initial},value=initial.value??null,disposed=false,revision=0,renderVersion=0;
 const baseline=value;
 type Row={label:HTMLLabelElement,input:HTMLInputElement,content:HTMLSpanElement,presentation?:{title:string;description:string|undefined}};
 const rows=new Map<string,Row>();
 function optionalForm(node:Element){if(options.form===undefined){if(node.hasAttribute('form'))node.removeAttribute('form');}else if(node.getAttribute('form')!==options.form)node.setAttribute('form',options.form);}
 function createRow(id:string):Row{
   const label=document.createElement('label'),input=document.createElement('input'),card=document.createElement('span'),content=document.createElement('span');
   label.className='palm-ui-time-slot-picker__option';input.type='radio';input.value=id;
   card.className='palm-ui-time-slot-picker__card';content.className='palm-ui-time-slot-picker__content';card.append(content,check(document));label.append(input,card);
   return {label,input,content};
 }
 function render(){
   const version=++renderVersion;
   const isCurrentRender=()=>!disposed&&version===renderVersion;
   const activeElement=()=> (root.getRootNode() as Document|ShadowRoot).activeElement??null;
   const focused=activeElement(),ownedFocus=root.contains(focused);
   const selected=selectedTimeSlot(options.slots,value)?.id;
   if(root.disabled!==Boolean(options.disabled))root.disabled=Boolean(options.disabled);
   if(root.dataset.layout!==(options.layout??'grid'))root.dataset.layout=options.layout??'grid';
   if(root.dataset.variant!==(options.variant??'soft'))root.dataset.variant=options.variant??'soft';
   const columns=String(timeSlotColumns(options.columns));
   if(root.style.getPropertyValue('--palm-ui-time-slot-picker-columns')!==columns)root.style.setProperty('--palm-ui-time-slot-picker-columns',columns);
   optionalForm(root);
   const heading=options.label??'Время записи';
   if(legend.textContent!==heading)legend.textContent=heading;
   const existing=new Set(options.slots.map(slot=>slot.id));
   for(const [id,row] of rows)if(!existing.has(id)){
     rows.delete(id);row.label.remove();
     if(!isCurrentRender())return;
   }
   for(const [index,slot] of options.slots.entries()){
     let row=rows.get(slot.id);if(!row){row=createRow(slot.id);rows.set(slot.id,row);}
     const {input,content,label}=row;
     const name=options.name||group,disabled=Boolean(slot.disabled),required=Boolean(options.required&&!slot.disabled);
     if(input.name!==name)input.name=name;
     optionalForm(input);
     if(input.disabled!==disabled)input.disabled=disabled;
     if(input.required!==required)input.required=required;
     const defaultChecked=slot.id===baseline&&!disabled;
     if(input.defaultChecked!==defaultChecked)input.defaultChecked=defaultChecked;
     if(input.checked!==(slot.id===selected))input.checked=slot.id===selected;
     const scope={slot,selected:slot.id===selected};
     if(options.renderSlot){
       const rendered=options.renderSlot(scope,document);
       if(!isCurrentRender())return;
       delete row.presentation;
       content.replaceChildren(rendered);
     }else{
       const description=slot.description||slot.disabled?slot.description??options.unavailableLabel??'Недоступно':undefined;
       if(!row.presentation||row.presentation.title!==slot.label||row.presentation.description!==description){
         const title=document.createElement('span');title.textContent=slot.label;
         const children=[title];
         if(description!==undefined){const small=document.createElement('small');small.textContent=description;children.push(small);}
         row.presentation={title:slot.label,description};
         content.replaceChildren(...children);
       }
     }
     if(!isCurrentRender())return;
     if(grid.children[index]!==label){
       grid.insertBefore(label,grid.children[index]??null);
       if(!isCurrentRender())return;
     }
   }
   if(options.slots.length){if(grid.parentNode!==root)root.append(grid);}else grid.remove();
   if(!isCurrentRender())return;
   if(!hasAvailableSlots(options.slots)){empty.textContent=options.emptyLabel??'Нет доступных слотов';if(empty.parentNode!==root)root.append(empty);}else empty.remove();
   if(focused&&ownedFocus&&!root.disabled){
     const current=activeElement();
     const lostFocus=!current||current===document.body||current===document.documentElement||current===focused&&focused.matches(':disabled');
     if(lostFocus&&canRecoverFocus(root,focused)){
       const retained=focused&&root.contains(focused)&&!focused.matches(':disabled')?focused as HTMLElement:undefined;
       const fallback=selected===undefined?undefined:rows.get(selected)?.input;
       (retained??fallback??[...rows.values()].find(row=>!row.input.matches(':disabled'))?.input)?.focus({preventScroll:true});
     }
   }
 }
 function change(event:Event){
   const input=event.target as HTMLInputElement|null;
   if(disposed||!input||input.tagName!=='INPUT'||input.type!=='radio'||!input.checked)return;
   const slot=selectedTimeSlot(options.slots,input.value);if(!slot||rows.get(input.value)?.input!==input||input.matches(':disabled')){render();return;}
   refreshResetOwner();
   if(value===slot.id)return;const ticket=++revision;value=slot.id;render();if(!disposed&&ticket===revision)options.onChange?.(value);
 }
 const resetHandler={capture(){
   const captured=revision;
   return ()=>{
     if(disposed)return;
     if(captured!==revision){render();return;}
     const next=selectedTimeSlot(options.slots,baseline)?.id??null;
     const ticket=++revision,changed=value!==next;
     value=next;render();if(changed&&!disposed&&ticket===revision)options.onChange?.(value);
   };
 }};
 let resetRoot:Node|null=null,reset:()=>void=()=>{};
 function refreshResetOwner(){
   if(disposed)return;
   const current=root.getRootNode();if(current===resetRoot)return;
   reset();resetRoot=current;reset=listenFormReset(root,resetHandler);
 }
 root.addEventListener('change',change);
 render();host.append(root);refreshResetOwner();
 return {element:root,get value(){return value;},update(next){if(disposed)return;const merged={...options,...next};assertUnique(merged.slots);options=merged;if('value'in next){revision++;value=next.value??null;}render();refreshResetOwner();},
 destroy(){if(disposed)return;disposed=true;reset();root.removeEventListener('change',change);rows.clear();root.remove();}};
}
