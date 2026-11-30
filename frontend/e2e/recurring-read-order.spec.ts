import {test,expect} from '@playwright/test';
for(const stale of [200,503])test(`повторения: старое чтение ${stale} не стирает созданный шаблон`,async({page})=>{
 let old:any,reads=0;const template={id:1,title:'Повторять слова',priority:'normal',cadence:'weekly',starts_on:'2026-11-30',ends_on:null,paused:false};
 await page.route('**/api/**',async route=>{
  const path=new URL(route.request().url()).pathname;let json:any=[];
  if(path==='/api/auth/me')json={id:1,username:'tester'};
  if(path==='/api/recurring-tasks'){
   if(route.request().method()==='GET'&&++reads===1){old=route;return;}
   json=route.request().method()==='POST'?template:[template];
  }
  await route.fulfill({json});
 });
 await page.goto('/#recurring');await expect.poll(()=>Boolean(old)).toBe(true);
 const panel=page.getByRole('region',{name:'Повторяющиеся задачи',exact:true});
 await panel.getByLabel('Название повторения',{exact:true}).fill('Повторять слова');
 await panel.getByRole('button',{name:'Создать шаблон',exact:true}).click();
 await expect(panel.locator('.repeat-list article')).toHaveCount(1);
 const done=page.waitForResponse(r=>r.url()===old.request().url());await old.fulfill({status:stale,json:[]});await done;
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 await expect(panel.locator('.repeat-list article')).toHaveCount(1);await expect(panel.getByRole('alert')).toHaveCount(0);
});
