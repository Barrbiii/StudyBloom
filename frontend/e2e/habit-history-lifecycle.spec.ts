import {test,expect} from '@playwright/test';
async function setup(page:any){
  const held:any[]=[];
  await page.route('**/api/**',async(route:any)=>{
    const url=new URL(route.request().url());let json:any=[];
    if(url.pathname==='/api/auth/me')json={id:1,username:'tester'};
    if(url.pathname==='/api/habits')json=['Читать','Повторять'].map((name,i)=>({id:i+1,name,target:1,unit:'раз',archived:false,value:0,day_target:1,completed:false,current_streak:0,best_streak:0,completed_days:0}));
    if(url.pathname.startsWith('/api/habits/')&&url.pathname.endsWith('/history')){held.push(route);return;}
    await route.fulfill({json});
  });
  await page.goto('/#habits');await expect(page.locator('.habit-card')).toHaveCount(2);
  return held;
}
async function deliver(page:any,route:any,status=200){
  const done=page.waitForResponse((r:any)=>r.url()===route.request().url());
  await route.fulfill({status,json:[]});await done;
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
}
for(const status of [200,503])test(`история: старый ответ ${status} не заменяет выбранную привычку`,async({page})=>{
  const held=await setup(page);
  await page.locator('.habit-card').nth(0).getByRole('button',{name:'История привычки',exact:true}).click();
  await expect.poll(()=>held.length).toBe(1);
  await page.locator('.habit-card').nth(1).getByRole('button',{name:'История привычки',exact:true}).click();
  await expect.poll(()=>held.length).toBe(2);await deliver(page,held[1]);
  const panel=page.getByRole('region',{name:'История привычки',exact:true});
  await expect(panel).toContainText('Повторять: последние 30 дней');
  await deliver(page,held[0],status);
  await expect(panel).toContainText('Повторять: последние 30 дней');
  await expect(panel.getByRole('alert')).toHaveCount(0);
});
for(const action of ['close','escape','day','archive'])test(`история: ${action} отменяет ожидающий ответ`,async({page})=>{
  const held=await setup(page);
  const opener=page.locator('.habit-card').first().getByRole('button',{name:'История привычки',exact:true});
  await opener.click();await expect.poll(()=>held.length).toBe(1);
  const panel=page.getByRole('region',{name:'История привычки',exact:true});
  await expect(panel.getByRole('status')).toContainText('Загружаем');
  if(action==='close')await panel.getByRole('button',{name:'Закрыть историю'}).click();
  if(action==='escape'){await expect(panel.getByRole('button',{name:'Закрыть историю'})).toBeFocused();await page.keyboard.press('Escape');await expect(opener).toBeFocused();}
  if(action==='day')await page.getByLabel('День привычек',{exact:true}).fill('2026-11-01');
  if(action==='archive')await page.getByLabel('Показать архив',{exact:true}).check();
  await expect(panel).toHaveCount(0);await deliver(page,held[0]);await expect(panel).toHaveCount(0);
});
test('история: текущая ошибка допускает повтор, не теряя выбор',async({page})=>{
  const held=await setup(page);await page.locator('.habit-card').first().getByRole('button',{name:'История привычки',exact:true}).click();
  await expect.poll(()=>held.length).toBe(1);await deliver(page,held[0],503);
  const panel=page.getByRole('region',{name:'История привычки',exact:true});
  await expect(panel.getByRole('alert')).toContainText('Не удалось');
  await panel.getByRole('button',{name:'Повторить загрузку истории'}).click();
  await expect.poll(()=>held.length).toBe(2);await deliver(page,held[1]);
  await expect(panel).toContainText('Читать: последние 30 дней');await expect(panel).toContainText('Отметок за этот период нет.');
});
