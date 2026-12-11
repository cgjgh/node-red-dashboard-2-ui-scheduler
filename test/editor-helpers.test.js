const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { describe, it } = require('node:test')
const vm = require('node:vm')

const helpers = require('../resources/editor/editor-helpers.js')

describe('resources/editor/editor-helpers', () => {
    it('generates lowercase hex IDs of requested length', () => {
        const id16 = helpers.generateUniqueId()
        const id8 = helpers.generateUniqueId(8)
        assert.match(id16, /^[0-9a-f]{16}$/)
        assert.match(id8, /^[0-9a-f]{8}$/)
    })

    it('normalizes output modes and calculates topic output indices and pin counts', () => {
        assert.equal(helpers.normalizeOutputMode('output1'), 'output1')
        assert.equal(helpers.normalizeOutputMode('output2'), 'output2')
        assert.equal(helpers.normalizeOutputMode('fanOut'), 'fanOut')
        assert.equal(helpers.normalizeOutputMode('invalid'), 'fanOut')
        assert.equal(helpers.normalizeOutputMode(undefined), 'fanOut')

        assert.equal(helpers.computeTopicOutputIndex('output1', 0), 1)
        assert.equal(helpers.computeTopicOutputIndex('output1', 3), 1)
        assert.equal(helpers.computeTopicOutputIndex('output2', 0), 2)
        assert.equal(helpers.computeTopicOutputIndex('output2', 3), 2)
        assert.equal(helpers.computeTopicOutputIndex('fanOut', 0), 2)
        assert.equal(helpers.computeTopicOutputIndex('fanOut', 2), 4)

        assert.equal(helpers.computeOutputCount('output1', ['A', 'B']), 1)
        assert.equal(helpers.computeOutputCount('output2', ['A', 'B']), 2)
        assert.equal(helpers.computeOutputCount('fanOut', ['A', 'B']), 3)
        assert.equal(helpers.computeOutputCount('fanOut', []), 2)
    })

    it('deduplicates and validates topics cleanly', () => {
        assert.deepEqual(
            helpers.deduplicateTopics(['Kitchen', '  ', 'Kitchen', 'Kitchen_copy'], 'Topic', 'copy'),
            ['Kitchen', 'Topic 2', 'Kitchen_copy', 'Kitchen_copy_copy']
        )
        assert.deepEqual(
            helpers.deduplicateTopics([], 'Topic', 'copy'),
            ['Topic 1']
        )

        assert.equal(helpers.validateTopics(['Topic 1']), true)
        assert.equal(helpers.validateTopics([]), false)
        assert.equal(helpers.validateTopics(['']), false)
        assert.equal(helpers.validateTopics(['Topic 1', '   ']), false)
    })

    it('serializes and parses custom payload rows accurately across types', () => {
        assert.equal(helpers.serializeCustomPayloadInput({ type: 'json', value: { a: 1 } }), '{"a":1}')
        assert.equal(helpers.serializeCustomPayloadInput({ type: 'json', value: '{"a":1}' }), '{"a":1}')
        assert.equal(helpers.serializeCustomPayloadInput({ type: 'bool', value: true }), 'true')
        assert.equal(helpers.serializeCustomPayloadInput({ type: 'bool', value: 'false' }), 'false')
        assert.equal(helpers.serializeCustomPayloadInput({ type: 'num', value: 0 }), '0')
        assert.equal(helpers.serializeCustomPayloadInput({ type: 'str', value: null }), '')

        const strRow = helpers.parseCustomPayloadRow({ id: 'p1', label: 'Heat', rawValue: 'on', type: 'str' })
        assert.deepEqual(strRow, { id: 'p1', label: 'Heat', value: 'on', type: 'str' })

        const numRow = helpers.parseCustomPayloadRow({ id: 'p2', label: 'Level', rawValue: '42.5', type: 'num' })
        assert.deepEqual(numRow, { id: 'p2', label: 'Level', value: 42.5, type: 'num' })

        const emptyNumRow = helpers.parseCustomPayloadRow({ id: 'p3', label: 'EmptyNum', rawValue: '', type: 'num' })
        assert.equal(emptyNumRow.value, '')

        const boolRow = helpers.parseCustomPayloadRow({ id: 'p4', label: 'Active', rawValue: 'true', type: 'bool' })
        assert.strictEqual(boolRow.value, true)

        const boolFalseRow = helpers.parseCustomPayloadRow({ id: 'p5', label: 'Inactive', rawValue: 'false', type: 'bool' })
        assert.strictEqual(boolFalseRow.value, false)

        const validJsonRow = helpers.parseCustomPayloadRow({ id: 'p6', label: 'Obj', rawValue: '{"mode":"eco"}', type: 'json' })
        assert.deepEqual(validJsonRow.value, { mode: 'eco' })

        const invalidJsonRow = helpers.parseCustomPayloadRow({ id: 'p7', label: 'Bad', rawValue: '{bad', type: 'json' })
        assert.equal(invalidJsonRow.value, '{bad')
    })

    it('validates custom payloads for emptiness, invalid numbers/JSON, and duplicates', () => {
        assert.equal(helpers.validateCustomPayloads([
            { id: '1', label: 'One', value: 1, type: 'num' },
            { id: '2', label: 'OneStr', value: '1', type: 'str' },
            { id: '3', label: 'On', value: true, type: 'bool' },
            { id: '4', label: 'LegacyBool', value: 'false', type: 'bool' },
            { id: '5', label: 'Obj', value: { a: 1 }, type: 'json' }
        ]), true)

        const dupJson = helpers.checkCustomPayloads([
            { id: '1', value: { a: 1, b: 2 }, type: 'json' },
            { id: '2', value: { b: 2, a: 1 }, type: 'json' }
        ])
        assert.equal(dupJson.valid, false)
        assert.equal(dupJson.reason, 'duplicate')
        assert.deepEqual(dupJson.invalidIndexes, [0, 1])

        const invalidJson = helpers.checkCustomPayloads([
            { id: '1', value: '{bad', type: 'json' }
        ])
        assert.equal(invalidJson.valid, false)
        assert.equal(invalidJson.reason, 'invalid')

        const invalidRawJson = helpers.checkCustomPayloads([
            { id: '1', rawValue: '{bad', type: 'json' }
        ], { rawMode: true })
        assert.equal(invalidRawJson.valid, false)
        assert.equal(invalidRawJson.reason, 'invalid')

        const dupRawNum = helpers.checkCustomPayloads([
            { id: '1', rawValue: '10', type: 'num' },
            { id: '2', rawValue: '10.0', type: 'num' }
        ], { rawMode: true })
        assert.equal(dupRawNum.valid, false)
        assert.equal(dupRawNum.reason, 'duplicate')

        const emptyStr = helpers.checkCustomPayloads([
            { id: '1', value: '   ', type: 'str' }
        ])
        assert.equal(emptyStr.valid, false)
        assert.equal(emptyStr.reason, 'empty')

        const invalidNum = helpers.checkCustomPayloads([
            { id: '1', value: '', type: 'num' }
        ])
        assert.equal(invalidNum.valid, false)
    })

    it('validates UI schedule types, periods, and sendStateInterval', () => {
        assert.equal(helpers.validateScheduleTypeOptions({ time: false, solar: false, cron: false }), false)
        assert.equal(helpers.validateScheduleTypeOptions({ time: false, solar: true, cron: false }), true)

        assert.equal(helpers.validatePeriodOptions({ time: false, minute: false, hour: false, day: false, week: false, month: false, year: false }), true)
        assert.equal(helpers.validatePeriodOptions({ time: true, minute: false, hour: false, day: false, week: false, month: false, year: false }), false)
        assert.equal(helpers.validatePeriodOptions({ time: true, minute: false, hour: false, day: true, week: false, month: false, year: false }), true)

        assert.equal(helpers.validateSendStateInterval(60, true, false), true)
        assert.equal(helpers.validateSendStateInterval('1', false, true), true)
        assert.equal(helpers.validateSendStateInterval(0, true, false), false)
        assert.equal(helpers.validateSendStateInterval(61, true, false), false)
        assert.equal(helpers.validateSendStateInterval(1.5, true, false), false)
        assert.equal(helpers.validateSendStateInterval('', true, false), false)
        assert.equal(helpers.validateSendStateInterval(0, false, false), true)
    })

    it('validates IANA timezones and rejects autocomplete display labels', () => {
        assert.equal(helpers.validateTimeZone(''), true)
        assert.equal(helpers.validateTimeZone(null), true)
        assert.equal(helpers.validateTimeZone('UTC'), true)
        assert.equal(helpers.validateTimeZone('Europe/London'), true)
        assert.equal(helpers.validateTimeZone('America/New_York'), true)
        assert.equal(helpers.validateTimeZone('Mars/Olympus'), false)
        assert.equal(helpers.validateTimeZone('GB, Europe/London (UTC: +00:00, DST: +01:00)'), false)
        assert.equal(helpers.validateTimeZone('Custom/Zone', [{ tz: 'Custom/Zone' }]), true)
    })

    it('normalizes legacy uiOptionTimespan and uiOptionNewTimePicker properties', () => {
        assert.equal(helpers.normalizeTimespanOption(undefined), 'optional')
        assert.equal(helpers.normalizeTimespanOption(true), 'optional')
        assert.equal(helpers.normalizeTimespanOption('optional'), 'optional')
        assert.equal(helpers.normalizeTimespanOption(false), 'disabled')
        assert.equal(helpers.normalizeTimespanOption('disabled'), 'disabled')
        assert.equal(helpers.normalizeTimespanOption('required'), 'required')

        assert.equal(helpers.normalizeNewTimePickerOption(true, false), true)
        assert.equal(helpers.normalizeNewTimePickerOption(false, true), false)
        assert.equal(helpers.normalizeNewTimePickerOption(undefined, true), true)
        assert.equal(helpers.normalizeNewTimePickerOption(undefined, undefined), false)
    })

    it('normalizes, formats, and parses decimal, DMS, and hemisphere map coordinates', () => {
        assert.equal(helpers.normalizeLatitude(95), -85)
        assert.equal(helpers.normalizeLatitude(-95), 85)
        assert.equal(helpers.normalizeLongitude(190), -170)
        assert.equal(helpers.normalizeLongitude(-190), 170)

        assert.equal(helpers.formatLatLon(51.507350912, -0.127758291, 5), '51.50735 -0.12776')
        assert.equal(helpers.formatLatLon(-0.000001, 190, 5), '0 -170')

        assert.deepEqual(helpers.parseLatLon('51.5074 -0.1278'), { lat: 51.5074, lon: -0.1278 })
        assert.deepEqual(helpers.parseLatLon('51.5074, -0.1278'), { lat: 51.5074, lon: -0.1278 })
        assert.deepEqual(helpers.parseLatLon('54.9992500° N 1.4170300° W'), { lat: 54.99925, lon: -1.41703 })

        const dms1 = helpers.parseLatLon("54° 59' 57.3'' N 1° 25' 1.308'' W")
        assert.ok(dms1 && Math.abs(dms1.lat - 54.99925) < 1e-6 && Math.abs(dms1.lon + 1.41703) < 1e-6)

        const dm = helpers.parseLatLon("54° 59.955' , -1° 25.0218'")
        assert.ok(dm && Math.abs(dm.lat - 54.99925) < 1e-6 && Math.abs(dm.lon + 1.41703) < 1e-6)

        const gps1 = helpers.parseLatLon('N54°59\'57.3", W1°25\'1.308"')
        assert.ok(gps1 && Math.abs(gps1.lat - 54.99925) < 1e-6 && Math.abs(gps1.lon + 1.41703) < 1e-6)

        const gps2 = helpers.parseLatLon('54d 59\' 57" N 1d 25\' 1" W')
        assert.ok(gps2 && Math.abs(gps2.lat - (54 + 59 / 60 + 57 / 3600)) < 1e-6)

        const gps3 = helpers.parseLatLon('54:59:57.3N 1:25:1.308W')
        assert.ok(gps3 && Math.abs(gps3.lat - 54.99925) < 1e-6 && Math.abs(gps3.lon + 1.41703) < 1e-6)

        const swapped = helpers.parseLatLon('1.41703W, 54.99925N')
        assert.deepEqual(swapped, { lat: 54.99925, lon: -1.41703 })

        assert.equal(helpers.parseLatLon('95 0'), null)
        assert.equal(helpers.parseLatLon('0 200'), null)
        assert.equal(helpers.parseLatLon('54N 1S'), null)
        assert.equal(helpers.parseLatLon('invalid'), null)
        assert.equal(helpers.parseLatLon(''), null)
    })

    it('extracts and formats sunrise and sunset preview times', () => {
        const extracted = helpers.extractSolarPreviewTimes({
            nextEventDesc: 'sunset',
            next: '2026-06-21T20:21:00.000Z',
            nextDates: [
                { event: 'sunrise', timeOffset: '2026-06-22T03:43:00.000Z' }
            ]
        })
        assert.deepEqual(extracted, {
            sunrise: '2026-06-22T03:43:00.000Z',
            sunset: '2026-06-21T20:21:00.000Z'
        })

        assert.deepEqual(helpers.extractSolarPreviewTimes(null), { sunrise: null, sunset: null })
        assert.equal(helpers.formatSolarPreviewTime('2026-06-21T20:21:00.000Z', 'UTC', true), '20:21')
        assert.match(helpers.formatSolarPreviewTime('2026-06-21T20:21:00.000Z', 'UTC', false), /0?8:21/)
        assert.equal(helpers.formatSolarPreviewTime('not-a-date', 'UTC', true), '')
    })
})

