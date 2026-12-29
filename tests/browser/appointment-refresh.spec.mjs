import {test,expect} from './coverage-fixture.mjs';

const selection={date:'2026-07-14',slotId:'a'};
const cleared={date:selection.date,slotId:null};
const restored={id:'a',label:'11:00',description:'Restored'};
const confirm=page=>page.getByRole('button',{name:'Confirm appointment'});
const summary=page=>page.locator('.palm-ui-appointment-booking__summary');
const read=page=>page.evaluate(()=>({value:window.api.booking.value,events:window.api.events,requests:window.api.requests}));
const update=(page,patch)=>page.evaluate(patch=>window.api.booking.update(patch),patch);
const mountDays=(...dates)=>dates.map(date=>({date,slots:[{id:'a',label:'09:00'}]}));
const monthDay=(page,day)=>page.locator('.sdp-calendar__day:not(.is-outside)').filter({hasText:new RegExp('^'+day+'$')});
const weekDay=(page,date)=>page.locator('[data-booking-date="'+date+'"]');

test.beforeEach(async({page})=>{
  await page.goto('/tests/browser/appointment.html');
  await expect(page.locator('body')).toHaveAttribute('data-ready','true');
});

for(const view of ['week','month']){
  for(const clear of [false,true]){
    test(view+' availability return respects '+(clear?'explicit clear':'retained selection'),async({page})=>{
      const other={id:'b',label:'10:00'};
      await update(page,{view,value:selection,days:[{date:selection.date,slots:[{id:'a',label:'09:00'},other]}]});
      await expect(page.getByRole('radio',{name:'09:00'})).toBeChecked();
      await update(page,{days:[{date:selection.date,slots:[other]}],...(clear?{value:cleared}:{})});
      await expect(page.getByRole('radio',{name:'09:00'})).toHaveCount(0);
      await expect(page.getByRole('radio',{name:'10:00'})).not.toBeChecked();
      await expect(summary(page).locator('strong')).toHaveCount(0);
      await expect(confirm(page)).toBeDisabled();
      await update(page,{days:[{date:selection.date,slots:[restored,other]}]});
      const radio=page.getByRole('radio',{name:/11:00/});
      expect(await read(page)).toEqual({value:clear?cleared:selection,events:[],requests:[]});
      if(clear){
        await expect(radio).not.toBeChecked();
        await expect(summary(page).locator('strong')).toHaveCount(0);
        await expect(confirm(page)).toBeDisabled();
        await radio.check();
      }else await expect(radio).toBeChecked();
      await expect(summary(page).locator('strong')).toHaveText('11:00');
      await confirm(page).click();
      expect(await read(page)).toEqual({value:selection,events:clear?[selection]:[],requests:[
        {date:selection.date,slot:restored,timeZone:'Europe/Stockholm'},
      ]});
    });
  }

  test(view+' Confirm rechecks a clear during a trusted click',async({page})=>{
    await update(page,{view,value:selection,days:[{date:selection.date,slots:[restored]}]});
    await expect(confirm(page)).toBeEnabled();
    await confirm(page).evaluate(button=>{
      const host=button.closest('#host');
      host.addEventListener('click',event=>{
        window.api.click={trusted:event.isTrusted,canceled:event.defaultPrevented};
        window.api.booking.update({value:{date:'2026-07-14',slotId:null}});
      },{capture:true,once:true});
    });
    await confirm(page).click();
    expect(await page.evaluate(()=>window.api.click)).toEqual({trusted:true,canceled:false});
    expect(await read(page)).toEqual({value:cleared,events:[],requests:[]});
    await expect(page.getByRole('radio',{name:/11:00/})).not.toBeChecked();
    await expect(summary(page).locator('strong')).toHaveCount(0);
    await expect(confirm(page)).toBeDisabled();
  });
}

