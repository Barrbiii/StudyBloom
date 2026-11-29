import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';

test('CLI-демопрофиль: реальные примеры и мобильный ежедневник',async({page},info)=>{
  const username='demo_browser_'+randomUUID().replaceAll('-','');
  const password=randomUUID()+randomUUID();
  execFileSync('python3',['../scripts/create-demo.py','--username',username],{
    env:{...process.env,STUDYBLOOM_DEMO_PASSWORD:password},timeout:60000,stdio:'pipe',
  });
  await page.goto('/');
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
  for(const width of [360,390,768]){
    await page.setViewportSize({width,height:844});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.locator('#tasks').scrollIntoViewIfNeeded();
    await page.screenshot({path:info.outputPath(`demo-tasks-${width}.png`)});
    await page.locator('.calendar').scrollIntoViewIfNeeded();
    await page.screenshot({path:info.outputPath(`demo-calendar-${width}.png`)});
  }
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.task')).toHaveCount(3);
});
