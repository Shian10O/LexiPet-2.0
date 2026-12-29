import test from 'node:test';import assert from 'node:assert/strict';import {currentStorageEvent,shouldWriteDataset} from '../services/storageSync';
test('Queued obsolete tab events cannot roll back a newer word/completion snapshot; received data never echoes over a later snapshot',()=>{
 const old=JSON.stringify([{id:'w',contexts:[{id:'c'}]}]);const saved=JSON.stringify([{id:'w',contexts:[{id:'c',fedAt:100}]}]);
 assert.equal(currentStorageEvent(old,saved),false);assert.equal(currentStorageEvent(saved,saved),true);
 assert.equal(shouldWriteDataset(old,saved,old),false);assert.equal(shouldWriteDataset(saved,saved),false);
 assert.equal(shouldWriteDataset(saved,old),true);assert.equal(currentStorageEvent(null,null),false);
 const removed='[]';assert.equal(currentStorageEvent(removed,removed),true);assert.equal(shouldWriteDataset(removed,removed,removed),false);
});
