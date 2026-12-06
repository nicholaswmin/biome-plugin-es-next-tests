import { nodeKinds } from '@biomejs/runtime/plugin'

const functions = nodeKinds(
  'JS_ARROW_FUNCTION_EXPRESSION', 'JS_FUNCTION_EXPRESSION')
const callbacks = functions.union(nodeKinds('JS_METHOD_OBJECT_MEMBER'))
const owners = callbacks.union(nodeKinds(
  'JS_FUNCTION_DECLARATION', 'JS_FUNCTION_EXPORT_DEFAULT_DECLARATION',
  'JS_GETTER_OBJECT_MEMBER', 'JS_SETTER_OBJECT_MEMBER',
  'JS_METHOD_CLASS_MEMBER', 'JS_GETTER_CLASS_MEMBER',
  'JS_SETTER_CLASS_MEMBER', 'JS_CONSTRUCTOR_CLASS_MEMBER'))
const members = nodeKinds(
  'JS_STATIC_MEMBER_EXPRESSION', 'JS_COMPUTED_MEMBER_EXPRESSION')
const clauses = nodeKinds(
  'JS_IMPORT_DEFAULT_CLAUSE', 'JS_IMPORT_NAMED_CLAUSE',
  'JS_IMPORT_NAMESPACE_CLAUSE', 'JS_IMPORT_COMBINED_CLAUSE')
const patterns = nodeKinds(
  'JS_OBJECT_BINDING_PATTERN_PROPERTY',
  'JS_OBJECT_BINDING_PATTERN_SHORTHAND_PROPERTY')
const hooks = new Set(['before', 'after', 'beforeEach', 'afterEach'])
const variants = new Set(['only', 'skip', 'todo'])

