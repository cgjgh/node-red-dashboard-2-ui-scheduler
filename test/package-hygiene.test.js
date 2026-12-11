const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { describe, it } = require('node:test')

const rootDir = path.resolve(__dirname, '..')

describe('package and repository hygiene', () => {
    it('has valid package.json entry points and no addPackageInfo script', () => {
        const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'))

        assert.ok(pkg.exports && pkg.exports.require, 'exports.require should be defined')
        assert.equal(pkg.exports.import, undefined, 'exports.import should not reference a nonexistent ESM bundle')
        assert.ok(fs.existsSync(path.join(rootDir, pkg.exports.require)), 'exports.require target should exist')

        const nodeEntry = pkg['node-red'] && pkg['node-red'].nodes && pkg['node-red'].nodes['ui-scheduler']
        assert.ok(nodeEntry, 'node-red.nodes.ui-scheduler should be defined')
        assert.ok(fs.existsSync(path.join(rootDir, nodeEntry)), 'node-red entrypoint should exist')

        assert.equal(fs.existsSync(path.join(rootDir, 'scripts', 'addPackageInfo.js')), false)
    })

    it('stores all examples as valid JSON arrays with .json extension', () => {
        const examplesDir = path.join(rootDir, 'examples')
        const entries = fs.readdirSync(examplesDir)
        assert.ok(entries.length > 0, 'examples directory should not be empty')

        for (const file of entries) {
            assert.ok(file.endsWith('.json'), `example "${file}" should end with .json`)
            const parsed = JSON.parse(fs.readFileSync(path.join(examplesDir, file), 'utf8'))
            assert.ok(Array.isArray(parsed) && parsed.length > 0, `example "${file}" should be a non-empty JSON array`)
        }
    })

    it('keeps all UI locale files valid and aligned with en.json keys', () => {
        const localesDir = path.join(rootDir, 'ui', 'locales')
        const files = fs.readdirSync(localesDir).filter(f => f.endsWith('.json'))
        const baseKeys = Object.keys(JSON.parse(fs.readFileSync(path.join(localesDir, 'en.json'), 'utf8'))).sort()

        for (const file of files) {
            const keys = Object.keys(JSON.parse(fs.readFileSync(path.join(localesDir, file), 'utf8'))).sort()
            assert.deepEqual(keys, baseKeys, `ui/locales/${file} keys should match en.json`)
        }
    })
})
