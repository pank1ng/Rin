import test from 'node:test'
import assert from 'node:assert/strict'
import { removePublicArticleDetailCache } from './cache-privacy.mjs'
test('removes only per-article detail entries; preserves public paginated feeds',()=>{
 const result=removePublicArticleDetailCache(JSON.stringify({feed_3:{content:'private'},feed_alias:{content:'private'},feeds_normal_0_20:{data:[1]},feeds_draft_0_20:{data:[]},'client.theme':'dark'}))
 assert.equal(result.removed,2);assert.deepEqual(Object.keys(result.value),['feeds_normal_0_20','feeds_draft_0_20','client.theme'])
})
test('rejects malformed cache without mutation',()=>{for(const raw of ['{','null','[]','"text"'])assert.throws(()=>removePublicArticleDetailCache(raw))})
