import {test,expect} from './coverage-fixture.mjs';
test.beforeEach(async({page})=>{await page.goto('/tests/browser/fixture.html');await expect(page.locator('body')).toHaveAttribute('data-ready','true');});
test('slots use native radio keyboard and external form submission/reset',async({page})=>{
 const a=page.getByRole('radio',{name:'09:00'}),b=page.getByRole('radio',{name:'10:00'}),c=page.getByRole('radio',{name:/11:00/});
 await expect(a).toBeChecked();await expect(c).toBeDisabled();await a.focus();await page.keyboard.press('ArrowRight');await expect(b).toBeChecked();
 expect(await page.evaluate(()=>new FormData(document.querySelector('#form')).get('slot'))).toBe('b');
 await page.getByRole('button',{name:'Reset'}).click();await expect(a).toBeChecked();await expect.poll(()=>page.evaluate(()=>({value:window.api.binding.value,events:window.api.events}))).toEqual({value:'a',events:['b','a']});
});
test('silent external update and keyed reorder retain elements; destroy preserves host',async({page})=>{
 const b=page.getByRole('radio',{name:'10:00'}),group=page.getByRole('group',{name:'Time'});
 const original=await group.evaluateHandle(root=>new Map([...root.querySelectorAll('input[type=radio]')].map(input=>[input.value,input])));
 try{
 await b.focus();
 await page.evaluate(()=>window.api.binding.update({slots:[...window.api.slots].reverse(),value:'b'}));
 await expect(b).toBeChecked();await expect(b).toBeFocused();
 expect(await group.evaluate((root,initial)=>{
  const inputs=[...root.querySelectorAll('input[type=radio]')];return {order:inputs.map(input=>input.value),retained:inputs.every(input=>initial.get(input.value)===input)};
 },original)).toEqual({order:['c','b','a'],retained:true});
 expect(await page.evaluate(()=>({events:window.api.events,value:window.api.binding.value,serialized:new FormData(document.getElementById('form')).get('slot')}))).toEqual({events:[],value:'b',serialized:'b'});
 await page.evaluate(()=>{window.api.binding.destroy();window.api.binding.destroy();});
 await expect(group).toHaveCount(0);await expect(page.locator('#keep')).toHaveText('Keep');
 expect(await original.evaluate(nodes=>[...nodes.values()].every(input=>!input.isConnected))).toBe(true);
 }finally{await original.dispose();}
});

for (const root of ['document','closed']) {
  for (const timing of ['replace during render','retain key during render','replace after render','ordinary render']) {
    test(`slot form state stays current for ${timing} in ${root}`,async({page})=>{
      const actual=await page.evaluate(async({root,timing})=>{
        const {mountTimeSlotPicker}=await import('/dist/index.js');
        const container=document.createElement('div');
        document.body.prepend(container);
        const tree=root==='closed'?container.attachShadow({mode:'closed'}):container;
        const form=tree.appendChild(document.createElement('form'));
        const host=form.appendChild(document.createElement('div'));
        const marker=host.appendChild(document.createElement('span'));
        const a={id:'a',label:'09:00'},b={id:'b',label:'10:00'},c={id:'c',label:'11:00'};
        const changed=[];
        const binding=mountTimeSlotPicker(host,{slots:[a,b],value:'a',name:'appointment-time',onChange:value=>changed.push(value)});
        const read=()=>({
          value:binding.value,
          radios:[...form.querySelectorAll('input[type="radio"]')].map(input=>({
            id:input.value,label:input.closest('label').textContent,checked:input.checked,
          })),
          serialized:new FormData(form).getAll('appointment-time'),
        });
        const latest={slots:[c],value:'c',renderSlot:undefined};
        const retained={slots:[{...a,label:'11:00'}],renderSlot:undefined};
        let nested=null;
        const visited=[];
        try {
          binding.update({slots:[a,b],value:'a',renderSlot({slot}){
            visited.push(slot.id);
            if(visited.length===1&&timing.endsWith('during render')){
              binding.update(timing==='retain key during render'?retained:latest);
              nested=read();
            }
            return 'Custom '+slot.label;
          }});
          if(timing==='replace after render') binding.update(latest);
          const final=read();
          binding.destroy();binding.destroy();
          return {nested,final,visited,changed,markerPreserved:host.firstChild===marker&&host.childNodes.length===1};
        } finally {
          binding.destroy();container.remove();
        }
      },{root,timing});
      const replacement={value:'c',radios:[{id:'c',label:'11:00',checked:true}],serialized:['c']};
      const retained={value:'a',radios:[{id:'a',label:'11:00',checked:true}],serialized:['a']};
      const ordinary={
        value:'a',
        radios:[{id:'a',label:'Custom 09:00',checked:true},{id:'b',label:'Custom 10:00',checked:false}],
        serialized:['a'],
      };
      const during=timing.endsWith('during render');
      const expected=timing==='retain key during render'?retained:timing==='ordinary render'?ordinary:replacement;
      expect(actual).toEqual({nested:during?expected:null,final:expected,visited:during?['a']:['a','b'],changed:[],markerPreserved:true});
    });
  }
}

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
   const unchanged=observer.takeRecords().length===0&&binding.element.querySelector('input[value=b]').closest('label')===row&&row.querySelector('.palm-ui-time-slot-picker__content > span')===title;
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

