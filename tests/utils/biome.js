// ESLint's Linter and RuleTester, over the Biome CLI
import { describe, it } from 'node:test'
import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile }
  from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import pkg from '../../package.json' with { type: 'json' }

const exec = promisify(execFile)
const biome = fileURLToPath(import.meta.resolve('@biomejs/biome/bin/biome'))
const root = fileURLToPath(new URL('../../', import.meta.url))

const order = (a, b) => a.line - b.line || a.column - b.column

// Lints `code` as `filename`, with `config` as its `biome.json`, and
// returns its plugin and parse diagnostics. The package is installed,
// so a configuration can name it.
export class Linter {
  async verify(code, config, filename = 'file.js') {
    const dir = await mkdtemp(join(tmpdir(), 'biome-'))
    const report = join(dir, 'report.json')

    try {
      await mkdir(join(dir, 'node_modules'))
      await symlink(root, join(dir, 'node_modules', pkg.name), 'dir')
      await writeFile(join(dir, 'biome.json'), JSON.stringify(config))
      await mkdir(dirname(join(dir, filename)), { recursive: true })
      await writeFile(join(dir, filename), code)
      await exec(biome, ['lint', '--only=plugin', '--reporter=json',
        `--reporter-file=${report}`, filename], { cwd: dir })
        .catch(error => error)

      const { diagnostics } = JSON.parse(await readFile(report, 'utf8'))

      return diagnostics.map(({ category, severity, message, location }) =>
        ({ category, severity, message, line: location.start.line,
          column: location.start.column, endLine: location.end.line,
          endColumn: location.end.column })).sort(order)
    } finally {
      await rm(dir, { recursive: true })
    }
  }
}

// Lints each case with only `rule`, the URL of a rule file
export class RuleTester {
  run(name, rule, { valid, invalid }) {
    const linter = new Linter()
    const config = { plugins: [fileURLToPath(rule)] }

    describe(name, () => {
      describe('valid', () => {
        for (const code of valid)
          it(code, async t => {
            t.assert.deepStrictEqual(await linter.verify(code, config), [])
          })
      })

      describe('invalid', () => {
        for (const { code, errors } of invalid)
          it(code, async t => {
            const messages = await linter.verify(code, config)

            t.assert.deepStrictEqual(messages.map(
              ({ message, line, column, endLine, endColumn }) =>
                ({ message, line, column, endLine, endColumn })), errors)
          })
      })
    })
  }
}