for(const locale of ['th-TH','th-TH-u-ca-gregory','en-US']){
  test('booking dates use one calendar in each view for '+locale,async({page})=>{
    await update(page,{locale,value:selection,view:'week'});
    const weekYear=locale==='th-TH'?'2569':'2026';
    const weekRange=page.locator('.palm-ui-appointment-booking__week-nav [aria-live]');
    await expect(weekRange).toContainText(weekYear);
    await expect(summary(page)).toContainText(weekYear);
    await update(page,{view:'month'});
    await expect(page.locator('.sdp-calendar__caption')).toContainText('2026');
    await expect(monthDay(page,14)).toHaveAccessibleName(/2026/);
    await expect(summary(page)).toContainText('2026');
    await confirm(page).click();
    expect(await read(page)).toEqual({value:selection,events:[],requests:[
      {date:selection.date,slot:{id:'a',label:'09:00'},timeZone:'Europe/Stockholm'},
    ]});
    await update(page,{view:'week'});
    await expect(weekRange).toContainText(weekYear);
    await expect(summary(page)).toContainText(weekYear);
  });
}

for(const refresh of ['locale','Russian to English','same availability','replacement slot','unavailable day','outside focus']){
  test('month refresh preserves eligible focus for '+refresh,async({page})=>{
    const days=mountDays('2026-07-14','2026-07-15');
    await update(page,{days,view:'month',value:selection,...(refresh==='Russian to English'?{locale:'ru-RU'}:{})});
    const alternate=monthDay(page,15);
    const outside=page.getByRole('button',{name:'Confirm appointment'});
    if(refresh==='outside focus') await outside.focus();
    else {
      await monthDay(page,14).focus();
      await page.keyboard.press('ArrowRight');
      await expect(alternate).toBeFocused();
    }
    const patch=refresh==='Russian to English'?{locale:'en-US'}:
      refresh==='locale'||refresh==='outside focus'?{locale:'de-DE'}:{days};
    if(refresh==='replacement slot') days[1].slots=[{id:'b',label:'10:00'}];
    if(refresh==='unavailable day') days[1].slots=[];
    await update(page,patch);
    expect(await read(page)).toEqual({value:selection,events:[],requests:[]});
    if(refresh==='outside focus'){
      await expect(page.locator('.palm-ui-appointment-booking__footer button')).toBeFocused();
      return;
    }
    if(refresh==='unavailable day'){
      await expect(monthDay(page,14)).toBeFocused();
      await page.keyboard.press('Enter');
      expect(await read(page)).toEqual({value:selection,events:[],requests:[]});
      return;
    }
    await expect(alternate).toBeFocused();
    await page.keyboard.press('Enter');
    const chosen={date:'2026-07-15',slotId:null};
    expect(await read(page)).toEqual({value:chosen,events:[chosen],requests:[]});
  });
}

for(const refresh of ['same availability','replacement slot','later bounds','earlier bounds','explicit date','unavailable day']){
  test('week refresh reconciles the browsed week for '+refresh,async({page})=>{
    const dates=['2026-07-14','2026-07-21','2026-07-28'];
    const days=mountDays(...dates);
    await update(page,{days,value:selection});
    await page.getByRole('button',{name:'Next week'}).click();
    const middle=weekDay(page,dates[1]);
    await middle.focus();
    if(refresh==='replacement slot') days[1].slots=[{id:'b',label:'10:00'}];
    if(refresh==='unavailable day') days[1].slots=[];
    const next={date:dates[2],slotId:null};
    const patch=refresh==='later bounds'?{days:days.slice(2)}:
      refresh==='earlier bounds'?{days:days.slice(0,1)}:refresh==='explicit date'?{days,value:next}:{days};
    await update(page,patch);
    expect(await read(page)).toEqual({value:refresh==='explicit date'?next:selection,events:[],requests:[]});
    if(refresh==='later bounds'||refresh==='explicit date'){
      await expect(weekDay(page,dates[2])).toBeEnabled();
      await expect(middle).toHaveCount(0);
    }else if(refresh==='earlier bounds'){
      await expect(weekDay(page,dates[0])).toBeEnabled();
      await expect(middle).toHaveCount(0);
    }else if(refresh==='unavailable day'){
      await expect(middle).toBeDisabled();
    }else{
      await expect(middle).toBeFocused();
      await page.keyboard.press('Enter');
      const chosen={date:dates[1],slotId:null};
      expect(await read(page)).toEqual({value:chosen,events:[chosen],requests:[]});
    }
  });
}
