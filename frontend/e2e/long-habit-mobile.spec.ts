import {test,expect} from '@playwright/test';
test('телефон: длинная привычка, история и ошибки чтения не расширяют страницу',async({page},info)=>{
 const name='Учёба'.repeat(24);
 await page.route('**/api/**',async route=>{
  const path=new URL(route.request().url()).pathname;let json:any=[];
  if(path==='/api/auth/me')json={id:1,username:'tester'};
  if(path==='/api/tasks'||path==='/api/subjects'){await route.fulfill({status:503,json:{}});return;}
  if(path==='/api/habits')json=[{id:1,name,target:10,unit:'страниц',archived:false,value:0,day_target:10,completed:false,current_streak:0,best_streak:0,completed_days:0}];
  await route.fulfill({json});
 });
 await page.goto('/#habits');await expect(page.locator('.habit-card')).toHaveCount(1);
 await page.locator('.habit-card').getByRole('button',{name:'История привычки',exact:true}).click();
 const history=page.getByRole('region',{name:'История привычки',exact:true});
 await expect(history.getByRole('heading')).toContainText(name);
 await expect(history).toContainText('Отметок за этот период нет.');
 for(const width of [360,390,768]){
  await page.setViewportSize({width,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await history.scrollIntoViewIfNeeded();
  await page.screenshot({path:info.outputPath(`long-habit-${width}.png`)});
 }
 await page.setViewportSize({width:360,height:844});
 await page.getByRole('button',{name:'Повторить загрузку предметов и дедлайнов'}).scrollIntoViewIfNeeded();
 await page.screenshot({path:info.outputPath('read-errors-mobile.png')});
});
