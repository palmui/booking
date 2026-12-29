import {test,expect} from './coverage-fixture.mjs';

async function differentPixels(page, first, second){
  return page.evaluate(async([first,second])=>{
    async function pixels(encoded){
      const image=new Image();
      image.src='data:image/png;base64,'+encoded;
      await image.decode();
      const canvas=document.createElement('canvas');
      canvas.width=image.width;
      canvas.height=image.height;
      const context=canvas.getContext('2d');
      context.drawImage(image,0,0);
      return context.getImageData(0,0,image.width,image.height);
    }
    const a=await pixels(first),b=await pixels(second);
    if(a.width!==b.width||a.height!==b.height)throw new Error('Card bounds changed during paint comparison');
    let changed=0;
    for(let i=0;i<a.data.length;i+=4){
      if(a.data[i]!==b.data[i]||a.data[i+1]!==b.data[i+1]||a.data[i+2]!==b.data[i+2]||a.data[i+3]!==b.data[i+3])changed++;
    }
    return changed;
  },[first.toString('base64'),second.toString('base64')]);
}

for(const variant of ['soft','solid']){
  for(const palette of ['ordinary','forced light','forced dark']){
    for(const description of [false,true]){
      test(variant+' disabled card remains visible in '+palette+' with description '+description,async({page,browserName})=>{
        test.skip(browserName!=='chromium','Uses Chromium forced-colors emulation');
        await page.emulateMedia({forcedColors:palette==='ordinary'?'none':'active',colorScheme:palette==='forced dark'?'dark':'light'});
        await page.goto('/tests/browser/fixture.html');
        await expect(page.locator('body')).toHaveAttribute('data-ready','true');
        await page.evaluate(({variant,description})=>{
          const {binding}=window.api;
          window.api.setUnavailable=disabled=>binding.update({
            variant,slots:['09:00','10:00','11:00'].map((label,i)=>({
              id:['a','b','c'][i],label,disabled:i===1&&disabled,...(description?{description:'30 min'}:{}),
            })),
          });
          window.api.setUnavailable(true);
        },{variant,description});
        await page.mouse.move(1,1);
        const unavailable=page.getByRole('radio',{name:/10:00/});
        const card=unavailable.locator('..').locator('.palm-ui-time-slot-picker__card');
        const capture=async()=>{
          await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
          return card.screenshot({animations:'disabled'});
        };
        await expect(unavailable).toBeDisabled();
        if(description)await expect(card).toContainText('30 min');
        const disabled=await capture();
        await page.evaluate(()=>window.api.setUnavailable(false));
        await expect(unavailable).toBeEnabled();
        const enabled=await capture();
        await page.evaluate(()=>window.api.setUnavailable(true));
        await expect(unavailable).toBeDisabled();
        const restored=await capture();
        const repeatNoise=await differentPixels(page,disabled,restored);
        expect(await differentPixels(page,disabled,enabled)).toBeGreaterThan(Math.max(100,repeatNoise*4));
        await page.keyboard.press('Tab');
        await expect(page.getByRole('button',{name:'Reset'})).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(page.getByRole('radio',{name:/09:00/})).toBeFocused();
        await page.keyboard.press('ArrowRight');
        await expect(page.getByRole('radio',{name:/11:00/})).toBeChecked();
        await expect(unavailable).not.toBeChecked();
        expect(await page.evaluate(()=>window.api.events)).toEqual(['c']);
      });
    }
  }
}
