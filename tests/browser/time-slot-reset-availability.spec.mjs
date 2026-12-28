import {test,expect} from './coverage-fixture.mjs';

for(const availability of ['removed','disabled','retained','disabled-during-reset']){
 test(`reset resolves the original slot against current availability: ${availability}`,async({page})=>{
  await page.goto('/tests/browser/fixture.html');await expect(page.locator('body')).toHaveAttribute('data-ready','true');
  await page.evaluate(()=>{
   const form=document.querySelector('#form'),submits=[],invalid=[];
   form.addEventListener('submit',event=>{event.preventDefault();submits.push({trusted:event.isTrusted,entries:[...new FormData(form)]});});
   document.addEventListener('invalid',event=>{if(event.target.form===form)invalid.push(event.target.value);},true);
   window.resetProbe={submits,invalid};
  });
  const a=page.getByRole('radio',{name:'09:00',exact:true}),b=page.getByRole('radio',{name:'10:00',exact:true});
  const read=()=>page.evaluate(()=>{
   const {binding,events}=window.api,form=document.querySelector('#form');
   const checked=[...binding.element.querySelectorAll('input:checked')].map(input=>input.value);
   return {value:binding.value,events:events.slice(),checked,serialized:new FormData(form).get('slot')};
  });
  const state=(value,events)=>({value,events,checked:value===null?[]:[value],serialized:value});
  const reset=async()=>{
   await page.getByRole('button',{name:'Reset',exact:true}).click();
   // The form-reset listener reconciles after the native event's default action.
   await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,0)));
  };
  await expect(a).toBeChecked();
  await b.check();await expect.poll(read).toEqual(state('b',['b']));
  await page.evaluate(availability=>{
   const {binding,slots}=window.api;
   const disable=()=>binding.update({slots:slots.map(slot=>slot.id==='a'?{...slot,disabled:true}:slot)});
   if(availability==='removed')return binding.update({slots:slots.filter(slot=>slot.id!=='a')});
   if(availability==='disabled')return disable();
   if(availability==='disabled-during-reset')document.querySelector('#form').addEventListener('reset',disable,{once:true});
  },availability);
  await expect.poll(read).toEqual(state('b',['b']));
  // A canceled native reset must not change the current authoritative choice.
  await page.evaluate(()=>document.querySelector('#form').addEventListener('reset',e=>e.preventDefault(),{once:true,capture:true}));
  // For the late-availability case, the one-shot listener is exercised by this
  // canceled reset too; re-arm it after restoring the old options.
  await reset();await expect.poll(read).toEqual(state('b',['b']));
  if(availability==='disabled-during-reset')await page.evaluate(async()=>{
   const {binding,slots}=window.api;await binding.update({slots});
   document.querySelector('#form').addEventListener('reset',()=>binding.update({slots:slots.map(slot=>slot.id==='a'?{...slot,disabled:true}:slot)}),{once:true});
  });
  await reset();
  const expected=availability==='retained'?'a':null;
  await expect.poll(read).toEqual(state(expected,['b',expected]));
  await reset();await expect.poll(read).toEqual(state(expected,['b',expected]));
  await page.evaluate(()=>document.querySelector('#form').requestSubmit());
  const submission=await page.evaluate(()=>window.resetProbe);
  if(expected===null){
   expect(submission.submits).toEqual([]);
   expect(submission.invalid).toContain('b');
   await b.check();await expect.poll(read).toEqual(state('b',['b',null,'b']));
   await page.evaluate(()=>document.querySelector('#form').requestSubmit());
   expect(await page.evaluate(()=>window.resetProbe.submits)).toEqual([{trusted:true,entries:[['slot','b']]}]);
   // Availability changes alone are silent; a later reset can restore the
   // original baseline if it becomes available again.
   await page.evaluate(()=>window.api.binding.update({slots:window.api.slots}));
   await expect.poll(read).toEqual(state('b',['b',null,'b']));
   await reset();await expect.poll(read).toEqual(state('a',['b',null,'b','a']));
  }else expect(submission).toEqual({submits:[{trusted:true,entries:[['slot','a']]}],invalid:[]});
 });
}
