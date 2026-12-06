import { ast, defineRule, registerDiagnostic } from '@biomejs/runtime/plugin'
import { argumentsOf, resolve } from '../util.js'

export const noContextPassing = defineRule({
  query: ast('JS_CALL_EXPRESSION', { semantic: true }),

  run(node, { model }) {
    for (const argument of argumentsOf(node)) {
      const api = resolve(model, argument)

      if (api?.root === 'context' && !api.path.length)
        registerDiagnostic(argument, 'error',
          'Keep test context inside the test and its hooks.')
    }
  }
})
