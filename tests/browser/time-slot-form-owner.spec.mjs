import {test,expect} from './coverage-fixture.mjs';

for(const destination of ['document','open-shadow','closed-shadow','iframe']){
 test(`reset follows the current form after relocation: ${destination}`,async({page})=>{
  await page.addInitScript(()=>{
   window.watchResetRoot=target=>{
    const active=new Set(),stats={added:0,removed:0,active:0};
    const add=target.addEventListener,remove=target.removeEventListener;
    const captures=options=>options===true||options?.capture===true;
    target.addEventListener=function(type,listener,options){
     if(type==='reset'&&captures(options)){active.add(listener);stats.added++;stats.active=active.size;}
     return add.call(this,type,listener,options);
    };
    target.removeEventListener=function(type,listener,options){
     if(type==='reset'&&captures(options)&&active.delete(listener)){stats.removed++;stats.active=active.size;}
     return remove.call(this,type,listener,options);
    };
    return stats;
   };
   window.oldResetStats=window.watchResetRoot(document);
  });
  await page.goto('/tests/browser/fixture.html');await expect(page.locator('body')).toHaveAttribute('data-ready','true');
  await page.evaluate(destination=>{
   const {binding}=window.api,host=document.querySelector('#host'),oldForm=document.querySelector('#form');
   let tree=document,doc=document,frame=null;
   if(destination.endsWith('-shadow')){
    const shadowHost=document.createElement('section');document.body.append(shadowHost);
    tree=shadowHost.attachShadow({mode:destination==='open-shadow'?'open':'closed'});
   }else if(destination==='iframe'){
    frame=document.createElement('iframe');frame.style.cssText='width:640px;height:400px;border:0';document.body.append(frame);
    doc=frame.contentDocument;tree=doc;
   }
   const newStats=tree===document?window.oldResetStats:window.watchResetRoot(tree);
   const form=doc.createElement('form'),reset=doc.createElement('button');reset.type='reset';reset.textContent='Reset moved';
   form.append(reset);(tree===doc?doc.body:tree).append(form);form.append(host);
   // update is the documented rebinding boundary, without setting a new reset baseline.
   binding.update({form:undefined});
   window.moved={form,oldForm,reset,frame,newStats};
  },destination);
  const state=()=>page.evaluate(()=>{
   const {binding,events}=window.api,{form}=window.moved;
   const radios=[...binding.element.querySelectorAll('input')];
   return {model:binding.value,checked:radios.filter(x=>x.checked).map(x=>x.value),serialized:new FormData(form).get('slot'),
    currentOwner:radios.every(x=>x.form===form),events:events.slice()};
  });
  const expected=(model,events)=>({model,checked:[model],serialized:model,currentOwner:true,events});
  // Use real pointer input, including a closed shadow root or an adopted document.
  const click=async target=>{
   const point=await page.evaluate(target=>{
    const {binding}=window.api,{reset,frame}=window.moved;
    const element=target==='reset'?reset:binding.element.querySelector('input[value=b]').closest('label');
    const r=element.getBoundingClientRect(),f=frame?.getBoundingClientRect();
    return {x:r.x+r.width/2+(f?.x??0),y:r.y+r.height/2+(f?.y??0)};
   },target);
   await page.mouse.click(point.x,point.y);
  };
  await expect.poll(state).toEqual(expected('a',[]));
  // Verify the explicit update boundary without a subsequent user selection.
  await page.evaluate(()=>window.api.binding.update({value:'b'}));
  await expect.poll(state).toEqual(expected('b',[]));
  await click('reset');await expect.poll(state).toEqual(expected('a',['a']));
  await page.evaluate(()=>{window.api.events.length=0;});
  await click('b');await expect.poll(state).toEqual(expected('b',['b']));
  await page.evaluate(()=>window.moved.oldForm.reset());
  await expect.poll(state).toEqual(expected('b',['b']));
  await page.evaluate(()=>window.moved.form.addEventListener('reset',e=>e.preventDefault(),{once:true}));
  await click('reset');await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,0)));
  await expect.poll(state).toEqual(expected('b',['b']));
  await click('reset');await expect.poll(state).toEqual(expected('a',['b','a']));
  // Repeated same-root updates must not accumulate handlers, even after moving.
  await page.evaluate(()=>{window.api.binding.update({});window.api.binding.update({});});
  await click('b');await expect.poll(state).toEqual(expected('b',['b','a','b']));
  await click('reset');await expect.poll(state).toEqual(expected('a',['b','a','b','a']));
  const counters=()=>page.evaluate(()=>({old:{...window.oldResetStats},current:{...window.moved.newStats}}));
  const live=await counters();
  expect(live.old).toEqual(destination==='document'?{added:1,removed:0,active:1}:{added:1,removed:1,active:0});
  expect(live.current).toEqual({added:1,removed:0,active:1});
  await page.evaluate(()=>{window.api.binding.destroy();window.moved.form.reset();});
  const destroyed=await counters();expect(destroyed.current).toEqual({added:1,removed:1,active:0});
  expect(await page.evaluate(()=>({connected:window.api.binding.element.isConnected,events:window.api.events}))).toEqual({connected:false,events:['b','a','b','a']});
 });
}

for(const destination of ['document','open-shadow','closed-shadow']){
 test(`reset follows the first user choice after detached initialization: ${destination}`,async({page})=>{
  await page.goto('/tests/browser/fixture.html');await expect(page.locator('body')).toHaveAttribute('data-ready','true');
  await page.evaluate(async destination=>{
   const {mountTimeSlotPicker}=await import('/dist/index.js');
   window.api.binding.destroy();
   const host=document.createElement('div'),form=document.createElement('form'),reset=document.createElement('button');
   const events=[],binding=mountTimeSlotPicker(host,{slots:window.api.slots,name:'slot',value:'a',onChange:v=>events.push(v)});
   reset.type='reset';reset.textContent='Reset attached';
   form.append(host,reset);
   if(destination==='document')document.body.append(form);
   else{
    const shadowHost=document.createElement('section');document.body.append(shadowHost);
    shadowHost.attachShadow({mode:destination==='open-shadow'?'open':'closed'}).append(form);
   }
   window.attached={binding,events,form,reset};
  },destination);
  const state=()=>page.evaluate(()=>{
   const {binding,events,form}=window.attached;
   return {model:binding.value,events:events.slice(),checked:[...binding.element.querySelectorAll('input:checked')].map(x=>x.value),serialized:new FormData(form).get('slot')};
  });
  const expected=(model,events)=>({model,events,checked:[model],serialized:model});
  const click=async target=>{
   const point=await page.evaluate(target=>{
    const {binding,reset}=window.attached,element=target==='reset'?reset:binding.element.querySelector('input[value=b]').closest('label');
    const r=element.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};
   },target);await page.mouse.click(point.x,point.y);
  };
  await expect.poll(state).toEqual(expected('a',[]));
  await click('b');await expect.poll(state).toEqual(expected('b',['b']));
  await page.evaluate(()=>window.attached.form.addEventListener('reset',e=>e.preventDefault(),{once:true}));
  await click('reset');await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,0)));
  await expect.poll(state).toEqual(expected('b',['b']));
  await click('reset');await expect.poll(state).toEqual(expected('a',['b','a']));
  await page.evaluate(()=>window.attached.binding.destroy());
 });
}
