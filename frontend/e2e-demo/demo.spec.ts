import { openPlanner } from '../e2e-support/openPlanner';
import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';

test('CLI-демопрофиль: реальные примеры и мобильный ежедневник',async({page},info)=>{
  test.setTimeout(120000);
  page.on('response',response=>{
    const path=new URL(response.url()).pathname;
    if(path.startsWith('/api/')&&response.status()>=400)
      console.log('API status:',response.request().method(),path,response.status());
  });
  page.on('requestfailed',request=>{
    const path=new URL(request.url()).pathname;
    if(path.startsWith('/api/')) console.log('API network failure:',request.method(),path);
  });
  const username='demo_browser_'+randomUUID().replaceAll('-','');
  const password=randomUUID()+randomUUID();
  execFileSync('python3',['../scripts/create-demo.py','--username',username],{
    env:{...process.env,STUDYBLOOM_DEMO_PASSWORD:password},timeout:60000,stdio:'pipe',
  });
  await openPlanner(page);
  await page.getByLabel('Логин',{exact:true}).fill(username);
  await page.getByLabel('Пароль',{exact:true}).fill(password);
  await page.getByRole('button',{name:'Войти',exact:true}).click();
  await expect(page.getByRole('navigation')).toBeVisible();
  await expect(page.locator('.task')).toHaveCount(3);
  await expect(page.locator('.lesson-card')).toHaveCount(2);
  await expect(page.locator('.habit-card')).toHaveCount(2);
  await expect(page.locator('.calendar-event')).toContainText('[Демо] Репетиция выступления');
  const overview=page.getByRole('region',{name:'Обзор и аналитика',exact:true});
  await expect(overview.locator('.insight-stats')).toContainText('1 / 3');
  await expect(overview.locator('.insight-stats')).toContainText('0 / 2');
  await expect(overview).toContainText('0 минут завершённой концентрации');
  await expect(page.getByText('Твоя первая сессия ещё впереди.',{exact:true})).toBeVisible();
  await page.screenshot({path:info.outputPath('demo-desktop.png')});
  await page.getByLabel('Длительность в минутах',{exact:true}).fill('1');
  await page.getByRole('button',{name:'Начать сессию',exact:true}).click();
  await expect(page.getByRole('button',{name:'Пауза',exact:true})).toBeVisible();
  for(const width of [360,390,768]){
    await page.setViewportSize({width,height:844});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.locator('#tasks').scrollIntoViewIfNeeded();
    await page.screenshot({path:info.outputPath(`demo-tasks-${width}.png`)});
    await page.locator('.calendar').scrollIntoViewIfNeeded();
    await page.screenshot({path:info.outputPath(`demo-calendar-${width}.png`)});
  }
  await expect(page.getByRole('alert')).toHaveCount(0);
  // Let the real server clock elapse. No clock mocking and no direct database writes.
  const finish=page.getByRole('button',{name:'Сохранить завершённую сессию',exact:true});
  await expect(finish).toBeVisible({timeout:70000});
  await finish.click();
  await expect(page.locator('.focus-history li')).toHaveCount(1);
  await expect(overview).toContainText('1 минута завершённой концентрации');
  const sessions=await page.request.get('/api/pomodoro/history');
  const history=await sessions.json();
  expect(history).toHaveLength(1);expect(history[0].state).toBe('completed');
  await overview.scrollIntoViewIfNeeded();
  await page.screenshot({path:info.outputPath('demo-real-focus.png')});
  await page.reload();
  await expect(page.locator('.task')).toHaveCount(3);
  await expect(page.getByRole('region',{name:'Обзор и аналитика',exact:true})).toContainText('1 минута завершённой концентрации');
});
