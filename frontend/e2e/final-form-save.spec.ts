import {test,expect} from '@playwright/test';
for(const kind of ['task','subject','deadline'])test(`основная форма ${kind}: черновик защищён до ответа, ошибка позволяет повтор`,async({page})=>{
 let held:any;const keys:string[]=[];
 const endpoint=kind==='task'?'/api/tasks':kind==='subject'?'/api/subjects':'/api/deadlines';
 await page.route('**/api/**',async route=>{
  const path=new URL(route.request().url()).pathname;let json:any=[];
  if(path==='/api/auth/me')json={id:1,username:'tester'};
  if(path==='/api/subjects')json=[{id:1,name:'Математика',color:'#8caa91'}];
  if(path===endpoint&&route.request().method()==='POST'){
   keys.push(route.request().headers()['idempotency-key']);held=route;return;
  }
  await route.fulfill({json});
 });
 await page.goto('/');
 const form=page.getByRole('form',{name:kind==='task'?'Новая задача':kind==='subject'?'Новый предмет':'Новый дедлайн',exact:true});
 const input=form.getByLabel(kind==='task'?'Название задачи':kind==='subject'?'Название предмета':'Название дедлайна',{exact:true});
 await input.fill('Сохранить черновик');
 if(kind==='deadline')await form.getByLabel('Дата дедлайна',{exact:true}).fill('2026-12-06');
 const submit=form.getByRole('button',{name:kind==='task'?'Добавить +':kind==='subject'?'Добавить предмет':'Добавить',exact:true});
 await submit.click();await expect.poll(()=>keys.length).toBe(1);
 await expect(form).toHaveAttribute('aria-busy','true');await expect(input).toHaveAttribute('readonly','');await expect(submit).toBeDisabled();
 if(kind==='task')await expect(form.getByLabel('Приоритет новой задачи',{exact:true})).toBeDisabled();
 if(kind==='deadline')await expect(form.getByLabel('Предмет',{exact:true})).toBeDisabled();
 await held.fulfill({status:503,json:{detail:'unavailable'}});
 await expect(form).toHaveAttribute('aria-busy','false');await expect(submit).toBeEnabled();await expect(input).toHaveValue('Сохранить черновик');
 await submit.click();await expect.poll(()=>keys.length).toBe(2);expect(keys[1]).toBe(keys[0]);
 await held.fulfill({status:201,json:{id:2}});await expect(input).toHaveValue('');
 await expect(form).toHaveAttribute('aria-busy','false');
});
test('лимиты названий соответствуют API, пустой ввод не отправляется',async({page})=>{
 await page.route('**/api/**',async route=>{const path=new URL(route.request().url()).pathname;await route.fulfill({json:path==='/api/auth/me'?{id:1,username:'tester'}:[]});});
 await page.goto('/');
 await expect(page.getByLabel('Название задачи',{exact:true})).toHaveAttribute('maxlength','255');
 await expect(page.getByLabel('Название предмета',{exact:true})).toHaveAttribute('maxlength','120');
 await expect(page.getByLabel('Название дедлайна',{exact:true})).toHaveAttribute('maxlength','255');
 await page.getByLabel('Название задачи',{exact:true}).fill('   ');
 await expect(page.getByRole('form',{name:'Новая задача'}).getByRole('button',{name:'Добавить +',exact:true})).toBeDisabled();
});
