import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { mediaHandlers } from '@laterbox/worker/handlers'
import { matches } from '@laterbox/library'
import { createDatabase } from './fixtures/database.js'
import { media } from './fixtures/ai.js'

const owner = '11111111-1111-1111-1111-111111111111'
const other = '22222222-2222-2222-2222-222222222222'

test('media handlers read private originals, recheck consent and filter bad output', async () => {
  for (const { operation, file, text, error } of media) {
    const content = await readFile(new URL('./fixtures/ai/' + file, import.meta.url))
    const type = { png: 'image/png', ogg: 'audio/ogg', wav: 'audio/wav' }[file.split('.').pop()]
    const blob = new Blob([content], { type })
    const job = { owner, ref: { table: 'items', id: other }, operation }
    let current = true
    const filters = {}
    const client = {
      from: table => {
        assert.equal(table, 'items')
        return {
          select() { return this },
          eq(key, value) { filters[key] = value; return this },
          maybeSingle: () => ({ data: { asset: 'private' } }),
        }
      },
      storage: {
        from(bucket) {
          assert.equal(bucket, 'inbox-images')
          return { download(path) {
            assert.equal(path, owner + '/private/original')
            return { data: blob }
          } }
        },
      },
      rpc: () => ({ data: current }),
    }
    let calls = 0
    const provider = async original => {
      calls++
      assert.equal(original, blob)
      if (file === 'unreadable.png') return { text: '=z' }
      if (file === 'silence.ogg') return { text: 'you', confidence: 0.03 }
      return { text }
    }
    const handler = mediaHandlers(client, { [operation]: provider })[operation]
    const run = () => handler(job, new AbortController().signal)
    if (error) {
      await assert.rejects(run(), /Unsupported media/)
      assert.equal(calls, 0)
    } else {
      assert.deepEqual(await run(), { text })
      assert.deepEqual(filters, { user_id: owner, type: operation === 'ocr' ? 'image' : 'voice', id: other, archived: false })
      current = false
      await assert.rejects(run(), /Expired lease/)
      assert.equal(calls, 1)
    }
  }
})

test('corrections rotate downstream jobs, survive tagging, and never alter originals', async t => {
  const db = await createDatabase()
  t.after(() => db.close())
  const scalar = async (sql, args = []) => (await db.query('select ' + sql + ' as value', args)).rows[0].value
  const claim = op => scalar('claim_ai_job(array[$1])', [op])
  const page = async () => (await db.query('select * from ai_media_page($1)', [owner])).rows
  const correction = (id, revision) => scalar('correct_ai_media($1,$2,$3,$4)', [owner, id, revision, 'Monday rehearsal'])
  await db.exec(`
    set app.uid = '${owner}';
    update profiles set ai_processing = true;
    insert into items(user_id,type,asset,size_bytes,duration_ms)
      values(auth.uid(),'image',gen_random_uuid(),null,null),
            (auth.uid(),'voice',gen_random_uuid(),1500,3300);
  `)
  for (const [op, sample] of [['ocr', media[0]], ['transcribe', media[3]]]) {
    const job = await claim(op)
    const { id, revision } = job.ref
    const original = await scalar('(select asset from items where id = $1)', [id])
    assert.equal(await scalar("finish_ai_job($1,$2,'succeeded',$3)", [job.id, job.lease, sample.text]), true)
    const embed = await claim('embed')
    const suggest = await claim('suggest')
    assert.equal(embed.ref.revision, revision)
    assert.equal(await scalar('ai_media_text($1,$2)', [embed.id, embed.lease]), sample.text)
    await db.exec("set role authenticated; set app.uid = '" + other + "'")
    assert.deepEqual(await page(), [])
    assert.equal(await correction(id, revision), false)
    await db.exec("set app.uid = '" + owner + "'")
    const hit = async query => {
      const row = (await page()).find(row => row.id === id)
      assert.equal(row.asset, original)
      return matches({ extractedText: row.correctedText ?? row.text }, 'All', query)
    }
    assert.equal(await hit(sample.text), true)
    assert.equal(await correction(id, revision), true)
    assert.equal(await correction(id, revision), false)
    assert.equal(await hit(sample.text), false)
    assert.equal(await hit('Monday rehearsal'), true)
    await db.query("update items set tags = array['work'] where id = $1", [id])
    assert.equal(await hit('Monday rehearsal'), true)
    assert.equal(await scalar('(select asset from items where id = $1)', [id]), original)
    await db.exec('reset role')
    for (const stale of [embed, suggest])
      assert.equal(await scalar('ai_job_current($1,$2)', [stale.id, stale.lease]), false)
    const replacement = await claim('embed')
    assert.equal(await scalar('ai_media_text($1,$2)', [replacement.id, replacement.lease]), 'Monday rehearsal')
    await db.query('delete from items where id = $1', [id])
    assert.equal(await scalar('ai_job_current($1,$2)', [replacement.id, replacement.lease]), false)
  }
})
