import { RuleTester } from '../utils/biome.js'

const rule = new URL('../../src/rules/noProcessExit.js', import.meta.url)
const message = 'Let the test runner exit after cleanup.'
const tester = new RuleTester()

tester.run('noProcessExit', rule, {
  valid: [
    `import nodeProcess from 'node:process'
const process = { exit() {} }
function cleanup(action = () => process.exit()) {
  const process = nodeProcess
  action()
}
cleanup()`,
    `process.exitCode = 1`,
    `process.kill(process.pid)`,
    `const process = { exit() {} }; process.exit()`,
    `function finish(process) { process.exit(1) }`,
    `import process from './process.js'; process.exit()`,
    `import process from 'node:process'
function finish(process) { process.exit() }`,
    `import { exit } from './process.js'; exit()`,
    `import process from 'node:process'; process[method]()`,
    `let target = process; target = fixture; target.exit()`,
    `const first = second; const second = first; first.exit()`,
  ],
  invalid: [
    {
      code: `import process from 'node:process'
function cleanup(action = () => process.exit()) {
  const process = { exit() {} }
  action()
}
cleanup()`,
      errors: [{
        message,
        line: 2, column: 33, endLine: 2, endColumn: 45
      }]
    },
    {
      code: `process.exit(1)`,
      errors: [
        {
          message,
          line: 1, column: 1,
          endLine: 1, endColumn: 13
        },
      ]
    },
    {
      code: `import process from 'node:process'
process.exit()`,
      errors: [
        {
          message,
          line: 2, column: 1,
          endLine: 2, endColumn: 13
        },
      ]
    },
    {
      code: `import * as runtime from 'node:process'
runtime.exit(1)`,
      errors: [
        {
          message,
          line: 2, column: 1,
          endLine: 2, endColumn: 13
        },
      ]
    },
    {
      code: `import { exit as finish } from 'node:process'
finish(1)`,
      errors: [
        {
          message,
          line: 2, column: 1,
          endLine: 2, endColumn: 7
        },
      ]
    },
    {
      code: `import runtime from 'process'
runtime['exit'](1)`,
      errors: [
        {
          message,
          line: 2, column: 1,
          endLine: 2, endColumn: 16
        },
      ]
    },
    {
      code: `const runtime = process
runtime.exit()`,
      errors: [
        {
          message,
          line: 2, column: 1,
          endLine: 2, endColumn: 13
        },
      ]
    },
    {
      code: `const { exit: finish } = process
finish()`,
      errors: [
        {
          message,
          line: 2, column: 1,
          endLine: 2, endColumn: 7
        },
      ]
    },
    {
      code: `process.exit(1); process.exit(2)`,
      errors: [
        {
          message,
          line: 1, column: 1,
          endLine: 1, endColumn: 13
        },
        {
          message,
          line: 1, column: 18,
          endLine: 1, endColumn: 30
        },
      ]
    },
    {
      code: `process?.exit?.(1)`,
      errors: [
        {
          message,
          line: 1, column: 1,
          endLine: 1, endColumn: 14
        },
      ]
    },
  ]
})
