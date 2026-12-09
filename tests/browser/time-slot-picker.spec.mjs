import {test,expect} from './coverage-fixture.mjs';
test.beforeEach(async({page})=>{await page.goto('/tests/browser/fixture.html');await expect(page.locator('body')).toHaveAttribute('data-ready','true');});
test('slots use native radio keyboard and external form submission/reset',async({page})=>{
 const a=page.getByRole('radio',{name:'09:00'}),b=page.getByRole('radio',{name:'10:00'}),c=page.getByRole('radio',{name:/11:00/});
 await expect(a).toBeChecked();await expect(c).toBeDisabled();await a.focus();await page.keyboard.press('ArrowRight');await expect(b).toBeChecked();
 expect(await page.evaluate(()=>new FormData(document.querySelector('#form')).get('slot'))).toBe('b');
 await page.getByRole('button',{name:'Reset'}).click();await expect(a).toBeChecked();await expect.poll(()=>page.evaluate(()=>({value:window.api.binding.value,events:window.api.events}))).toEqual({value:'a',events:['b','a']});
});
test('silent external update and keyed reorder retain elements; destroy preserves host',async({page})=>{
 const b=page.getByRole('radio',{name:'10:00'});await b.evaluate(el=>el.dataset.identity='stable');await b.focus();
 await page.evaluate(()=>window.api.binding.update({slots:[...window.api.slots].reverse(),value:'b'}));
 await expect(b).toBeChecked();await expect(b).toHaveAttribute('data-identity','stable');await expect(b).toBeFocused();
 expect(await page.evaluate(()=>window.api.events)).toEqual([]);
 await page.evaluate(()=>{window.api.binding.destroy();window.api.binding.destroy();});await expect(page.getByRole('group',{name:'Time'})).toHaveCount(0);await expect(page.locator('#keep')).toHaveText('Keep');
});

test('grid reduces columns in narrow containers, not only narrow viewports',async({page})=>{
 const group=page.getByRole('group',{name:'Time'}),grid=group.locator('.palm-ui-time-slot-picker__grid');
 await group.evaluate(el=>{el.style.inlineSize='300px';el.style.maxInlineSize='100%';});
 await expect.poll(()=>grid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(2);
 await group.evaluate(el=>{el.style.inlineSize='170px';});
 await expect.poll(()=>grid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(1);
});

test('slot updates preserve unchanged presentation and recover focus when availability changes',async({page})=>{
 const a=page.getByRole('radio',{name:'09:00'}),b=page.getByRole('radio',{name:'10:00'});
 await a.focus();
 const result=await page.evaluate(()=>{
   const {binding,slots}=window.api;
   const row=binding.element.querySelector('input[value=b]').closest('label');
   const title=row.querySelector('.palm-ui-time-slot-picker__content > span');
   const observer=new MutationObserver(()=>{});observer.observe(row,{subtree:true,attributes:true,childList:true,characterData:true});
   binding.update({slots:slots.map(slot=>({...slot}))});
   const unchanged=observer.takeRecords().length===0&&row.querySelector('.palm-ui-time-slot-picker__content > span')===title;
   observer.disconnect();
   binding.update({slots:slots.filter(slot=>slot.id!=='a')});
   return unchanged;
 });
 expect(result).toBe(true);
 await expect(a).toHaveCount(0);
 await expect(b).toBeFocused();
 expect(await page.evaluate(()=>window.api.events)).toEqual([]);
});

test('native time slot reset preserves newer authoritative values and user changes',async({page})=>{
 const result=await page.evaluate(async()=>{
   const form=document.querySelector('#form'),{binding,events}=window.api,tick=()=>new Promise(resolve=>setTimeout(resolve,30));
   const read=()=>({value:binding.value,checked:binding.element.querySelector('input:checked')?.value??null,serialized:new FormData(form).get('slot')});
   form.reset();binding.update({value:'b'});await tick();const afterUpdate=read();
   form.reset();binding.update({value:'b'});await tick();const sameValue=read();
   form.addEventListener('reset',()=>binding.update({value:null}),{once:true});
   form.reset();await tick();const duringReset=read();
   form.reset();binding.element.querySelector('input[value=b]').click();await tick();const afterEdit=read();
   form.reset();await tick();const reset=read();
   return {afterUpdate,sameValue,duringReset,afterEdit,reset,events};
 });
 const b={value:'b',checked:'b',serialized:'b'};
 expect(result).toEqual({afterUpdate:b,sameValue:b,duringReset:{value:null,checked:null,serialized:null},afterEdit:b,reset:{value:'a',checked:'a',serialized:'a'},events:['b','a']});
});

for (const mode of ['open','closed']) {
 test('time slots recover focus after reorder and removal in '+mode+' nested shadow roots',async({page})=>{
  const result=await page.evaluate(async mode=>{
   const {mountTimeSlotPicker}=await import('/dist/index.js');
   const outer=document.createElement('div');document.body.prepend(outer);
   const inner=document.createElement('div');outer.attachShadow({mode:'closed'}).append(inner);
   const tree=inner.attachShadow({mode}),host=document.createElement('div'),sibling=document.createElement('button');tree.append(host,sibling);
   const slots=[{id:'a',label:'A'},{id:'b',label:'B'},{id:'c',label:'C',disabled:true}];
   const binding=mountTimeSlotPicker(host,{slots,value:'b'});
   try{
    const b=host.querySelector('input[value=b]');b.focus();binding.update({slots:[slots[1],slots[0],slots[2]]});
    const retained=tree.activeElement===b&&host.querySelector('input[value=b]')===b;
    binding.update({slots:[slots[0],slots[2]]});
    const fallback=tree.activeElement===host.querySelector('input[value=a]');
    sibling.focus();binding.update({slots});
    const untouched=tree.activeElement===sibling;
    binding.destroy();return {retained,fallback,untouched,clean:host.childElementCount===0};
   }finally{binding.destroy();outer.remove();}
  },mode);
  expect(result).toEqual({retained:true,fallback:true,untouched:true,clean:true});
 });
}
