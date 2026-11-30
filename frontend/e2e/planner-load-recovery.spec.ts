import {test,expect} from '@playwright/test';
for(const stale of [200,503])test(`задачи: запоздалый ответ ${stale} не стирает созданную задачу`,async({page})=>{
 let old:any,reads=0;const task={id:1,title:'Доклад',priority:'high',completed:false};
 await page.route('**/api/**',async route=>{
  const path=new URL(route.request().url()).pathname;let json:any=[];
  if(path==='/api/auth/me')json={id:1,username:'tester'};
  if(path==='/api/tasks'){
   if(route.request().method()==='GET'&&++reads===1){old=route;return;}
   json=route.request().method()==='POST'?task:[task];
  }
  await route.fulfill({json});
 });
 await page.goto('/');await expect.poll(()=>Boolean(old)).toBe(true);
 await page.getByLabel('Название задачи',{exact:true}).fill('Доклад');
 await page.getByRole('button',{name:'Добавить +',exact:true}).click();await expect(page.locator('.task')).toHaveCount(1);
 const done=page.waitForResponse(r=>r.url()===old.request().url());await old.fulfill({status:stale,json:[]});await done;
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 await expect(page.locator('.task')).toHaveCount(1);await expect(page.locator('.error-banner')).toHaveCount(0);
});
test('ошибка предметов не скрывается успешной загрузкой задач, повтор восстанавливает данные',async({page})=>{
 let old:any,fail=true;
 await page.route('**/api/**',async route=>{
  const path=new URL(route.request().url()).pathname;let json:any=[];
  if(path==='/api/auth/me')json={id:1,username:'tester'};
  if(path==='/api/tasks'&&!old){old=route;return;}
  if(path==='/api/subjects'){
   if(fail){await route.fulfill({status:503,json:{}});return;}
   json=[{id:1,name:'Математика',color:'#8caa91'}];
  }
  await route.fulfill({json});
 });
 await page.goto('/');await expect.poll(()=>Boolean(old)).toBe(true);
 await expect(page.getByRole('button',{name:'Повторить загрузку предметов и дедлайнов'})).toBeVisible();
 await old.fulfill({json:[]});
 await expect(page.getByText('Пока нет задач. Добавь первую 🌸',{exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Повторить загрузку предметов и дедлайнов'})).toBeVisible();
 await expect(page.locator('.next-deadline')).toContainText('Дедлайны недоступны');
 fail=false;await page.getByRole('button',{name:'Повторить загрузку предметов и дедлайнов'}).click();
 await expect(page.locator('.subject-chip')).toContainText('Математика');await expect(page.locator('.error-banner')).toHaveCount(0);
});
test('ошибка задач не выдаётся за пустой список и нулевой прогресс',async({page})=>{
 let fail=true;
 await page.route('**/api/**',async route=>{
  const path=new URL(route.request().url()).pathname;let json:any=[];
  if(path==='/api/auth/me')json={id:1,username:'tester'};
  if(path==='/api/tasks'&&fail){await route.fulfill({status:503,json:{}});return;}
  await route.fulfill({json});
 });
 await page.goto('/');await expect(page.getByRole('button',{name:'Повторить загрузку задач'})).toBeVisible();
 await expect(page.getByRole('progressbar',{name:'Выполненные задачи'})).toHaveCount(0);
 await expect(page.getByText('Пока нет задач. Добавь первую 🌸',{exact:true})).toHaveCount(0);
 fail=false;await page.getByRole('button',{name:'Повторить загрузку задач'}).click();
 await expect(page.getByRole('progressbar',{name:'Выполненные задачи'})).toHaveAttribute('aria-valuenow','0');
});


test('предметы: старый справочник не стирает созданный предмет',async({page})=>{
 let old:any,reads=0;const subject={id:1,name:'Новый предмет',color:'#8caa91'};
 await page.route('**/api/**',async route=>{
  const path=new URL(route.request().url()).pathname;let json:any=[];
  if(path==='/api/auth/me')json={id:1,username:'tester'};
  if(path==='/api/subjects'){
   if(route.request().method()==='GET'&&++reads===1){old=route;return;}
   json=route.request().method()==='POST'?subject:[subject];
  }
  await route.fulfill({json});
 });
 await page.goto('/');await expect.poll(()=>Boolean(old)).toBe(true);
 await page.getByLabel('Название предмета',{exact:true}).fill('Новый предмет');
 await page.getByRole('button',{name:'Добавить предмет',exact:true}).click();
 await expect(page.locator('.subject-chip')).toContainText('Новый предмет');
 const done=page.waitForResponse(r=>r.url()===old.request().url());await old.fulfill({json:[]});await done;
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 await expect(page.locator('.subject-chip')).toContainText('Новый предмет');
});
