import { test } from 'node:test'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Linter } from './utils/biome.js'

const util = fileURLToPath(new URL('../src/util.js', import.meta.url))

test('API recognition', async t => {
  t.beforeEach(async t => {
    t.linter = new Linter()
    t.dir = await mkdtemp(join(tmpdir(), 'probe-'))
    t.config = { plugins: [join(t.dir, 'identity.js')] }

    await writeFile(t.config.plugins[0], `
import { ast, defineRule, registerDiagnostic } from '@biomejs/runtime/plugin'
import { registration, resolve } from '${util}'

export const identity = defineRule({
  query: ast('JS_CALL_EXPRESSION', { semantic: true }),
  run(node, { model }) {
    const api = resolve(model, node.callee)
    const entry = registration(model, node)

    registerDiagnostic(node, 'information', JSON.stringify({
      root: api?.root ?? null, path: api?.path ?? null,
      kind: entry?.kind ?? null
    }))
  }
})`)
  })

  t.afterEach(t => rm(t.dir, { recursive: true }))

  await t.test('separates suite, test, and nested hook contexts', async t => {
    const messages = await t.linter.verify(`
import { describe, test } from 'node:test'
describe('suite', suite => {
  suite.diagnostic('suite')
  test('test', context => {
    context.beforeEach(hook => hook.todo('Missing coverage'))
  })
})`, t.config)

    t.assert.deepStrictEqual(messages.map(({ message }) =>
      JSON.parse(message)), [
      { root: 'test', path: ['describe'], kind: 'suite-context' },
      { root: 'suite-context', path: ['diagnostic'], kind: null },
      { root: 'test', path: ['test'], kind: 'context' },
      { root: 'context', path: ['beforeEach'], kind: 'context' },
      { root: 'context', path: ['todo'], kind: null }
    ])
  })

  await t.test('resolves aliases without confusing shadowed bindings',
    async t => {
      const messages = await t.linter.verify(`
import { test as check } from 'node:test'
const run = check
run('test', context => {
  const local = context
  local.todo('Missing coverage')
  { const local = fixture; local.todo() }
})`, t.config)

      t.assert.deepStrictEqual(messages.map(({ message }) =>
        JSON.parse(message)), [
        { root: 'test', path: ['test'], kind: 'context' },
        { root: 'context', path: ['todo'], kind: null },
        { root: null, path: null, kind: null }
      ])
    })

  await t.test('rejects circular aliases and reassigned contexts', async t => {
    const messages = await t.linter.verify(`
import { test } from 'node:test'
const first = second
const second = first
first.todo()
test('test', context => { context = fixture; context.todo() })`, t.config)

    t.assert.deepStrictEqual(messages.map(({ message }) =>
      JSON.parse(message)), [
      { root: null, path: null, kind: null },
      { root: 'test', path: ['test'], kind: 'context' },
      { root: null, path: null, kind: null }
    ])
  })

  await t.test('keeps object spread precedence when reading options',
    async t => {
      const config = { plugins: [join(t.dir, 'options.js')] }

      await writeFile(config.plugins[0], `
import { ast, defineRule, registerDiagnostic } from '@biomejs/runtime/plugin'
import { property } from '${util}'

export const options = defineRule({
  query: ast('JS_OBJECT_EXPRESSION'),
  run(node) {
    const value = property(node, 'todo')

    registerDiagnostic(node, 'information',
      value === undefined ? 'unresolved' : value?.text ?? 'absent')
  }
})`)

      const messages = await t.linter.verify(`
const first = { todo: true, ...options }
const second = { ...options, todo: 'Missing coverage' }
const third = { todo: true, todo: false }
const fourth = { skip: true }`, config)

      t.assert.deepStrictEqual(messages.map(({ message }) => message),
        ['unresolved', "'Missing coverage'", 'false', 'absent'])
    })
})
