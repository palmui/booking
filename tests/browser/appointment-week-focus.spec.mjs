import {test,expect} from './coverage-fixture.mjs';

for (const root of ['document','open','closed']) {
  for (const direction of ['Next','Previous']) {
    for (const destination of ['boundary','middle']) {
      test(`keyboard ${direction} week keeps usable focus at the ${destination} in ${root}`,async({page})=>{
        await page.goto('/tests/browser/appointment.html');
        await expect(page.locator('body')).toHaveAttribute('data-ready','true');
        const from=direction==='Next'?'2026-07-14':destination==='middle'?'2026-07-28':'2026-07-21';
        const value={date:from,slotId:'slot'};
        await page.evaluate(async({root,direction,destination,value})=>{
          const {mountAppointmentBooking}=await import('/dist/index.js');
          const outer=document.createElement('div');
          document.body.prepend(outer);
          const tree=root==='document'?document:outer.attachShadow({mode:root});
          const host=(tree===document?outer:tree).appendChild(document.createElement('div'));
          const events=[],requests=[];
          const dates=destination==='middle'?['2026-07-14','2026-07-21','2026-07-28']:['2026-07-14','2026-07-21'];
          const booking=mountAppointmentBooking(host,{
            days:dates.map(date=>({date,slots:[{id:'slot',label:'09:00'}]})),
            locale:'en',value,onChange:change=>events.push(change),onConfirm:request=>requests.push(request),
          });
          const previous=host.querySelector('button[aria-label="Previous week"]');
          const next=host.querySelector('button[aria-label="Next week"]');
          window.weekFocusTest={
            trigger:direction==='Next'?next:previous,
            read(){
              const focus=tree.activeElement;
              return {
                focusedButton:focus?.getAttribute('aria-label')??null,
                focusEnabled:focus?.matches('button:enabled')??false,
                previousDisabled:previous.disabled,nextDisabled:next.disabled,
                visibleDates:[...host.querySelectorAll('button[data-booking-date]:enabled')].map(button=>button.dataset.bookingDate),
                value:booking.value,events,requests,
              };
            },
          };
        },{root,direction,destination,value});
        const trigger=await page.evaluateHandle(()=>window.weekFocusTest.trigger);
        try {
          await trigger.asElement().press('Enter');
        } finally {
          await trigger.dispose();
        }
        const reverse=direction==='Next'?'Previous':'Next';
        const boundary=destination==='boundary';
        const expectedFocus=`${boundary?reverse:direction} week`;
        const date=boundary&&direction==='Previous'?'2026-07-14':'2026-07-21';
        await expect.poll(()=>page.evaluate(()=>window.weekFocusTest.read())).toEqual({
          focusedButton:expectedFocus,focusEnabled:true,
          previousDisabled:boundary&&direction==='Previous',
          nextDisabled:boundary&&direction==='Next',
          visibleDates:[date],value,events:[],requests:[],
        });
      });
    }
  }
}
