const assert = require('node:assert/strict')
const { describe, it } = require('node:test')

const { DEFAULT_DAYS_OF_WEEK, DEFAULT_LOCALE_DATA, DEFAULT_SOLAR_EVENTS } = require('../nodes/lib/constants.js')
const {
    abbreviateDays,
    createLocaleData,
    formatRelativeMs,
    futureMs,
    getDayAbbreviation,
    getDayName,
    getMsFormatter,
    getSolarEventName,
    humanizeCron,
    mapSolarEvent,
    pastMs,
    setLocale
} = require('../nodes/lib/i18n.js')

describe('nodes/lib/i18n', () => {
    it('selects locale from config, falls back to settingsLang, then en', () => {
        assert.equal(setLocale({ locale: 'de' }, 'fr'), 'de')
        assert.equal(setLocale({ locale: null }, 'fr'), 'fr')
        assert.equal(setLocale({ locale: 'xx' }, 'es'), 'es')
        assert.equal(setLocale({ locale: 'xx' }, 'yy'), 'en')
        assert.equal(setLocale({ locale: null }, undefined), 'en')
    })

    it('caches per-locale ms formatters and falls back to en for unsupported locales', () => {
        const en1 = getMsFormatter('en')
        const en2 = getMsFormatter('en')
        const unknown = getMsFormatter('xx')
        const de = getMsFormatter('de')

        assert.equal(en1, en2)
        assert.equal(unknown, en1)
        assert.notEqual(de, en1)
        assert.ok(en1(65000).length > 0)
    })

    it('abbreviates full day names case-insensitively respecting word boundaries', () => {
        assert.equal(abbreviateDays(''), '')
        assert.equal(abbreviateDays(null), '')
        assert.equal(abbreviateDays('Every Monday and friday'), 'Every Mon and Fri')

        const customLocaleData = {
            daysOfWeek: [
                { value: 'monday', title: 'Montag', short: 'Mo' },
                { value: 'tuesday', title: 'Dienstag', short: 'Di' }
            ]
        }
        assert.equal(abbreviateDays('Jeden montag und Dienstag', customLocaleData), 'Jeden Mo und Di')
    })

    it('formats relative ms for sub-second, zero/negative, future, and past durations', () => {
        assert.equal(futureMs(500), 'in Less than a second')
        assert.equal(pastMs(0), 'Less than a second ago')
        assert.equal(formatRelativeMs(-5000, true), 'in Less than a second')
        assert.equal(futureMs(5000), 'in 5 seconds')
        assert.equal(pastMs(60000), '1 minute ago')

        const customLocaleData = {
            locale: 'de',
            lessThanASecond: 'unter einer Sekunde',
            futureTemplate: 'in {time}',
            pastTemplate: 'vor {time}'
        }
        assert.equal(futureMs(200, customLocaleData), 'in unter einer Sekunde')
        assert.equal(pastMs(200, customLocaleData), 'vor unter einer Sekunde')
        assert.equal(DEFAULT_LOCALE_DATA.futureTemplate, 'in {time}')
    })

    it('builds isolated per-node localeData without mutating defaults', () => {
        const defaultDaysSnapshot = structuredClone(DEFAULT_DAYS_OF_WEEK)
        const defaultSolarSnapshot = structuredClone(DEFAULT_SOLAR_EVENTS)

        const mockRed = {
            _: (key) => {
                if (key === 'ui-scheduler.days.monday') return 'Montag'
                if (key === 'ui-scheduler.solarEvents.sunrise') return 'Sonnenaufgang'
                if (key === 'ui-scheduler.label.future') return 'in {time}'
                if (key === 'ui-scheduler.label.never') return 'nie'
                return key
            }
        }

        const localeData = createLocaleData(mockRed, 'de')
        assert.equal(localeData.locale, 'de')
        assert.equal(getDayName('monday', localeData), 'Montag')
        assert.equal(getDayAbbreviation('monday', localeData), 'Mon')
        assert.equal(getSolarEventName('sunrise', localeData), 'Sonnenaufgang')
        assert.equal(localeData.never, 'nie')
        assert.equal(localeData.pastTemplate, DEFAULT_LOCALE_DATA.pastTemplate)

        assert.deepEqual(DEFAULT_DAYS_OF_WEEK, defaultDaysSnapshot)
        assert.deepEqual(DEFAULT_SOLAR_EVENTS, defaultSolarSnapshot)
    })

    it('maps solar events and day names forward and backward', () => {
        assert.equal(getSolarEventName('sunset'), 'Sunset')
        assert.equal(getSolarEventName('unknown'), '')
        assert.equal(getDayName('wednesday'), 'Wednesday')
        assert.equal(getDayName('unknown'), '')
        assert.equal(getDayAbbreviation('thursday'), 'Thu')
        assert.equal(mapSolarEvent('sunrise', true), 'Sunrise')
        assert.equal(mapSolarEvent('Sunrise', false), 'sunrise')
        assert.equal(mapSolarEvent('missing', true), 'missing')
    })

    it('humanizes valid cron expressions and handles invalid expressions cleanly', () => {
        const desc24 = humanizeCron('0 30 14 * * *', 'en', true)
        const desc12 = humanizeCron('0 30 14 * * *', 'en', false)
        const invalid = humanizeCron('not a cron', 'en', true)

        assert.ok(desc24.includes('14:30'))
        assert.ok(desc12.includes('2:30 PM'))
        assert.equal(invalid, "Cannot parse expression 'not a cron'")
    })
})
