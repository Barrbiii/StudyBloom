import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openPlanner} from '../e2e-support/openPlanner.ts';
function fixture(errors,ready=true){
 const calls=[];
 const page={
  async goto(url){calls.push(['goto',url]);const error=errors.shift();if(error)throw error;return 'document';},
  request:{async get(url){calls.push(['GET',url]);return {ok:()=>ready,status:()=>ready?200:503};}},
 };
 return {page,calls};
}
test('обычное открытие не делает повторов и дополнительных запросов',async()=>{
 const {page,calls}=fixture([]);assert.equal(await openPlanner(page),'document');assert.deepEqual(calls,[['goto','/']]);
});
test('только явная смена сети допускает повтор после ready',async()=>{
 const {page,calls}=fixture([Error('page.goto: net::ERR_NETWORK_CHANGED')]);
 assert.equal(await openPlanner(page),'document');assert.deepEqual(calls,[['goto','/'],['GET','/api/ready'],['goto','/']]);
});
test('повтор ограничен тремя открытиями, постоянная ошибка не скрывается',async()=>{
 const error=Error('net::ERR_NETWORK_CHANGED');const {page,calls}=fixture([error,error,error]);
 await assert.rejects(openPlanner(page),e=>e===error);
 assert.equal(calls.filter(([kind])=>kind==='goto').length,3);assert.equal(calls.filter(([kind])=>kind==='GET').length,2);
});
test('иная ошибка не повторяется',async()=>{
 const error=Error('net::ERR_CONNECTION_REFUSED');const {page,calls}=fixture([error]);
 await assert.rejects(openPlanner(page),e=>e===error);assert.deepEqual(calls,[['goto','/']]);
});
test('отказ готовности прекращает повтор, мутации helper не вызывает',async()=>{
 const {page,calls}=fixture([Error('net::ERR_NETWORK_CHANGED')],false);
 await assert.rejects(openPlanner(page),/HTTP 503/);assert.deepEqual(calls,[['goto','/'],['GET','/api/ready']]);
});
