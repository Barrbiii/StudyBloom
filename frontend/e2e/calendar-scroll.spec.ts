import { test, expect } from '@playwright/test';

test('телефон: все дни календаря доступны прокруткой и клавиатурой',async({page},info)=>{
  await page.setViewportSize({width:390,height:844});
  await page.clock.install({time:new Date('2026-11-29T12:00:00')});
  await page.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname;let json:any=[];
    if(path==='/api/auth/me')json={id:1,username:'tester'};
    if(path==='/api/subjects')json=[{id:1,name:'История искусства',color:'#8caa91'}];
    if(path==='/api/lessons')json=Array.from({length:7},(_,weekday)=>({
      id:weekday+1,subject_id:1,weekday,starts_at:'10:00',ends_at:'11:30',
      starts_on:'2026-11-01',ends_on:'2026-11-30',room:'204',teacher:'Преподаватель',
    }));
    await route.fulfill({json});
  });
  await page.goto('/#calendar');
  await page.getByRole('button',{name:'Неделя',exact:true}).click();
  const grid=page.getByRole('region',{name:'Прокручиваемая сетка календаря',exact:true});
  await expect(page.getByText('Если все 7 дней не помещаются,',{exact:false})).toBeVisible();
  await expect(page.locator('.calendar-lesson')).toHaveCount(7);
  await grid.focus();await grid.press('ArrowRight');
  await expect.poll(()=>grid.evaluate(el=>el.scrollLeft)).toBeGreaterThan(0);
  const sunday=page.getByRole('button',{name:'Изменить занятие: История искусства, 2026-11-29',exact:true});
  await sunday.focus();
  await expect(sunday).toBeInViewport();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:info.outputPath('calendar-sunday-mobile.png')});
  await sunday.press('Enter');
  await expect(page.getByLabel('Редактор занятия',{exact:true})).toBeVisible();
  await expect(page.getByLabel('Аудитория',{exact:true})).toHaveValue('204');
});
