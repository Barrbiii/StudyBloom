import { test, expect } from '@playwright/test';

for(const stale of ['success','error']) test(`привычки: старый день ${stale} не заменяет выбранный`,async({page})=>{
  let old:any;
  const habit={id:1,name:'Читать',target:10,unit:'страниц',archived:false,value:3,day_target:10,completed:false,current_streak:0,best_streak:0,completed_days:0};
  await page.route('**/api/**',async route=>{
    const url=new URL(route.request().url());let json:any=[];
    if(url.pathname==='/api/auth/me')json={id:1,username:'tester'};
    if(url.pathname==='/api/habits'){
      if(!old){old=route;return;}
      json=[habit];
    }
    await route.fulfill({json});
  });
  await page.goto('/#habits');await expect.poll(()=>Boolean(old)).toBe(true);
  const panel=page.getByRole('region',{name:'Привычки и цели',exact:true});
  await panel.getByLabel('День привычек',{exact:true}).fill('2026-11-01');
  await expect(panel.getByLabel('Результат: Читать',{exact:true})).toHaveValue('3');
  const delivered=page.waitForResponse(r=>r.url()===old.request().url());
  await old.fulfill({status:stale==='error'?503:200,json:[{...habit,value:9}]});await delivered;
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await expect(panel.getByRole('alert')).toHaveCount(0);
  await expect(panel.getByLabel('Результат: Читать',{exact:true})).toHaveValue('3');
});
