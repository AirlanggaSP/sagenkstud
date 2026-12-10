const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { parseJsLiteral } = require('../scripts/js-literal')

test('parses data-only JavaScript literals', () => {
  assert.deepEqual(
    parseJsLiteral(`{"ok":true,"name":"A\\nB","items":[1, -2.5, null, {"fx":"x"}],}`),
    { ok: true, name: 'A\nB', items: [1, -2.5, null, { fx: 'x' }] }
  )
})

test('build uses the bundled manifest when source files are omitted', () => {
  const repo = path.resolve(__dirname, '..')
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'sagenk-build-'))
  try {
    fs.mkdirSync(path.join(fixture, 'scripts'))
    fs.mkdirSync(path.join(fixture, 'contents'))
    fs.copyFileSync(
      path.join(repo, 'scripts', 'build.js'),
      path.join(fixture, 'scripts', 'build.js')
    )
    fs.copyFileSync(
      path.join(repo, 'scripts', 'js-literal.js'),
      path.join(fixture, 'scripts', 'js-literal.js')
    )
    fs.copyFileSync(
      path.join(repo, 'contents', 'manifest.json'),
      path.join(fixture, 'contents', 'manifest.json')
    )

    const result = spawnSync(
      process.execPath,
      [path.join(fixture, 'scripts', 'build.js')],
      { cwd: '/', encoding: 'utf8' }
    )
    assert.equal(result.status, 0, result.stderr)
    assert.match(result.stdout, /using the committed manifest/)
  } finally {
    fs.rmSync(fixture, { recursive: true, force: true })
  }
})

test('build prunes stale generated images but keeps manually named assets', () => {
  const repo = path.resolve(__dirname, '..')
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'sagenk-build-'))
  try {
    fs.mkdirSync(path.join(fixture, 'scripts'))
    fs.mkdirSync(path.join(fixture, 'contents'))
    fs.mkdirSync(path.join(fixture, 'mysrc'))
    fs.mkdirSync(path.join(fixture, 'public', 'assets', 'demo'), { recursive: true })
    fs.mkdirSync(path.join(fixture, 'public', 'assets', 'old-subject'), { recursive: true })
    fs.copyFileSync(
      path.join(repo, 'scripts', 'build.js'),
      path.join(fixture, 'scripts', 'build.js')
    )
    fs.copyFileSync(
      path.join(repo, 'scripts', 'js-literal.js'),
      path.join(fixture, 'scripts', 'js-literal.js')
    )
    fs.writeFileSync(path.join(fixture, 'mysrc', 'Belajar_Demo.html'), '<title>Demo</title>')
    fs.writeFileSync(path.join(fixture, 'public', 'assets', 'demo', 'demo-old-lesson-0.jpg'), 'stale')
    fs.writeFileSync(path.join(fixture, 'public', 'assets', 'demo', 'question-67.png'), 'keep')
    fs.writeFileSync(path.join(fixture, 'public', 'assets', 'old-subject', 'old-subject-lesson-0.jpg'), 'stale')
    fs.writeFileSync(path.join(fixture, 'public', 'assets', 'homeimg.jpg'), 'keep')

    const result = spawnSync(
      process.execPath,
      [path.join(fixture, 'scripts', 'build.js')],
      { cwd: '/', encoding: 'utf8' }
    )
    assert.equal(result.status, 0, result.stderr)
    assert.equal(
      fs.existsSync(
        path.join(fixture, 'public', 'assets', 'demo', 'demo-old-lesson-0.jpg')
      ),
      false
    )
    assert.equal(
      fs.existsSync(path.join(fixture, 'public', 'assets', 'demo', 'question-67.png')),
      true
    )
    assert.equal(
      fs.existsSync(path.join(fixture, 'public', 'assets', 'old-subject')),
      false
    )
    assert.equal(
      fs.existsSync(path.join(fixture, 'public', 'assets', 'homeimg.jpg')),
      true
    )
  } finally {
    fs.rmSync(fixture, { recursive: true, force: true })
  }
})
