import { ast, defineRule, registerDiagnostic } from '@biomejs/runtime/plugin'
import { bare, enclosing, resolve } from '../util.js'

// The assertion functions of `node:assert`, without its constructors
const methods = new Set([
  'ok', 'fail', 'equal', 'notEqual', 'deepEqual', 'notDeepEqual',
  'deepStrictEqual', 'notDeepStrictEqual', 'strictEqual', 'notStrictEqual',
  'partialDeepStrictEqual', 'match', 'doesNotMatch', 'throws', 'rejects',
  'doesNotThrow', 'doesNotReject', 'ifError', 'strict'
])

export const useContextAssert = defineRule({
  query: ast('JS_CALL_EXPRESSION', { semantic: true }),

  run(node, { model }) {
    const api = resolve(model, node.callee)

    if (api?.root !== 'assert' || enclosing(model, node) !== 'context')
      return

    const path = api.path[0] === 'strict'
      ? api.path.slice(1) : api.path
    const assertion = path.length === 1 && methods.has(path[0]) ||
      !path.length && (api.callable || api.path[0] === 'strict')

    if (assertion)
      registerDiagnostic(bare(node.callee), 'error',
        'Use the test context assertion API.')
  }
})
