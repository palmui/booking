import {test,expect} from './coverage-fixture.mjs';

for (const view of ['week','month']) {
  test(`${view} date selection respects an application-canceled click`,async({page})=>{
    await page.goto('/tests/browser/appointment.html');
    await expect(page.locator('body')).toHaveAttribute('data-ready','true');
    await page.evaluate(view=>window.api.booking.update({view}),view);
    const oldSlot=page.getByRole('radio',{name:'09:00'});
    const newSlot=page.getByRole('radio',{name:'11:00'});
    const day=view==='week'
      ? page.locator('[data-booking-date="2026-07-16"]')
      : page.locator('.sdp-calendar__day').filter({hasText:/^16$/});
    await oldSlot.check();
    await day.evaluate(button=>{
      const host=button.closest('#host');
      host.addEventListener('click',event=>event.preventDefault(),{once:true,capture:true});
      host.addEventListener('click',event=>{
        window.api.dayClick={trusted:event.isTrusted,canceled:event.defaultPrevented};
      },{once:true});
    });
    const read=()=>page.evaluate(()=>({
      click:window.api.dayClick,value:window.api.booking.value,events:window.api.events,requests:window.api.requests,
    }));
    await day.click();
    const initial={date:'2026-07-14',slotId:'a'};
    const canceled={click:{trusted:true,canceled:true},value:initial,events:[initial],requests:[]};
    expect(await read()).toEqual(canceled);
    await expect(oldSlot).toBeChecked();
    await expect(newSlot).toHaveCount(0);

    await day.click();
    const selection={date:'2026-07-16',slotId:null};
    expect(await read()).toEqual({...canceled,value:selection,events:[initial,selection]});
    await expect(oldSlot).toHaveCount(0);
    await expect(newSlot).toBeVisible();
    await expect(newSlot).not.toBeChecked();
    await expect(page.getByRole('button',{name:'Confirm appointment'})).toBeDisabled();
  });
}