const unquote = text => text?.replace(/^(['"])(.*)\1$/s, '$2')

// Node handles have no identity: the same node has the same kind, depth,
// text, and parent text.
const identity = node => [node.kind, node.ancestors().length,
  node.text, node.parent?.text].join(':')

export const same = (first, second) =>
  first != null && second != null && identity(first) === identity(second)

// Parentheses are transparent, as in ESLint's syntax tree.
export const bare = node =>
  node?.kind === 'JS_PARENTHESIZED_EXPRESSION' ? bare(node.expression) : node

const up = node =>
  node.parent?.kind === 'JS_PARENTHESIZED_EXPRESSION' ? up(node.parent) : node

export const argumentsOf = call => (call.arguments?.args ?? []).map(bare)

export const string = node => node?.kind === 'JS_STRING_LITERAL_EXPRESSION'
  ? unquote(node.valueToken) : undefined

const name = node => node.kind === 'JS_STATIC_MEMBER_EXPRESSION'
  ? node.member?.text ?? null
  : string(bare(node.member)) ?? null

const key = member => member.kind === 'JS_SHORTHAND_PROPERTY_OBJECT_MEMBER'
  ? member.name?.text
  : member.name?.kind === 'JS_LITERAL_MEMBER_NAME'
    ? unquote(member.name.value) : undefined

const value = member =>
  member.kind === 'JS_PROPERTY_OBJECT_MEMBER' ? bare(member.value) :
    member.kind === 'JS_SHORTHAND_PROPERTY_OBJECT_MEMBER' ? member.name :
      member.kind === 'JS_METHOD_OBJECT_MEMBER' ? member : undefined

export const property = (node, wanted) => {
  if (node == null)
    return null

  if (node.kind !== 'JS_OBJECT_EXPRESSION')
    return undefined

  let result = null

  for (const member of node.members)
    if (member.kind === 'JS_SPREAD' ||
      member.name?.kind === 'JS_COMPUTED_MEMBER_NAME')
      result = undefined
    else if (key(member) === wanted)
      result = value(member)

  return result
}

const owner = node => node.ancestors().find(parent => owners.has(parent))

const imported = binding => {
  const specifier = binding.parent
  const clause = specifier.ancestors().find(node => clauses.has(node))
  const module = unquote(clause?.source?.valueToken)
  const member =
    specifier.kind === 'JS_NAMED_IMPORT_SPECIFIER'
      ? unquote(specifier.name?.value) :
      specifier.kind === 'JS_SHORTHAND_NAMED_IMPORT_SPECIFIER'
        ? binding.text :
        specifier.kind === 'JS_DEFAULT_IMPORT_SPECIFIER' ? 'default' : null

  if (module === 'node:test')
    return { root: 'test', path: member === 'default' ? ['test'] :
      member ? [member] : [] }

  if (module === 'node:process' || module === 'process')
    return { root: 'process', path: member && member !== 'default'
      ? [member] : [] }

  if (['node:assert', 'node:assert/strict', 'assert', 'assert/strict']
    .includes(module))
    return { root: 'assert', path: member && member !== 'default'
      ? [member] : [], callable: member === 'default' }
}

// The function whose first parameter is `binding`, if it has no default.
const parameterOf = binding => {
  const parent = binding.parent

  if (parent.kind === 'JS_ARROW_FUNCTION_EXPRESSION')
    return parent

  if (parent.kind !== 'JS_FORMAL_PARAMETER' || parent.initializer)
    return null

  const list = parent.parent

  return same(list?.children()[0], parent) ? list.parent?.parent : null
}

export const resolve = (model, node, seen = new Set()) => {
  if (!node)
    return null

  if (node.kind === 'JS_PARENTHESIZED_EXPRESSION')
    return resolve(model, node.expression, seen)

  if (members.has(node)) {
    const object = resolve(model, node.object, seen)
    const member = name(node)

    return object && member != null
      ? { ...object, path: [...object.path, member], callable: false }
      : null
  }

  if (node.kind !== 'JS_IDENTIFIER_EXPRESSION' || !node.name)
    return null

  const binding = model.binding(node.name)

  if (!binding)
    return node.name.text === 'process'
      ? { root: 'process', path: [] } : null

  const declaration = binding.syntax()

  if (seen.has(identity(declaration)))
    return null

  seen.add(identity(declaration))

  if (binding.allWrites().length)
    return null

  if (binding.isImported())
    return imported(declaration) ?? null

  const fn = parameterOf(declaration)

  if (fn) {
    const kind = callbackKind(model, fn)

    return kind ? { root: kind, path: [], callback: fn } : null
  }

  const entry = patterns.has(declaration.parent)
    ? declaration.parent : null
  const declarator = entry ? entry.parent?.parent?.parent
    : declaration.parent

  if (declarator?.kind !== 'JS_VARIABLE_DECLARATOR' ||
    declarator.parent?.parent?.kindToken !== 'const')
    return null

  const origin = resolve(model, declarator.initializer?.expression, seen)

  if (!entry)
    return origin

  const member = entry.init ? undefined :
    entry.kind === 'JS_OBJECT_BINDING_PATTERN_SHORTHAND_PROPERTY'
      ? declaration.text :
      entry.member?.kind === 'JS_LITERAL_MEMBER_NAME'
        ? unquote(entry.member.value) : undefined

  return origin && member != null
    ? { ...origin, path: [...origin.path, member], callable: false }
    : null
}

const label = node => string(node) != null ||
  node?.kind === 'JS_TEMPLATE_EXPRESSION' && !node.tag

export const registration = (model, call) => {
  const api = resolve(model, call.callee)

  if (!api)
    return null

  const path = [...api.path]
  const variant = variants.has(path.at(-1)) ? path.pop() : null
  let kind

  if (api.root === 'test' && path.length === 2 && path[0] === 'test')
    path.shift()

  if (api.root === 'test' && path.length === 1) {
    const [method] = path

    kind = method === 'test' || method === 'it' ? 'context' :
      method === 'suite' || method === 'describe' ? 'suite-context' :
        hooks.has(method) && !variant ? 'hook' : null
  } else if (api.root === 'context' && path.length === 1 && !variant)
    kind = path[0] === 'test' ? 'context' :
      hooks.has(path[0]) ? 'context' : null

  if (!kind)
    return null

  const method = path[0]
  const hook = hooks.has(method)
  const args = argumentsOf(call)
  const last = args.at(-1)
  const positional = hook ? args[0] : last
  const remaining = functions.has(last) ? args.slice(0, -1) : args
  const first = remaining[0]
  const options = hook ? args[1] : remaining.length > 1 ? remaining[1] :
    label(first) || functions.has(first) ? null : first
  const configured = hook ? null : property(options, 'fn')
  const callback = configured === null ? positional : configured

  return { kind, method, variant, options,
    callback: callbacks.has(callback) ? callback : null }
}

// The call that takes `fn` as an argument, or as its `fn` option.
const caller = fn => {
  const value = up(fn)
  const entry = fn.kind === 'JS_METHOD_OBJECT_MEMBER' ? fn :
    value.parent?.kind === 'JS_PROPERTY_OBJECT_MEMBER' ? value.parent : null
  const argument = up(entry ? entry.parent.parent : value)
  const call = argument?.parent?.kind === 'JS_CALL_ARGUMENT_LIST'
    ? argument.parent.parent?.parent : null

  return call?.kind === 'JS_CALL_EXPRESSION' ? call : null
}

const callbackKind = (model, fn) => {
  const call = caller(fn)

  if (!call)
    return null

  const entry = registration(model, call)

  if (!same(entry?.callback, fn))
    return null

  if (entry.kind !== 'hook')
    return entry.kind

  const parent = owner(call)

  return entry.method.endsWith('Each') ? 'context' :
    parent ? callbackKind(model, parent) : 'context'
}

export const enclosing = (model, node) => {
  const fn = owner(node)

  return fn ? callbackKind(model, fn) : null
}
