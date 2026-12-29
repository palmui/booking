import {test,expect} from './coverage-fixture.mjs';

for (const mode of ['open','closed']) {
  for (const handoff of ['outside','sibling','none']) {
    test(`slot removal respects ${handoff} focus in a nested ${mode} root`,async({page})=>{
      await page.goto('/tests/browser/fixture.html');
      await expect(page.locator('body')).toHaveAttribute('data-ready','true');
      const before=await page.evaluate(async({mode,handoff})=>{
        const {mountTimeSlotPicker}=await import('/dist/index.js');
        const area=document.createElement('section');
        document.body.prepend(area);
        const outside=area.appendChild(document.createElement('button'));
        const outer=area.appendChild(document.createElement('div'));
        const inner=outer.attachShadow({mode:'closed'}).appendChild(document.createElement('div'));
        const tree=inner.attachShadow({mode});
        const sibling=tree.appendChild(document.createElement('button'));
        const form=tree.appendChild(document.createElement('form'));
        const host=form.appendChild(document.createElement('div'));
        const readFocus=()=>{
          if(document.activeElement===outside)return 'outside';
          if(tree.activeElement===sibling)return 'sibling';
          return tree.activeElement?.value??null;
        };
        let focusInDisconnect;
        customElements.define('booking-focus-on-disconnect',class extends HTMLElement {
          disconnectedCallback(){
            if(handoff==='outside')outside.focus();
            if(handoff==='sibling')sibling.focus();
            focusInDisconnect=readFocus();
          }
        });
        const slots=[{id:'a',label:'09:00'},{id:'b',label:'10:00'},{id:'c',label:'11:00'}];
        const changes=[];
        const binding=mountTimeSlotPicker(host,{
          slots,value:'a',name:'slot',onChange:value=>changes.push(value),
          renderSlot({slot},document){
            if(slot.id!=='a')return slot.label;
            const label=document.createElement('booking-focus-on-disconnect');
            label.textContent=slot.label;
            return label;
          },
        });
        const read=()=>({
          value:binding.value,checked:binding.element.querySelector('input:checked')?.value??null,
          serialized:new FormData(form).get('slot'),changes:[...changes],
        });
        binding.element.querySelector('input[value="a"]').focus();
        const initialFocus=readFocus();
        binding.update({slots:slots.slice(1),value:'b'});
        window.slotFocusTest={read,c:binding.element.querySelector('input[value="c"]')};
        return {initialFocus,focusInDisconnect:focusInDisconnect??null,finalFocus:readFocus(),state:read()};
      },{mode,handoff});
      const remaining=await page.evaluateHandle(()=>window.slotFocusTest.c);
      try {
        await remaining.asElement().press('Space');
      } finally {
        await remaining.dispose();
      }
      const after=await page.evaluate(()=>window.slotFocusTest.read());
      const expectedFocus=handoff==='none'?'b':handoff;
      expect(before).toMatchObject({
        initialFocus:'a',finalFocus:expectedFocus,
        state:{value:'b',checked:'b',serialized:'b',changes:[]},
      });
      if(handoff!=='none')expect(before.focusInDisconnect).toBe(handoff);
      expect(after).toEqual({value:'c',checked:'c',serialized:'c',changes:['c']});
    });
  }
}