test('required slot validity and disabled interaction follow the actual native form state',async({page})=>{
 const a=page.getByRole('radio',{name:'09:00'}),b=page.getByRole('radio',{name:'10:00'}),blocked=page.getByRole('radio',{name:/11:00/});
 const read=()=>page.evaluate(()=>{
  const {binding,events}=window.api,form=document.getElementById('form');
  return {value:binding.value,events,checked:binding.element.querySelector('input:checked')?.value??null,serialized:new FormData(form).get('slot'),valid:form.checkValidity()};
 });
 expect(await read()).toEqual({value:'a',events:[],checked:'a',serialized:'a',valid:true});
 await page.evaluate(()=>window.api.binding.update({value:null}));
 expect(await read()).toEqual({value:null,events:[],checked:null,serialized:null,valid:false});
 await expect(a).toHaveJSProperty('required',true);
 await expect(blocked).toBeDisabled();
 await blocked.evaluate(input=>{input.checked=true;input.dispatchEvent(new Event('change',{bubbles:true}));});
 expect(await read()).toEqual({value:null,events:[],checked:null,serialized:null,valid:false});
 await page.evaluate(()=>window.api.binding.update({disabled:true}));
 await expect(b).toBeDisabled();
 await b.evaluate(input=>{input.checked=true;input.dispatchEvent(new Event('change',{bubbles:true}));});
 expect(await read()).toEqual({value:null,events:[],checked:null,serialized:null,valid:true});
 await page.evaluate(()=>window.api.binding.update({disabled:false}));
 await b.check();
 expect(await read()).toEqual({value:'b',events:['b'],checked:'b',serialized:'b',valid:true});
 await page.getByRole('button',{name:'Reset'}).click();
 await expect.poll(read).toEqual({value:'a',events:['b','a'],checked:'a',serialized:'a',valid:true});
});
test('duplicate slot updates leave the original controls, value and form submission intact',async({page})=>{
 const result=await page.evaluate(()=>{
  const {binding,slots,events}=window.api,root=binding.element,markup=root.outerHTML,nodes=[...root.querySelectorAll('input')];
  let error;
  try{binding.update({slots:[slots[0],{...slots[0],label:'Duplicate'}],label:'Invalid',value:null});}catch(cause){error={name:cause.name,message:cause.message};}
  const current=[...root.querySelectorAll('input')];
  return {error,sameMarkup:root.outerHTML===markup,sameNodes:nodes.length===current.length&&nodes.every((node,i)=>node===current[i]),value:binding.value,events,serialized:new FormData(document.getElementById('form')).get('slot')};
 });
 expect(result).toEqual({error:{name:'RangeError',message:'Duplicate time slot: a'},sameMarkup:true,sameNodes:true,value:'a',events:[],serialized:'a'});
 await page.getByRole('radio',{name:'10:00'}).check();
 expect(await page.evaluate(()=>window.api.events)).toEqual(['b']);
});
