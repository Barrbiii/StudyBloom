import { test, expect } from '@playwright/test';

for(const failure of ['503','network','429']) test(`после регистрации и ошибки входа ${failure} повторяется только вход`,async({page})=>{
  let registrations=0,logins=0;
  await page.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/api/auth/me'){await route.fulfill({status:401,json:{detail:'login'}});return;}
    if(path==='/api/auth/register'){
      registrations++;await route.fulfill({status:201,json:{id:1,username:'new_user'}});return;
    }
    if(path==='/api/auth/login'){
      if(++logins===1){
        if(failure==='network')await route.abort('failed');
        else await route.fulfill({status:Number(failure),json:{detail:'unavailable'}});
      }else await route.fulfill({json:{id:1,username:'new_user'}});
      return;
    }
    await route.fulfill({json:[]});
  });
  await page.goto('/');
  await page.getByRole('button',{name:'Нет аккаунта? Зарегистрироваться',exact:true}).click();
  await page.getByLabel('Логин',{exact:true}).fill('new_user');
  await page.getByLabel('Пароль',{exact:true}).fill('private-password-123');
  await page.getByRole('button',{name:'Создать аккаунт',exact:true}).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByLabel('Логин',{exact:true})).toHaveValue('new_user');
  await expect(page.getByLabel('Пароль',{exact:true})).toHaveValue('private-password-123');
  await page.getByRole('button',{name:'Войти',exact:true}).click();
  await expect(page.getByRole('navigation')).toBeVisible();
  expect(registrations).toBe(1);expect(logins).toBe(2);
});
