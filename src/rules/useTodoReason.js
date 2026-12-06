import {
  ast, defineRule, nodeKinds, registerDiagnostic
} from '@biomejs/runtime/plugin'
import {
  argumentsOf, bare, property, registration, resolve, same, string
} from '../util.js'

const calls = nodeKinds('JS_CALL_EXPRESSION')
const literals = nodeKinds(
  'JS_STRING_LITERAL_EXPRESSION', 'JS_NUMBER_LITERAL_EXPRESSION',
  'JS_BIGINT_LITERAL_EXPRESSION', 'JS_BOOLEAN_LITERAL_EXPRESSION',
  'JS_NULL_LITERAL_EXPRESSION', 'JS_REGEX_LITERAL_EXPRESSION')
const message = 'Include a reason for this todo.'

const missing = node => node == null ? false : literals.has(node)
  ? !string(node)?.trim()
  : node.kind === 'JS_TEMPLATE_EXPRESSION' && !node.tag &&
    node.elements.every(element =>
      element.kind === 'JS_TEMPLATE_CHUNK_ELEMENT') &&
    !node.elements.map(element => element.text).join('').trim()

const disabled = node => node?.kind === 'JS_BOOLEAN_LITERAL_EXPRESSION' &&
  node.valueToken === 'false'

// A `t.todo(reason)` call that gives `callback`'s context a reason
const reasoned = (model, callback) => callback?.descendants(calls)
  .some(call => {
    const api = resolve(model, call.callee)
    const [reason] = argumentsOf(call)

    return api?.root === 'context' && api.path.join('.') === 'todo' &&
      reason && !missing(reason) && same(api.callback, callback)
  })

export const useTodoReason = defineRule({
  query: ast('JS_CALL_EXPRESSION', { semantic: true }),

  run(node, { model }) {
    const api = resolve(model, node.callee)

    if (api?.root === 'context' && api.path.join('.') === 'todo') {
      const [reason] = argumentsOf(node)

      if (!reason || missing(reason))
        registerDiagnostic(node, 'error', message)

      return
    }

    const entry = registration(model, node)

    if (!entry || entry.kind === 'hook')
      return

    const reason = property(entry.options, 'todo')
    const marked = entry.variant === 'todo' ||
      !disabled(reason) && missing(reason)

    if (marked && !reasoned(model, entry.callback))
      registerDiagnostic(entry.variant === 'todo' ? bare(node.callee) : reason,
        'error', message)
  }
})