function createEditorSandbox () {
    class MockEl {
        constructor (tag = 'div', attrs = {}) {
            this.tag = tag.toLowerCase()
            this.attrs = { ...attrs }
            this.classes = new Set((attrs.class || '').split(/\s+/).filter(Boolean))
            this.children = []
            this.parent = null
            this.value = ''
            this.textContent = attrs.text || ''
            this.htmlContent = ''
            this.props = {}
            this.dataStore = {}
            this.handlers = {}
            this.typedInputState = null
            this.editableListState = null
        }

        addChild (child) {
            child.parent = this
            this.children.push(child)
            return child
        }

        matches (selector) {
            if (selector.startsWith('#')) {
                return this.attrs.id === selector.slice(1)
            }
            if (selector.startsWith('.')) {
                return this.classes.has(selector.slice(1))
            }
            const attrMatch = selector.match(/^([a-z0-9_-]*)\[([a-z0-9_-]+)="([^"]*)"\]$/i)
            if (attrMatch) {
                const [, tag, attrName, attrVal] = attrMatch
                if (tag && this.tag !== tag.toLowerCase()) return false
                return this.attrs[attrName] === attrVal
            }
            return this.tag === selector.toLowerCase()
        }
    }

    const roots = []

    function getOrCreateById (id) {
        for (const root of roots) {
            if (root.matches(`#${id}`)) return root
            const found = findDescendants(root, `#${id}`)
            if (found.length) return found[0]
        }
        const el = new MockEl('div', { id })
        roots.push(el)
        return el
    }

    function findDescendants (el, selector) {
        const out = []
        for (const child of el.children) {
            if (child.matches(selector)) out.push(child)
            out.push(...findDescendants(child, selector))
        }
        return out
    }

    function wrap (elements) {
        const list = Array.isArray(elements) ? elements : (elements ? [elements] : [])
        const jq = Object.assign(list, {
            jquery: '3.6.0',
            find (selector) {
                const found = []
                for (const el of this) {
                    found.push(...findDescendants(el, selector))
                }
                return wrap(found)
            },
            closest (selector) {
                const found = []
                for (const el of this) {
                    let cur = el
                    while (cur) {
                        if (cur.matches(selector)) {
                            found.push(cur)
                            break
                        }
                        cur = cur.parent
                    }
                }
                return wrap(found)
            },
            append (child) {
                const items = child instanceof MockEl ? [child] : Array.from(child)
                if (this[0]) {
                    items.forEach(c => this[0].addChild(c))
                }
                return this
            },
            appendTo (target) {
                const dest = target instanceof MockEl ? target : target[0]
                if (dest) {
                    for (const el of this) dest.addChild(el)
                }
                return this
            },
            empty () {
                for (const el of this) el.children = []
                return this
            },
            addClass (cls) {
                for (const el of this) {
                    cls.split(/\s+/).filter(Boolean).forEach(c => el.classes.add(c))
                }
                return this
            },
            removeClass (cls) {
                for (const el of this) {
                    cls.split(/\s+/).filter(Boolean).forEach(c => el.classes.delete(c))
                }
                return this
            },
            toggleClass (cls, force) {
                for (const el of this) {
                    const add = force === undefined ? !el.classes.has(cls) : Boolean(force)
                    if (add) el.classes.add(cls)
                    else el.classes.delete(cls)
                }
                return this
            },
            hasClass (cls) {
                return Boolean(this[0] && this[0].classes.has(cls))
            },
            val (v) {
                if (v === undefined) return this[0] ? this[0].value : undefined
                for (const el of this) el.value = v
                return this
            },
            text (t) {
                if (t === undefined) return this[0] ? this[0].textContent : ''
                for (const el of this) el.textContent = String(t)
                return this
            },
            html (h) {
                if (h === undefined) return this[0] ? this[0].htmlContent : ''
                for (const el of this) el.htmlContent = String(h)
                return this
            },
            prop (name, val) {
                if (val === undefined) return this[0] ? Boolean(this[0].props[name]) : false
                for (const el of this) el.props[name] = Boolean(val)
                return this
            },
            attr (name, val) {
                if (val === undefined) return this[0] ? this[0].attrs[name] : undefined
                for (const el of this) el.attrs[name] = val
                return this
            },
            data (key, val) {
                if (val === undefined) return this[0] ? this[0].dataStore[key] : undefined
                for (const el of this) el.dataStore[key] = val
                return this
            },
            css () {
                return this
            },
            show () {
                return this
            },
            hide () {
                return this
            },
            each (fn) {
                for (let i = 0; i < this.length; i++) {
                    fn.call(this[i], i, this[i])
                }
                return this
            },
            on (events, fn) {
                const eventNames = events.split(/\s+/).filter(Boolean)
                for (const el of this) {
                    for (const ev of eventNames) {
                        el.handlers[ev] = el.handlers[ev] || []
                        el.handlers[ev].push(fn)
                    }
                }
                return this
            },
            off (events) {
                for (const el of this) {
                    if (!events) el.handlers = {}
                    else events.split(/\s+/).forEach(ev => { delete el.handlers[ev] })
                }
                return this
            },
            trigger (event) {
                for (const el of this) {
                    const list = el.handlers[event] || []
                    for (const fn of list) fn.call(el, { type: event })
                }
                return this
            },
            ffElementSizer () {
                return this
            },
            typedInput (methodOrOpts, arg) {
                const el = this[0]
                if (!el) return this
                if (typeof methodOrOpts === 'object') {
                    el.typedInputState = {
                        type: methodOrOpts.default || 'str',
                        value: el.value || ''
                    }
                    if (el.parent) {
                        const container = new MockEl('div', { class: 'red-ui-typedInput-container' })
                        const innerInput = new MockEl('input', { class: 'red-ui-typedInput-input' })
                        container.addChild(innerInput)
                        el.parent.addChild(container)
                    }
                    return this
                }
                if (methodOrOpts === 'value') {
                    if (arg === undefined) return el.typedInputState ? el.typedInputState.value : el.value
                    if (el.typedInputState) el.typedInputState.value = arg
                    el.value = arg
                    wrap(el).trigger('change')
                    return this
                }
                if (methodOrOpts === 'type') {
                    if (arg === undefined) return el.typedInputState ? el.typedInputState.type : 'str'
                    if (el.typedInputState) el.typedInputState.type = arg
                    return this
                }
                return this
            },
            editableList (methodOrOpts, arg) {
                const el = this[0]
                if (typeof methodOrOpts === 'object') {
                    if (el) {
                        el.editableListState = { options: methodOrOpts, items: [] }
                    }
                    return this
                }
                if (methodOrOpts === 'instance') {
                    return el && el.editableListState ? el.editableListState : undefined
                }
                if (!el || !el.editableListState) {
                    throw new Error(`cannot call methods on editableList prior to initialization; attempted to call method '${methodOrOpts}'`)
                }
                const state = el.editableListState
                if (methodOrOpts === 'items') {
                    return wrap(state.items.slice())
                }
                if (methodOrOpts === 'addItem') {
                    const row = new MockEl('div', { class: 'red-ui-editableList-item-content' })
                    el.addChild(row)
                    state.items.push(row)
                    if (typeof state.options.addItem === 'function') {
                        state.options.addItem(wrap(row), state.items.length - 1, arg)
                    }
                    return this
                }
                return this
            }
        })
        return jq
    }

    function $ (selectorOrHtml, attrs) {
        if (!selectorOrHtml) return wrap([])
        if (selectorOrHtml instanceof MockEl) return wrap(selectorOrHtml)
        if (typeof selectorOrHtml === 'string') {
            const tagMatch = selectorOrHtml.match(/^<([a-z0-9-]+)\/?>$/i)
            if (tagMatch) {
                return wrap(new MockEl(tagMatch[1], attrs || {}))
            }
            if (selectorOrHtml.startsWith('#')) {
                return wrap(getOrCreateById(selectorOrHtml.slice(1)))
            }
            if (selectorOrHtml.startsWith('.')) {
                const found = []
                for (const root of roots) {
                    if (root.matches(selectorOrHtml)) found.push(root)
                    found.push(...findDescendants(root, selectorOrHtml))
                }
                return wrap(found)
            }
            return wrap([])
        }
        return wrap([])
    }

    $.Deferred = function () {
        return {
            resolve () { return this },
            promise () { return this }
        }
    }
    $.ajax = function () {
        return {
            done () { return this },
            fail () { return this },
            always () { return this }
        }
    }
    $.fn = {}

    let registeredDef = null
    const RED = {
        _: (key) => {
            if (key === 'ui-scheduler.label.topic') return 'Topic'
            if (key === 'ui-scheduler.label.copy') return 'copy'
            return key
        },
        settings: {
            context: {
                stores: ['local_file_system'],
                default: 'local_file_system'
            }
        },
        nodes: {
            registerType (type, def) {
                registeredDef = def
            },
            subflow () {
                return false
            }
        },
        tabs: {
            create ({ id }) {
                const $ul = $(`#${id}`)
                return {
                    addTab (tab) {
                        const li = new MockEl('li')
                        const a = new MockEl('a', { href: `#${tab.id}`, text: tab.label })
                        li.addChild(a)
                        $ul.append(li)
                    }
                }
            }
        }
    }

    const htmlPath = path.resolve(__dirname, '..', 'nodes', 'ui-scheduler.html')
    const html = fs.readFileSync(htmlPath, 'utf8')
    const scriptMatch = html.match(/<script type="text\/javascript">\s*([\s\S]*?)<\/script>/)
    assert.ok(scriptMatch, 'nodes/ui-scheduler.html should contain inline editor script')

    const windowObj = {
        UISchedulerEditorHelpers: helpers,
        UISchedulerMapPicker: {
            initDialog () {},
            open () {},
            destroy () {}
        }
    }
    const context = vm.createContext({
        window: windowObj,
        RED,
        jQuery: $,
        $,
        RegExp,
        Array,
        Boolean,
        Number,
        String,
        Set,
        Map,
        Intl,
        console
    })
    vm.runInContext(scriptMatch[1], context)

    return { $, registeredDef }
}

