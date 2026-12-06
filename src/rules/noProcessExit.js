import { ast, defineRule, registerDiagnostic } from '@biomejs/runtime/plugin'
import { bare, resolve } from '../util.js'

export const noProcessExit = defineRule({
  query: ast('JS_CALL_EXPRESSION', { semantic: true }),

  run(node, { model }) {
    const api = resolve(model, node.callee)

    if (api?.root === 'process' && api.path.join('.') === 'exit')
      registerDiagnostic(bare(node.callee), 'error',
        'Let the test runner exit after cleanup.')
  }
})
