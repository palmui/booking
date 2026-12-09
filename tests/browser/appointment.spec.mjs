import {test,expect} from './coverage-fixture.mjs';
test.beforeEach(async({page})=>{await page.goto('/tests/browser/appointment.html');await expect(page.locator('body')).toHaveAttribute('data-ready','true');});
test('week navigation, disabled dates, slot selection and confirmation use current availability',async({page})=>{
 const next=page.getByRole('button',{name:'Next week'}),prev=page.getByRole('button',{name:'Previous week'}),confirm=page.getByRole('button',{name:'Confirm appointment'});
 await expect(prev).toBeDisabled();await expect(confirm).toBeDisabled();
 const blocked=page.getByRole('radio',{name:/10:00/});
 await expect(blocked).toBeDisabled();
 await blocked.evaluate(input=>{input.checked=true;input.dispatchEvent(new Event('change',{bubbles:true}));});
 await expect(blocked).not.toBeChecked();
 expect(await page.evaluate(()=>({value:window.api.booking.value,events:window.api.events,requests:window.api.requests}))).toEqual({value:{date:'2026-07-14',slotId:null},events:[],requests:[]});
 await page.getByRole('radio',{name:'09:00'}).check();await expect(confirm).toBeEnabled();
 await confirm.click();expect(await page.evaluate(()=>window.api.requests)).toEqual([{date:'2026-07-14',slot:{id:'a',label:'09:00'},timeZone:'Europe/Stockholm'}]);
 await next.click();await expect(next).toBeDisabled();await expect(prev).toBeEnabled();
 const unavailable=page.locator('[data-booking-date="2026-07-20"]');
 await expect(unavailable).toBeDisabled();
 await unavailable.evaluate(button=>button.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true})));
 expect(await page.evaluate(()=>({value:window.api.booking.value,events:window.api.events}))).toEqual({value:{date:'2026-07-14',slotId:'a'},events:[{date:'2026-07-14',slotId:'a'}]});
 await page.locator('[data-booking-date="2026-07-21"]').click();await expect(confirm).toBeDisabled();
 expect(await page.evaluate(()=>window.api.booking.value)).toEqual({date:'2026-07-21',slotId:null});
 await page.getByRole('radio',{name:'12:00'}).check();await expect(confirm).toBeEnabled();
 await page.evaluate(()=>window.api.booking.update({pending:true}));
 await expect(page.locator('.palm-ui-appointment-booking')).toHaveAttribute('aria-busy','true');
 const pending=page.getByRole('button',{name:'Confirming…'});await expect(pending).toBeDisabled();
 await pending.evaluate(button=>button.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true})));
 await expect(prev).toBeDisabled();await expect(page.getByRole('radio',{name:'12:00'})).toBeDisabled();
 expect(await page.evaluate(()=>window.api.requests.length)).toBe(1);
 await page.evaluate(()=>window.api.booking.update({pending:false,days:window.api.days.slice(0,2)}));
 await expect(confirm).toBeDisabled();
 await confirm.evaluate(button=>button.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true})));
 expect(await page.evaluate(()=>window.api.requests)).toEqual([{date:'2026-07-14',slot:{id:'a',label:'09:00'},timeZone:'Europe/Stockholm'}]);
 expect(await page.evaluate(()=>window.api.events)).toEqual([{date:'2026-07-14',slotId:'a'},{date:'2026-07-21',slotId:null},{date:'2026-07-21',slotId:'a'}]);
});
test('month view and external updates preserve the public selection without emitting; destroy preserves host',async({page})=>{
 await page.evaluate(()=>window.api.booking.update({view:'month'}));
 const day=page.locator('.palm-ui-appointment-booking .sdp-calendar__day').filter({hasText:/^16$/});await expect(day).toBeVisible();await expect(day).toBeEnabled();
 await day.click();await expect(page.getByRole('radio',{name:'11:00'})).toBeVisible();expect(await page.evaluate(()=>window.api.events)).toEqual([{date:'2026-07-16',slotId:null}]);
 await page.evaluate(()=>window.api.booking.update({value:{date:'2026-07-16',slotId:'a'}}));
 await expect(page.getByRole('radio',{name:'11:00'})).toBeChecked();
 await page.evaluate(()=>window.api.booking.update({view:'week',error:'Unavailable',showConfirm:false}));
 await expect(page.locator('[data-booking-date="2026-07-16"]')).toHaveAttribute('aria-pressed','true');
 await expect(page.getByRole('alert')).toHaveText('Unavailable');
 await expect(page.getByRole('button',{name:'Confirm appointment'})).toHaveCount(0);
 expect(await page.evaluate(()=>window.api.events)).toEqual([{date:'2026-07-16',slotId:null}]);
 expect(await page.evaluate(()=>{const snapshot=window.api.booking.value;snapshot.date='invalid';snapshot.slotId='wrong';return window.api.booking.value})).toEqual({date:'2026-07-16',slotId:'a'});
 await expect(page.locator('[data-booking-date="2026-07-16"]')).toHaveAttribute('aria-pressed','true');
 await page.evaluate(()=>{window.api.booking.destroy();window.api.booking.destroy()});
 await expect(page.locator('.palm-ui-appointment-booking')).toHaveCount(0);await expect(page.locator('#keep')).toHaveText('Keep');
});

