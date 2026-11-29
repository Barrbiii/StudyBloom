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


for(const stale of ['success','error']) test(`Pomodoro: старое состояние ${stale} не отменяет начатый таймер`,async({page})=>{
  let old:any;let reads=0;
  const current={id:1,mode:'focus',state:'running',duration_seconds:60,elapsed_seconds:0,remaining_seconds:60};
  await page.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname;let json:any=[];
    if(path==='/api/auth/me')json={id:1,username:'tester'};
    if(path==='/api/pomodoro/current'){
      if(++reads===1){old=route;return;}
      json=reads===2?null:current;
    }
    if(path==='/api/pomodoro/stats')json={completed_sessions:0,focus_seconds:0};
    if(path==='/api/pomodoro/sessions')json=current;
    await route.fulfill({json});
  });
  await page.goto('/#pomodoro');await expect.poll(()=>Boolean(old)).toBe(true);
  const panel=page.getByRole('region',{name:'Pomodoro',exact:true});
  await panel.getByRole('button',{name:'Обновить таймер',exact:true}).click();
  await panel.getByRole('button',{name:'Начать сессию',exact:true}).click();
  await expect(panel.getByRole('button',{name:'Пауза',exact:true})).toBeVisible();
  const delivered=page.waitForResponse(r=>r.url()===old.request().url());
  await old.fulfill({status:stale==='error'?503:200,json:null});await delivered;
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await expect(panel.getByRole('alert')).toHaveCount(0);
  await expect(panel.getByRole('button',{name:'Пауза',exact:true})).toBeVisible();
});
