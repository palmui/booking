import {test,expect} from '@playwright/test';
test.beforeEach(async({page})=>{await page.goto('/tests/browser/fixture.html');await expect(page.locator('body')).toHaveAttribute('data-ready','true');});
test('slots use native radio keyboard and external form submission/reset',async({page})=>{
 const a=page.getByRole('radio',{name:'09:00'}),b=page.getByRole('radio',{name:'10:00'}),c=page.getByRole('radio',{name:/11:00/});
 await expect(a).toBeChecked();await expect(c).toBeDisabled();await a.focus();await page.keyboard.press('ArrowRight');await expect(b).toBeChecked();
 expect(await page.evaluate(()=>new FormData(document.querySelector('#form')).get('slot'))).toBe('b');
 await page.getByRole('button',{name:'Reset'}).click();await expect(a).toBeChecked();await expect.poll(()=>page.evaluate(()=>({value:window.api.binding.value,events:window.api.events}))).toEqual({value:'a',events:['b','a']});
});
test('silent external update and keyed reorder retain elements; destroy preserves host',async({page})=>{
 const b=page.getByRole('radio',{name:'10:00'});await b.evaluate(el=>el.dataset.identity='stable');await b.focus();
 await page.evaluate(()=>window.api.binding.update({slots:[...window.api.slots].reverse(),value:'b'}));
 await expect(b).toBeChecked();await expect(b).toHaveAttribute('data-identity','stable');await expect(b).toBeFocused();
 expect(await page.evaluate(()=>window.api.events)).toEqual([]);
 await page.evaluate(()=>{window.api.binding.destroy();window.api.binding.destroy();});await expect(page.getByRole('group',{name:'Time'})).toHaveCount(0);await expect(page.locator('#keep')).toHaveText('Keep');
});