test('clearing the nested time selection on form reset keeps booking state in sync',async({page})=>{
 await page.evaluate(()=>{const form=document.createElement('form');document.body.append(form);form.append(document.querySelector('#host'));});
 // Moving within the same document updates the radio's native form owner.
 const radio=page.getByRole('radio',{name:'09:00'}),confirm=page.getByRole('button',{name:'Confirm appointment'});
 await radio.check();await expect(confirm).toBeEnabled();
 await page.evaluate(()=>document.querySelector('form').reset());
 await expect(radio).not.toBeChecked();await expect(confirm).toBeDisabled();
 expect(await page.evaluate(()=>({value:window.api.booking.value,events:window.api.events,requests:window.api.requests}))).toEqual({value:{date:'2026-07-14',slotId:null},events:[{date:'2026-07-14',slotId:'a'},{date:'2026-07-14',slotId:null}],requests:[]});
});

test.describe('civil weeks with a missing day',()=>{
  test.use({timezoneId:'Pacific/Apia'});
  test('navigation retains the nominal week and does not invent an unavailable date',async({page})=>{
    await page.evaluate(()=>window.api.booking.update({
      days:['2011-12-23','2011-12-29','2011-12-31','2012-01-06'].map(date=>({date,slots:[{id:'a',label:'09:00'}]})),
      value:{date:'2011-12-23',slotId:null},weekStartsOn:5,timeZone:'Pacific/Apia'
    }));
    const previous=page.getByRole('button',{name:'Previous week'}),next=page.getByRole('button',{name:'Next week'});
    await expect(previous).toBeDisabled();
    await next.click();
    await expect(page.locator('[data-booking-date]')).toHaveCount(6);
    await expect(page.locator('[data-booking-date="2011-12-30"]')).toHaveCount(0);
    await expect(page.locator('[data-booking-date="2012-01-06"]')).toHaveCount(0);
    await expect(page.locator('[data-booking-date="2011-12-31"]')).toBeEnabled();
    await next.click();
    await expect(page.locator('[data-booking-date="2012-01-06"]')).toBeEnabled();
    await expect(next).toBeDisabled();
    await previous.click();
    await page.locator('[data-booking-date="2011-12-31"]').click();
    await page.getByRole('radio',{name:'09:00'}).check();
    await page.getByRole('button',{name:'Confirm appointment'}).click();
    expect(await page.evaluate(()=>window.api.requests)).toEqual([{date:'2011-12-31',slot:{id:'a',label:'09:00'},timeZone:'Pacific/Apia'}]);
    await previous.click();
    await expect(previous).toBeDisabled();
    await page.evaluate(()=>window.api.booking.update({weekStartsOn:6,value:{date:'2011-12-29',slotId:null}}));
    await expect(page.locator('[data-booking-date]')).toHaveCount(6);
    await expect(page.locator('[data-booking-date="2011-12-29"]')).toHaveAttribute('aria-pressed','true');
  });
});

test('refreshing availability with the same slot ID uses the current slot, not the previously selected object',async({page})=>{
 const confirm=page.getByRole('button',{name:'Confirm appointment'});
 await page.getByRole('radio',{name:'09:00'}).check();
 await page.evaluate(()=>window.api.booking.update({days:window.api.days.map(day=>day.date==='2026-07-14'?{...day,slots:[{id:'a',label:'09:30',description:'Updated'}]}:day)}));
 await expect(page.getByRole('radio',{name:/09:30/})).toBeChecked();
 await confirm.click();
 expect(await page.evaluate(()=>window.api.requests)).toEqual([{date:'2026-07-14',slot:{id:'a',label:'09:30',description:'Updated'},timeZone:'Europe/Stockholm'}]);
 await page.evaluate(()=>window.api.booking.update({days:window.api.days.map(day=>day.date==='2026-07-14'?{...day,slots:[{id:'a',label:'09:30',disabled:true}]}:day)}));
 await expect(confirm).toBeDisabled();
 await confirm.evaluate(button=>button.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true})));
 expect(await page.evaluate(()=>window.api.requests.length)).toBe(1);
 await expect(page.getByRole('radio',{name:/09:30/})).not.toBeChecked();
 expect(await page.evaluate(()=>window.api.events)).toEqual([{date:'2026-07-14',slotId:'a'}]);
});
