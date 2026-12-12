/* global module */
(function (root) {
    'use strict'

    const VALID_OUTPUT_MODES = ['output1', 'output2', 'fanOut']
    const VALID_CUSTOM_PAYLOAD_TYPES = ['str', 'num', 'bool', 'json']

    function generateUniqueId (length = 16) {
        const characters = 'abcdef0123456789'
        let result = ''
        for (let i = 0; i < length; i++) {
            const randomIndex = Math.floor(Math.random() * characters.length)
            result += characters.charAt(randomIndex)
        }
        return result
    }

    function normalizeOutputMode (mode) {
        return VALID_OUTPUT_MODES.includes(mode) ? mode : 'fanOut'
    }

    function computeTopicOutputIndex (outputMode, topicIndex) {
        const mode = normalizeOutputMode(outputMode)
        if (mode === 'output1') return 1
        if (mode === 'output2') return 2
        return Number(topicIndex) + 2
    }

    function computeOutputCount (outputMode, topics) {
        const mode = normalizeOutputMode(outputMode)
        if (mode === 'output1') return 1
        if (mode === 'output2') return 2
        const topicCount = Array.isArray(topics) && topics.length > 0 ? topics.length : 1
        return 1 + topicCount
    }

    function deduplicateTopics (rawTopics, defaultTopicLabel = 'Topic', copySuffix = 'copy') {
        const list = Array.isArray(rawTopics) ? rawTopics : []
        const seen = new Set()
        const result = []

        list.forEach((raw, index) => {
            const trimmed = typeof raw === 'string' ? raw.trim() : ''
            let name = trimmed || `${defaultTopicLabel} ${index + 1}`
            while (seen.has(name)) {
                name = `${name}_${copySuffix}`
            }
            seen.add(name)
            result.push(name)
        })

        if (result.length === 0) {
            result.push(`${defaultTopicLabel} 1`)
        }

        return result
    }

    function validateTopics (topics) {
        return Array.isArray(topics) &&
            topics.length > 0 &&
            topics.every(t => typeof t === 'string' && t.trim().length > 0)
    }

    function serializeCustomPayloadInput (item) {
        if (!item || typeof item !== 'object') return ''
        const { value, type } = item
        if (type === 'json') {
            if (typeof value === 'string') return value
            if (value === undefined || value === null) return ''
            try {
                return JSON.stringify(value)
            } catch (err) {
                return ''
            }
        }
        if (type === 'bool') {
            return (value === true || value === 'true') ? 'true' : 'false'
        }
        if (value === undefined || value === null) return ''
        return String(value)
    }

    function isValidJsonString (str) {
        if (typeof str !== 'string' || str.trim() === '') return false
        try {
            const parsed = JSON.parse(str)
            return parsed !== null && parsed !== undefined
        } catch (err) {
            return false
        }
    }

    function parseCustomPayloadRow (row) {
        const input = row && typeof row === 'object' ? row : {}
        const type = VALID_CUSTOM_PAYLOAD_TYPES.includes(input.type) ? input.type : 'str'
        const id = input.id || generateUniqueId()
        const label = typeof input.label === 'string' ? input.label : ''
        const rawValue = input.rawValue !== undefined ? input.rawValue : input.value

        let value
        if (type === 'str') {
            value = rawValue == null ? '' : String(rawValue)
        } else if (type === 'num') {
            if (rawValue === '' || rawValue === null || rawValue === undefined ||
                (typeof rawValue === 'string' && rawValue.trim() === '')) {
                value = ''
            } else {
                const n = Number(rawValue)
                value = Number.isFinite(n) ? n : rawValue
            }
        } else if (type === 'bool') {
            value = (rawValue === true || rawValue === 'true')
        } else if (type === 'json') {
            if (typeof rawValue === 'string') {
                if (rawValue.trim() === '') {
                    value = ''
                } else {
                    try {
                        value = JSON.parse(rawValue)
                    } catch (err) {
                        value = rawValue
                    }
                }
            } else {
                value = rawValue
            }
        }

        return { id, label, value, type }
    }

    function stableStringify (val) {
        if (val === null || typeof val !== 'object') {
            return JSON.stringify(val)
        }
        if (Array.isArray(val)) {
            return '[' + val.map(stableStringify).join(',') + ']'
        }
        const keys = Object.keys(val).sort()
        return '{' + keys.map(k => JSON.stringify(k) + ':' + stableStringify(val[k])).join(',') + '}'
    }

    function evaluateCustomPayloadItem (item, rawMode) {
        if (!item || typeof item !== 'object') {
            return { valid: false, reason: 'invalid', key: null }
        }
        const type = item.type
        if (!VALID_CUSTOM_PAYLOAD_TYPES.includes(type)) {
            return { valid: false, reason: 'invalid', key: null }
        }
        const raw = rawMode && item.rawValue !== undefined ? item.rawValue : item.value

        if (type === 'str') {
            if (typeof raw !== 'string' || raw.trim() === '') {
                return { valid: false, reason: 'empty', key: null }
            }
            return { valid: true, reason: null, key: `string:${raw}` }
        }

        if (type === 'num') {
            if (raw === '' || raw === null || raw === undefined ||
                (typeof raw === 'string' && raw.trim() === '')) {
                return { valid: false, reason: 'empty', key: null }
            }
            if (!rawMode && typeof raw !== 'number') {
                return { valid: false, reason: 'invalid', key: null }
            }
            const num = Number(raw)
            if (!Number.isFinite(num)) {
                return { valid: false, reason: 'invalid', key: null }
            }
            return { valid: true, reason: null, key: `number:${num}` }
        }

        if (type === 'bool') {
            if (raw !== true && raw !== false && raw !== 'true' && raw !== 'false') {
                return { valid: false, reason: 'invalid', key: null }
            }
            const boolVal = (raw === true || raw === 'true')
            return { valid: true, reason: null, key: `boolean:${boolVal}` }
        }

        // json
        if (rawMode) {
            if (typeof raw === 'string') {
                if (raw.trim() === '') {
                    return { valid: false, reason: 'empty', key: null }
                }
                if (!isValidJsonString(raw)) {
                    return { valid: false, reason: 'invalid', key: null }
                }
                const parsed = JSON.parse(raw)
                return { valid: true, reason: null, key: `${typeof parsed}:${stableStringify(parsed)}` }
            }
            if (raw === null || raw === undefined) {
                return { valid: false, reason: 'empty', key: null }
            }
            return { valid: true, reason: null, key: `${typeof raw}:${stableStringify(raw)}` }
        }

        if (raw === null || raw === undefined) {
            return { valid: false, reason: 'empty', key: null }
        }
        if (typeof raw === 'object' || typeof raw === 'number' || typeof raw === 'boolean') {
            return { valid: true, reason: null, key: `${typeof raw}:${stableStringify(raw)}` }
        }
        if (typeof raw === 'string') {
            if (raw.trim() === '') {
                return { valid: false, reason: 'empty', key: null }
            }
            if (!isValidJsonString(raw)) {
                return { valid: false, reason: 'invalid', key: null }
            }
            const parsed = JSON.parse(raw)
            return { valid: true, reason: null, key: `${typeof parsed}:${stableStringify(parsed)}` }
        }
        return { valid: false, reason: 'invalid', key: null }
    }

    function checkCustomPayloads (items, opts = {}) {
        if (!Array.isArray(items)) {
            return { valid: false, reason: 'invalid', invalidIndexes: [] }
        }
        const rawMode = Boolean(opts && opts.rawMode)
        const seenKeys = new Map()
        const invalidIndexes = []
        let firstReason = null

        for (let i = 0; i < items.length; i++) {
            const evaluation = evaluateCustomPayloadItem(items[i], rawMode)
            if (!evaluation.valid) {
                invalidIndexes.push(i)
                if (!firstReason) firstReason = evaluation.reason
                continue
            }
            if (seenKeys.has(evaluation.key)) {
                const firstIndex = seenKeys.get(evaluation.key)
                if (!invalidIndexes.includes(firstIndex)) {
                    invalidIndexes.push(firstIndex)
                }
                invalidIndexes.push(i)
                if (!firstReason) firstReason = 'duplicate'
            } else {
                seenKeys.set(evaluation.key, i)
            }
        }

        return {
            valid: invalidIndexes.length === 0,
            reason: firstReason,
            invalidIndexes
        }
    }

    function validateCustomPayloads (items, opts = {}) {
        return checkCustomPayloads(items, opts).valid
    }

    function validateScheduleTypeOptions (opts) {
        if (!opts || typeof opts !== 'object') return false
        return Boolean(opts.time || opts.solar || opts.cron)
    }

    function validatePeriodOptions (opts) {
        if (!opts || typeof opts !== 'object') return false
        if (!opts.time) return true
        return Boolean(opts.minute || opts.hour || opts.day || opts.week || opts.month || opts.year)
    }

    function validateSendStateInterval (value, sendActiveState, sendInactiveState) {
        if (!sendActiveState && !sendInactiveState) return true
        if (value === '' || value === null || value === undefined ||
            (typeof value === 'string' && value.trim() === '')) {
            return false
        }
        const n = Number(value)
        return Number.isInteger(n) && n >= 1 && n <= 60
    }

    function validateTimeZone (tz, knownTimeZones = null) {
        if (tz === '' || tz === null || tz === undefined) return true
        if (typeof tz !== 'string') return false
        const trimmed = tz.trim()
        if (trimmed === '') return true
        if (trimmed.includes(' (UTC:')) return false
        if (Array.isArray(knownTimeZones) && knownTimeZones.length > 0) {
            if (knownTimeZones.some(z => z && z.tz === trimmed)) {
                return true
            }
        }
        try {
            Intl.DateTimeFormat('en-US', { timeZone: trimmed })
            return true
        } catch (err) {
            return false
        }
    }

    function normalizeTimespanOption (val) {
        if (val === false || val === 'disabled') return 'disabled'
        if (val === 'required') return 'required'
        return 'optional'
    }

    function normalizeNewTimePickerOption (uiOptionNewTimePicker, legacyUseNewTimePicker) {
        if (uiOptionNewTimePicker !== undefined) return Boolean(uiOptionNewTimePicker)
        if (legacyUseNewTimePicker !== undefined) return Boolean(legacyUseNewTimePicker)
        return false
    }

    function normalizeLatitude (x) {
        let lat = Number(x)
        if (!Number.isFinite(lat)) return 0
        while (lat > 90.0 || lat < -90.0) {
            if (lat > 90.0) lat = -(90.0 - (lat - 90.0))
            if (lat < -90.0) lat = (90.0 - ((-lat) - 90.0))
        }
        return lat
    }

    function normalizeLongitude (x) {
        let lng = Number(x)
        if (!Number.isFinite(lng)) return 0
        while (lng > 180.0 || lng < -180.0) {
            if (lng > 180.0) lng = -(180.0 - (lng - 180.0))
            if (lng < -180.0) lng = (180.0 - ((-lng) - 180.0))
        }
        return lng
    }

    const COORD_PART_RE = String.raw`(?:([+-]|[NSEW])\s*)?(\d+(?:\.\d+)?)(?:\s*(?:°|d|:)\s*(?:(\d+(?:\.\d+)?)\s*(?:['’m:]\s*(?:(\d+(?:\.\d+)?)\s*(?:''|["”s])?)?)?)?)?(?:\s*([NSEW]))?`
    const FULL_COORD_RE = new RegExp(`^${COORD_PART_RE}\\s*(?:,|\\s)\\s*${COORD_PART_RE}$`, 'i')

    function parseCoordPart (prefix, degStr, minStr, secStr, suffix) {
        if (prefix && suffix) return null
        const deg = parseFloat(degStr)
        const min = minStr !== undefined ? parseFloat(minStr) : 0
        const sec = secStr !== undefined ? parseFloat(secStr) : 0
        if (!Number.isFinite(deg) || !Number.isFinite(min) || !Number.isFinite(sec)) {
            return null
        }
        if ((minStr !== undefined && min >= 60) || (secStr !== undefined && sec >= 60)) {
            return null
        }

        const dir = (suffix || (prefix === '+' || prefix === '-' ? null : prefix) || '').toUpperCase() || null
        let sign = 1
        if (prefix === '-' || dir === 'S' || dir === 'W') {
            sign = -1
        }

        const value = sign * (deg + (min / 60) + (sec / 3600))
        return { value, dir }
    }

    function parseLatLon (str) {
        if (typeof str !== 'string') return null
        const trimmed = str.trim()
        if (!trimmed) return null

        const match = FULL_COORD_RE.exec(trimmed)
        if (!match) return null

        const first = parseCoordPart(match[1], match[2], match[3], match[4], match[5])
        const second = parseCoordPart(match[6], match[7], match[8], match[9], match[10])
        if (!first || !second) return null

        const isLatDir = (d) => d === 'N' || d === 'S'
        const isLonDir = (d) => d === 'E' || d === 'W'

        if ((isLatDir(first.dir) && isLatDir(second.dir)) ||
            (isLonDir(first.dir) && isLonDir(second.dir))) {
            return null
        }

        let lat = first.value
        let lon = second.value
        if (isLonDir(first.dir) || isLatDir(second.dir)) {
            lat = second.value
            lon = first.value
        }

        if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
        if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null
        return { lat, lon }
    }

    function formatLatLon (lat, lon, decimals = 5) {
        const normLat = normalizeLatitude(lat)
        const normLon = normalizeLongitude(lon)
        const latRounded = Number(normLat.toFixed(decimals)) || 0
        const lonRounded = Number(normLon.toFixed(decimals)) || 0
        return `${latRounded} ${lonRounded}`
    }

    function extractSolarPreviewTimes (response) {
        if (!response || typeof response !== 'object') {
            return { sunrise: null, sunset: null }
        }
        const entries = []
        if (response.nextEventDesc && response.next) {
            entries.push({ event: response.nextEventDesc, timeOffset: response.next })
        }
        if (Array.isArray(response.nextDates)) {
            entries.push(...response.nextDates)
        }

        let sunrise = null
        let sunset = null
        for (let i = 0; i < entries.length; i++) {
            const item = entries[i]
            if (!item || !item.event || !item.timeOffset) continue
            const eventName = String(item.event).toLowerCase()
            if (eventName === 'sunrise' && !sunrise) {
                sunrise = item.timeOffset
            } else if (eventName === 'sunset' && !sunset) {
                sunset = item.timeOffset
            }
        }
        return { sunrise, sunset }
    }

    function formatSolarPreviewTime (dateInput, timeZone, use24HourFormat) {
        if (!dateInput) return ''
        const date = new Date(dateInput)
        if (Number.isNaN(date.getTime())) return ''

        const options = {
            hour: '2-digit',
            minute: '2-digit',
            hour12: !use24HourFormat
        }
        if (timeZone) {
            try {
                return Intl.DateTimeFormat(undefined, { ...options, timeZone }).format(date)
            } catch (err) {
                // Fall back to browser local timezone if node timezone is invalid
            }
        }
        return Intl.DateTimeFormat(undefined, options).format(date)
    }

    const helpers = {
        generateUniqueId,
        normalizeOutputMode,
        computeTopicOutputIndex,
        computeOutputCount,
        deduplicateTopics,
        validateTopics,
        serializeCustomPayloadInput,
        parseCustomPayloadRow,
        checkCustomPayloads,
        validateCustomPayloads,
        validateScheduleTypeOptions,
        validatePeriodOptions,
        validateSendStateInterval,
        validateTimeZone,
        normalizeTimespanOption,
        normalizeNewTimePickerOption,
        normalizeLatitude,
        normalizeLongitude,
        parseLatLon,
        formatLatLon,
        extractSolarPreviewTimes,
        formatSolarPreviewTime
    }

    if (typeof module === 'object' && module.exports) {
        module.exports = helpers
    }
    if (root) {
        root.UISchedulerEditorHelpers = helpers
    }
})(typeof window !== 'undefined' ? window : globalThis)
