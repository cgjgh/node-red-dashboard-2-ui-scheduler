const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { describe, it } = require('node:test')

const rootDir = path.resolve(__dirname, '..')

function flattenKeys (obj, prefix = '') {
    const keys = []
    for (const [key, value] of Object.entries(obj)) {
        const nextKey = prefix ? `${prefix}.${key}` : key
        if (value && typeof value === 'object' && !Array.isArray(value)) {
            keys.push(...flattenKeys(value, nextKey))
        } else {
            keys.push(nextKey)
        }
    }
    return keys
}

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

    it('keeps all node locale files valid and aligned with en-US keys', () => {
        const localesDir = path.join(rootDir, 'nodes', 'locales')
        const langs = fs.readdirSync(localesDir, { withFileTypes: true })
            .filter(entry => entry.isDirectory())
            .map(entry => entry.name)
        const baseJson = JSON.parse(fs.readFileSync(path.join(localesDir, 'en-US', 'ui-scheduler.json'), 'utf8'))
        const baseKeys = flattenKeys(baseJson).sort()

        for (const lang of langs) {
            const filePath = path.join(localesDir, lang, 'ui-scheduler.json')
            const langJson = JSON.parse(fs.readFileSync(filePath, 'utf8'))
            const keys = flattenKeys(langJson).sort()
            assert.deepEqual(keys, baseKeys, `nodes/locales/${lang}/ui-scheduler.json keys should match en-US`)
        }
    })

    it('keeps editor assets extracted and free of legacy cron-plus and CartoDB assets', () => {
        const editorFiles = ['editor.css', 'editor-helpers.js', 'map-picker.js']
        for (const file of editorFiles) {
            const assetPath = path.join(rootDir, 'resources', 'editor', file)
            assert.ok(fs.existsSync(assetPath), `resources/editor/${file} should exist`)
            assert.ok(fs.readFileSync(assetPath, 'utf8').trim().length > 0, `resources/editor/${file} should not be empty`)
        }

        const legacyFiles = ['cron-builder.js', 'combobox.js']
        for (const legacyFile of legacyFiles) {
            assert.equal(
                fs.existsSync(path.join(rootDir, 'resources', 'editor', legacyFile)),
                false,
                `legacy resources/editor/${legacyFile} should be removed`
            )
            assert.equal(
                fs.readFileSync(path.join(rootDir, 'nodes', 'ui-scheduler.html'), 'utf8').includes(legacyFile),
                false,
                `editor HTML should not reference legacy ${legacyFile}`
            )
        }

        const html = fs.readFileSync(path.join(rootDir, 'nodes', 'ui-scheduler.html'), 'utf8')
        assert.equal(html.includes('RED._cron_plus_debug'), false, 'editor should not include legacy RED._cron_plus_debug')
        assert.equal(html.includes('cartocdn.com'), false, 'editor should not reference legacy cartocdn.com CDN')
        assert.equal(html.includes('cartodb.createLayer'), false, 'editor should not call legacy cartodb.createLayer')
        assert.ok(html.includes('ffElementSizer'), 'editor should prefer $.fn.ffElementSizer')
        assert.equal(
            html.includes("$('#node-input-size').elementSizer("),
            false,
            'editor should not unconditionally call deprecated $.fn.elementSizer'
        )

        for (const file of editorFiles) {
            assert.ok(
                html.includes(`resources/@cgjgh/node-red-dashboard-2-ui-scheduler/editor/${file}`),
                `editor HTML should reference extracted asset ${file}`
            )
        }
    })

    it('configures Release Please and the unified release workflow', () => {
        const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'))
        const configPath = path.join(rootDir, 'release-please-config.json')
        const manifestPath = path.join(rootDir, '.release-please-manifest.json')
        const releaseWorkflowPath = path.join(rootDir, '.github', 'workflows', 'release.yml')
        const legacyPublishPath = path.join(rootDir, '.github', 'workflows', 'npm-publish.yml')

        assert.ok(fs.existsSync(configPath), 'release-please-config.json should exist')
        const config = JSON.parse(fs.readFileSync(configPath, 'utf8'))
        assert.ok(config.packages && config.packages['.'], 'release-please-config.json should configure root package "."')
        assert.equal(config.packages['.']['release-type'], 'node')

        assert.ok(fs.existsSync(manifestPath), '.release-please-manifest.json should exist')
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
        assert.equal(manifest['.'], pkg.version)

        assert.ok(fs.existsSync(releaseWorkflowPath), '.github/workflows/release.yml should exist')
        assert.equal(fs.existsSync(legacyPublishPath), false, 'legacy npm-publish.yml should be removed')
    })
})
