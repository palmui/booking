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

for (const view of ['week','month']) {
  for (const retire of [false,true]) {
    test(`${view} date change ${retire?'stays silent after renderer teardown':'notifies once after rendering'}`,async({page})=>{
      await page.evaluate(async({view,retire})=>{
        const {mountAppointmentBooking}=await import('/dist/index.js');
        const {booking,days}=window.api;
        const host=document.querySelector('#host');
        const order=[];
        window.api.order=order;
        booking.update({
          view,
          renderSlot({slot}){
            if(slot.label==='11:00'){
              order.push('rendered destination');
              if(retire){
                booking.destroy();
                order.push([...host.children].map(child=>child.id));
                mountAppointmentBooking(host,{days,locale:'en',value:{date:'2026-07-14',slotId:null},onChange:value=>order.push({replacement:value})});
              }
            }
            return slot.label;
          },
          onChange:value=>order.push({original:value}),
        });
      },{view,retire});
      const day=view==='week'
        ? page.locator('[data-booking-date="2026-07-16"]')
        : page.locator('.sdp-calendar__day').filter({hasText:/^16$/});
      await day.evaluate(button=>{window.api.retiredDay=button;});
      await day.click();
      await expect(page.locator('#keep')).toHaveText('Keep');
      await expect(page.locator('.palm-ui-appointment-booking')).toHaveCount(1);
      if(retire){
        await expect(page.getByRole('radio',{name:'09:00'})).toBeVisible();
        expect(await page.evaluate(()=>window.api.retiredDay.isConnected)).toBe(false);
        await page.evaluate(()=>window.api.retiredDay.click());
        await page.getByRole('radio',{name:'09:00'}).check();
        expect(await page.evaluate(()=>window.api.order)).toEqual([
          'rendered destination',['keep'],{replacement:{date:'2026-07-14',slotId:'a'}},
        ]);
      }else{
        await expect(page.getByRole('radio',{name:'11:00'})).toBeVisible();
        expect(await page.evaluate(()=>window.api.order)).toEqual([
          'rendered destination',{original:{date:'2026-07-16',slotId:null}},
        ]);
      }
    });
  }
}

for (const activation of ['pointer','keyboard']) {
  test(`canceling ${activation} activation of enabled Confirm suppresses the request`,async({page})=>{
    const confirm=page.getByRole('button',{name:'Confirm appointment'});
    await page.getByRole('radio',{name:'09:00'}).check();
    await expect(confirm).toBeEnabled();
    await confirm.evaluate(button=>{
      const host=button.closest('#host');
      host.addEventListener('click',event=>event.preventDefault(),{once:true,capture:true});
      host.addEventListener('click',event=>{
        window.api.confirmClick={trusted:event.isTrusted,canceled:event.defaultPrevented};
      },{once:true});
    });
    const activate=()=>activation==='pointer'?confirm.click():confirm.press('Enter');
    const read=()=>page.evaluate(()=>({
      click:window.api.confirmClick,value:window.api.booking.value,events:window.api.events,requests:window.api.requests,
    }));
    await activate();
    const selection={date:'2026-07-14',slotId:'a'};
    const unchanged={click:{trusted:true,canceled:true},value:selection,events:[selection],requests:[]};
    expect(await read()).toEqual(unchanged);
    await expect(confirm).toBeEnabled();
    await activate();
    expect(await read()).toEqual({
      ...unchanged,requests:[{date:'2026-07-14',slot:{id:'a',label:'09:00'},timeZone:'Europe/Stockholm'}],
    });
  });
}

test('changing month-view date clears a selected slot even when the new date reuses its ID',async({page})=>{
  await page.evaluate(()=>window.api.booking.update({view:'month'}));
  const confirm=page.getByRole('button',{name:'Confirm appointment'});
  const oldSlot=page.getByRole('radio',{name:'09:00'});
  const newSlot=page.getByRole('radio',{name:'11:00'});
  const day=page.locator('.sdp-calendar__day').filter({hasText:/^16$/});
  const read=()=>page.evaluate(()=>({value:window.api.booking.value,events:window.api.events,requests:window.api.requests}));
  const initial={date:'2026-07-14',slotId:'a'};
  const cleared={date:'2026-07-16',slotId:null};
  const reselected={date:'2026-07-16',slotId:'a'};

  await oldSlot.check();
  await expect(confirm).toBeEnabled();
  expect(await read()).toEqual({value:initial,events:[initial],requests:[]});
  await day.click();
  await expect(oldSlot).toHaveCount(0);
  await expect(newSlot).toBeVisible();
  await expect(newSlot).not.toBeChecked();
  await expect(confirm).toBeDisabled();
  expect(await read()).toEqual({value:cleared,events:[initial,cleared],requests:[]});
  await newSlot.check();
  await confirm.click();
  expect(await read()).toEqual({
    value:reselected,events:[initial,cleared,reselected],
    requests:[{date:'2026-07-16',slot:{id:'a',label:'11:00'},timeZone:'Europe/Stockholm'}],
  });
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
