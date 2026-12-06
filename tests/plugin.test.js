import { test } from 'node:test'
import { readdir, readFile } from 'node:fs/promises'
import { Linter } from './utils/biome.js'
import manifest from '../biome-manifest.json' with { type: 'json' }
import pkg from '../package.json' with { type: 'json' }

test('Plugin', async t => {
  await t.test('exports every rule with matching tests and docs', async t => {
    const files = await readdir(new URL('../src/rules/', import.meta.url))
    const names = files.map(file => file.slice(0, -3)).sort()
    const [rules] = manifest.plugins.rules

    t.assert.deepStrictEqual(Object.keys(rules).sort(), names)

    for (const name of names) {
      const source = await readFile(
        new URL(`../src/rules/${name}.js`, import.meta.url), 'utf8')
      const docs = await readFile(
        new URL(`../docs/rules/${name}.md`, import.meta.url), 'utf8')
      const tests = await readFile(
        new URL(`./rules/${name}.test.js`, import.meta.url), 'utf8')

      t.assert.strictEqual(rules[name], `./src/rules/${name}.js`)
      t.assert.ok(source.includes(`export const ${name} = defineRule(`))
      t.assert.ok(docs.startsWith(`# ${name}\n`))
      t.assert.ok(tests.includes(`tester.run('${name}', rule, {`))
    }
  })

  await t.test('recommended', async t => {
    t.beforeEach(t => {
      t.linter = new Linter()
      t.config = {
        plugins: [{
          path: `${pkg.name}/presets/recommended`,
          includes: ['**/*.test.js', '**/test/utils/setup.js']
        }]
      }
    })

    await t.test('reports all five violations', async t => {
      const messages = await t.linter.verify(`
import { test } from 'node:test'
import assert from 'node:assert/strict'
process.on('unhandledRejection', handler)
test('subject', t => {
  assert.ok(true)
  t.todo()
  prepare(t)
  process.exit(1)
})`, t.config, 'consumer.test.js')

      t.assert.deepStrictEqual(messages.map(({ message }) => message), [
        'Let Node handle unhandled rejections.',
        'Use the test context assertion API.',
        'Include a reason for this todo.',
        'Keep test context inside the test and its hooks.',
        'Let the test runner exit after cleanup.'
      ])
      t.assert.ok(messages.every(({ severity }) => severity === 'error'))
    })

    await t.test('accepts context utilities and helper results', async t => {
      const messages = await t.linter.verify(`
import { test } from 'node:test'
test('subject', t => {
  const value = prepare()
  t.assert.ok(value)
  t.todo('Coverage missing')
})`, t.config, 'consumer.test.js')

      t.assert.deepStrictEqual(messages, [])
    })

    await t.test('checks explicitly selected setup files', async t => {
      const messages = await t.linter.verify('process.exit(1)', t.config,
        'test/utils/setup.js')

      t.assert.deepStrictEqual(messages.map(({ message }) => message),
        ['Let the test runner exit after cleanup.'])
    })

    await t.test('leaves files outside consumer scope alone', async t => {
      const messages = await t.linter.verify('process.exit(1)', t.config,
        'src/index.js')

      t.assert.deepStrictEqual(messages, [])
    })
  })
})
