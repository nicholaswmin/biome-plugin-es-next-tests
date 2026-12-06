import { ast, defineRule, registerDiagnostic } from '@biomejs/runtime/plugin'
import { argumentsOf, resolve, string } from '../util.js'

const methods = new Set([
  'on', 'once', 'addListener', 'prependListener', 'prependOnceListener'
])

export const noUnhandledRejectionHandler = defineRule({
  query: ast('JS_CALL_EXPRESSION', { semantic: true }),

  run(node, { model }) {
    const api = resolve(model, node.callee)
    const [event] = argumentsOf(node)

    if (api?.root === 'process' && api.path.length === 1 &&
      methods.has(api.path[0]) && string(event) === 'unhandledRejection')
      registerDiagnostic(event, 'error',
        'Let Node handle unhandled rejections.')
  }
})
