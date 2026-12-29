import {test,expect} from './coverage-fixture.mjs';

for (const root of ['document','open','closed']) {
  for (const activation of ['pointer','keyboard']) {
    test(`independent slot modules keep separate required choices in ${root} with ${activation}`,async({page})=>{
      await page.goto('/tests/browser/fixture.html');
      await expect(page.locator('body')).toHaveAttribute('data-ready','true');
      const before=await page.evaluate(async root=>{
        const [first,second]=await Promise.all([
          import('/dist/time-slot-picker.js?copy=first'),
          import('/dist/time-slot-picker.js?copy=second'),
        ]);
        const container=document.createElement('div');
        document.body.prepend(container);
        const tree=root==='document'?container:container.attachShadow({mode:root});
        const form=tree.appendChild(document.createElement('form'));
        const changes=[],submissions=[];
        const firstPicker=first.mountTimeSlotPicker(form.appendChild(document.createElement('div')),{
          slots:[{id:'a',label:'09:00'}],value:'a',required:true,onChange:value=>changes.push(['first',value]),
        });
        const secondPicker=second.mountTimeSlotPicker(form.appendChild(document.createElement('div')),{
          slots:[{id:'b',label:'10:00'}],required:true,onChange:value=>changes.push(['second',value]),
        });
        const a=firstPicker.element.querySelector('input'),b=secondPicker.element.querySelector('input');
        const groups=[a.name,b.name];
        form.addEventListener('submit',event=>{
          event.preventDefault();
          submissions.push([...new FormData(form).values()]);
        });
        const read=()=>({
          values:[firstPicker.value,secondPicker.value],
          checked:[a.checked,b.checked],
          formData:[...new FormData(form).values()],
          changes:[...changes],submissions:[...submissions],valid:form.checkValidity(),
          independentModules:first.mountTimeSlotPicker!==second.mountTimeSlotPicker,
          separateGroups:groups[0]!==groups[1],
          stableNames:a.name===groups[0]&&b.name===groups[1],
        });
        window.slotGroupTest={b,finish(){
          const afterActivation=read();
          firstPicker.update({label:'Morning'});secondPicker.update({label:'Later'});
          form.requestSubmit();
          return {afterActivation,afterUpdate:read()};
        }};
        form.requestSubmit();
        return read();
      },root);
      const radio=await page.evaluateHandle(()=>window.slotGroupTest.b);
      try {
        const input=radio.asElement();
        if(activation==='pointer') await input.click();
        else await input.press('Space');
      } finally {
        await radio.dispose();
      }
      const after=await page.evaluate(()=>window.slotGroupTest.finish());
      const selected={
        values:['a','b'],checked:[true,true],formData:['a','b'],changes:[['second','b']],
        valid:true,independentModules:true,separateGroups:true,stableNames:true,
      };
      expect({before,after}).toEqual({
        before:{
          values:['a',null],checked:[true,false],formData:['a'],changes:[],submissions:[],
          valid:false,independentModules:true,separateGroups:true,stableNames:true,
        },
        after:{
          afterActivation:{...selected,submissions:[]},
          afterUpdate:{...selected,submissions:[['a','b']]},
        },
      });
    });
  }
}

test('slot pickers keep caller-provided radio names across separate forms',async({page})=>{
  await page.goto('/tests/browser/fixture.html');
  await expect(page.locator('body')).toHaveAttribute('data-ready','true');
  await page.evaluate(async()=>{
    const {mountTimeSlotPicker}=await import('/dist/index.js');
    const container=document.createElement('div');
    document.body.prepend(container);
    for (const [id,label] of [['a','Morning'],['b','Evening']]) {
      const form=container.appendChild(document.createElement('form'));
      form.id=`explicit-${id}`;
      mountTimeSlotPicker(form.appendChild(document.createElement('div')),{
        slots:[{id,label}],name:'shared-slot',required:true,value:id==='a'?id:null,
      });
    }
  });
  const first=page.locator('#explicit-a').getByRole('radio',{name:'Morning'});
  const second=page.locator('#explicit-b').getByRole('radio',{name:'Evening'});
  await expect(first).toHaveAttribute('name','shared-slot');
  await expect(second).toHaveAttribute('name','shared-slot');
  await expect(first).toBeChecked();
  await expect(second).not.toBeChecked();
  await second.check();
  await expect(first).toBeChecked();
  expect(await page.evaluate(()=>['explicit-a','explicit-b'].map(id=>new FormData(document.getElementById(id)).get('shared-slot')))).toEqual(['a','b']);
});
