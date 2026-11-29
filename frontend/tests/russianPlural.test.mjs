import { test } from 'node:test';
import assert from 'node:assert/strict';
import { russianPlural } from '../src/russianPlural.ts';
test('русские счётчики учитывают окончания, исключения11–14 и дроби',()=>{
  const forms=['минута','минуты','минут'];
  for(const [value,expected] of [[0,'минут'],[1,'минута'],[2,'минуты'],[5,'минут'],[11,'минут'],[12,'минут'],[14,'минут'],[21,'минута'],[22,'минуты'],[25,'минут'],[101,'минута'],[111,'минут'],[1.5,'минуты']]){
    assert.equal(russianPlural(value,forms),expected,String(value));
  }
});