describe('nodes/ui-scheduler.html editor lifecycle', () => {
    it('initializes both editableLists before populating topics and customPayloads in oneditprepare', () => {
        const { $, registeredDef } = createEditorSandbox()
        const node = {
            id: 'node-1',
            z: 'flow-1',
            topics: ['Topic 1'],
            customPayloads: [{ id: 'cp1', label: 'On', value: '1', type: 'str' }],
            commandResponseMsgOutput: 'fanOut',
            _: (key) => (key === 'ui-scheduler.label.topic' ? 'Topic' : key)
        }

        registeredDef.oneditprepare.call(node)

        assert.ok($('#node-input-topic-container').editableList('instance'))
        assert.ok($('#node-input-customPayload-container').editableList('instance'))
        assert.equal($('#node-input-topic-container').editableList('items').length, 1)
        assert.equal($('#node-input-customPayload-container').editableList('items').length, 1)
        assert.equal($('#node-input-topic-container').editableList('items').find('.ui-scheduler-topic-pin').html(), '&#8594; 2')
        assert.equal($('#ui-scheduler-tabs').find('a[href="#ui-scheduler-tab-data"]').closest('li').hasClass('ui-scheduler-tab-error'), false)
    })

    it('normalizes out-of-order auto-topic labels during oneditprepare without triggering uninitialized editableList errors', () => {
        const { $, registeredDef } = createEditorSandbox()
        const node = {
            id: 'node-2',
            z: 'flow-1',
            topics: ['Topic 2', 'Topic 1'],
            customPayloads: [{ id: 'cp1', label: 'Active', value: true, type: 'bool' }],
            commandResponseMsgOutput: 'fanOut',
            _: (key) => {
                if (key === 'ui-scheduler.label.topic') return 'Topic'
                if (key === 'ui-scheduler.label.copy') return 'copy'
                return key
            }
        }

        registeredDef.oneditprepare.call(node)

        const topicValues = []
        $('#node-input-topic-container').editableList('items').each(function () {
            topicValues.push($(this).find('.node-input-topic-name').typedInput('value'))
        })
        assert.deepEqual(topicValues, ['Topic 1', 'Topic 2'])
        assert.equal($('#ui-scheduler-tabs').find('a[href="#ui-scheduler-tab-data"]').closest('li').hasClass('ui-scheduler-tab-error'), false)

        const firstTopicInput = $('#node-input-topic-container').editableList('items').find('.node-input-topic-name')
        firstTopicInput.typedInput('value', '   ')
        assert.equal($('#ui-scheduler-tabs').find('a[href="#ui-scheduler-tab-data"]').closest('li').hasClass('ui-scheduler-tab-error'), true)

        firstTopicInput.typedInput('value', 'Kitchen')
        assert.equal($('#ui-scheduler-tabs').find('a[href="#ui-scheduler-tab-data"]').closest('li').hasClass('ui-scheduler-tab-error'), false)

        $('#node-input-commandResponseMsgOutput').val('fanOut')
        $('#node-input-locale').val('en')
        $('#node-input-defaultLocation').typedInput('type', 'fixed')
        $('#node-input-defaultLocation').typedInput('value', '51.5, -0.1')

        registeredDef.oneditsave.call(node)

        assert.deepEqual(node.topics, ['Kitchen', 'Topic 2'])
        assert.deepEqual(Array.from(node.customPayloads, item => ({ ...item })), [{ id: 'cp1', label: 'Active', value: true, type: 'bool' }])
        assert.equal(node.outputs, 3)
    })
})
