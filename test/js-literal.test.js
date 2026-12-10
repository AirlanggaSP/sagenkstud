const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { parseJsLiteral } = require('../scripts/js-literal')

test('parses data-only JavaScript literals', () => {
  assert.deepEqual(
    parseJsLiteral(`{"ok":true,"name":"A\\nB","items":[1, -2.5, null, {"fx":"x"}],}`),
    { ok: true, name: 'A\nB', items: [1, -2.5, null, { fx: 'x' }] }
  )
})

test('build starts outside the repository working directory', () => {
  const repo = path.resolve(__dirname, '..')
  const result = spawnSync(process.execPath, [path.join(repo, 'scripts', 'build.js')], {
    cwd: '/',
    env: process.env,
  })
  assert.equal(result.status, 0, result.stderr.toString())
})
