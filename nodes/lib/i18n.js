const cronstrue = require('cronstrue/i18n')
const { createMs } = require('enhanced-ms')

const {
    DEFAULT_DAYS_OF_WEEK,
    DEFAULT_LOCALE_DATA,
    DEFAULT_SOLAR_EVENTS,
    availableLocales
} = require('./constants.js')

/**
 * Sets the locale for the given configuration object.
 *
 * @param {Object} config - The configuration object containing the locale setting.
 * @param {string} settingsLang - The preferred language setting to be applied.
 * @returns {string} - The finalized locale setting.
 */
function setLocale (config, settingsLang) {
    if (config.locale === null || !availableLocales.includes(config.locale)) {
        config.locale = (settingsLang && availableLocales.includes(settingsLang))
            ? settingsLang
            : 'en'
    }
    return config.locale
}

// Per-locale milliseconds formatter cache
const msFormatterCache = new Map()
function getMsFormatter (locale = 'en') {
    const lang = availableLocales.includes(locale) ? locale : 'en'
    if (!msFormatterCache.has(lang)) {
        msFormatterCache.set(lang, createMs({ language: lang }))
    }
    return msFormatterCache.get(lang)
}

/**
 * Abbreviates the day names in a given description string.
 *
 * @param {string} description - The input string containing full day names.
 * @param {Object} [localeData=DEFAULT_LOCALE_DATA] - Per-node localized data.
 * @returns {string} - The modified string with abbreviated day names.
 */
const abbreviateDays = (description, localeData = DEFAULT_LOCALE_DATA) => {
    if (!description) return ''
    const days = localeData.daysOfWeek || DEFAULT_DAYS_OF_WEEK

    // Create a mapping from title to short
    const dayMapping = days.reduce((acc, day) => {
        acc[day.title.toLowerCase()] = day.short
        return acc
    }, {})

    return description.replace(
        new RegExp(`\\b(${days.map(day => day.title).join('|')})\\b`, 'gi'),
        (day) => dayMapping[day.toLowerCase()] || day
    )
}

/**
 * Formats a millisecond duration as a relative past or future string.
 *
 * @param {number} ms - Duration in milliseconds.
 * @param {boolean} isFuture - True for future wording, false for past wording.
 * @param {Object} [localeData=DEFAULT_LOCALE_DATA] - Per-node localized data.
 * @returns {string} Formatted relative time string.
 */
function formatRelativeMs (ms, isFuture, localeData = DEFAULT_LOCALE_DATA) {
    if (!ms) ms = 0
    let formatted
    if (ms < 1000) {
        formatted = localeData.lessThanASecond || DEFAULT_LOCALE_DATA.lessThanASecond
    } else {
        const formatter = getMsFormatter(localeData.locale)
        formatted = formatter(ms)
    }

    if (formatted && formatted.indexOf('-') >= 0) {
        formatted = formatted.replace(/-/g, '')
    }

    const template = isFuture
        ? (localeData.futureTemplate || DEFAULT_LOCALE_DATA.futureTemplate)
        : (localeData.pastTemplate || DEFAULT_LOCALE_DATA.pastTemplate)
    return template.replace('{time}', formatted)
}

function pastMs (ms, localeData = DEFAULT_LOCALE_DATA) {
    return formatRelativeMs(ms, false, localeData)
}

function futureMs (ms, localeData = DEFAULT_LOCALE_DATA) {
    return formatRelativeMs(ms, true, localeData)
}

/**
 * Resolves a localized string from RED._, falling back if the key is returned verbatim or empty.
 */
function resolveLocalizedString (RED, key, fallback) {
    const translated = RED._(key)
    if (translated && translated !== key) {
        return translated
    }
    return fallback
}

/**
 * Creates an isolated per-node localeData object without mutating shared module-level constants.
 *
 * @param {Object} RED - The RED object used for retrieving localized strings.
 * @param {string} [locale='en'] - Node locale code.
 * @returns {Object} Isolated localeData object.
 */
function createLocaleData (RED, locale = 'en') {
    const solarEvents = DEFAULT_SOLAR_EVENTS.map(event => ({
        value: event.value,
        title: resolveLocalizedString(RED, 'ui-scheduler.solarEvents.' + event.value, event.title)
    }))

    const daysOfWeek = DEFAULT_DAYS_OF_WEEK.map(day => {
        const title = resolveLocalizedString(RED, 'ui-scheduler.days.' + day.value, day.title)
        const shortKey = 'ui-scheduler.days.' + day.value + '.short'
        const localizedShort = RED._(shortKey)
        const short = (localizedShort && localizedShort !== shortKey)
            ? localizedShort
            : title.substring(0, 3)
        return {
            value: day.value,
            title,
            short
        }
    })

    return {
        locale: availableLocales.includes(locale) ? locale : 'en',
        solarEvents,
        daysOfWeek,
        futureTemplate: resolveLocalizedString(RED, 'ui-scheduler.label.future', DEFAULT_LOCALE_DATA.futureTemplate),
        pastTemplate: resolveLocalizedString(RED, 'ui-scheduler.label.past', DEFAULT_LOCALE_DATA.pastTemplate),
        never: resolveLocalizedString(RED, 'ui-scheduler.label.never', DEFAULT_LOCALE_DATA.never),
        lessThanASecond: resolveLocalizedString(RED, 'ui-scheduler.label.lessThanASecond', DEFAULT_LOCALE_DATA.lessThanASecond)
    }
}

/**
 * Retrieves the title of a solar event based on the provided event key.
 *
 * @param {string} eventKey - The key representing the solar event.
 * @param {Object} [localeData=DEFAULT_LOCALE_DATA] - Per-node localized data.
 * @returns {string} The title of the solar event if found, otherwise an empty string.
 */
function getSolarEventName (eventKey, localeData = DEFAULT_LOCALE_DATA) {
    const events = localeData.solarEvents || DEFAULT_SOLAR_EVENTS
    const eventObj = events.find(e => e.value === eventKey)
    return eventObj ? eventObj.title : ''
}

/**
 * Retrieves the title of a day given its key.
 *
 * @param {string} dayKey - The key representing the day of the week.
 * @param {Object} [localeData=DEFAULT_LOCALE_DATA] - Per-node localized data.
 * @returns {string} The title of the day if found, otherwise an empty string.
 */
function getDayName (dayKey, localeData = DEFAULT_LOCALE_DATA) {
    const days = localeData.daysOfWeek || DEFAULT_DAYS_OF_WEEK
    const dayObj = days.find(d => d.value === dayKey)
    return dayObj ? dayObj.title : ''
}

function getDayAbbreviation (dayKey, localeData = DEFAULT_LOCALE_DATA) {
    const days = localeData.daysOfWeek || DEFAULT_DAYS_OF_WEEK
    const dayObj = days.find(d => d.value === dayKey)
    return dayObj ? dayObj.short : ''
}

/**
 * Humanize a cron expression.
 *
 * @param {string} expression - The CRON expression to humanize.
 * @param {string} locale - Locale code.
 * @param {boolean} [use24HourFormat=true] - Whether to use 24-hour format.
 * @returns {string} A human-readable version of the expression.
 */
const humanizeCron = function (expression, locale, use24HourFormat = true) {
    try {
        const opt = { use24HourTimeFormat: use24HourFormat }
        if (locale) opt.locale = locale
        return cronstrue.toString(expression, opt)
    } catch (error) {
        return `Cannot parse expression '${expression}'`
    }
}

/**
 * Maps a solar event identifier to its corresponding title or vice versa.
 *
 * @param {string} event - The solar event identifier or title to map.
 * @param {boolean} [toTitle=true] - Determines the mapping direction.
 * @param {Object} [localeData=DEFAULT_LOCALE_DATA] - Per-node localized data.
 * @returns {string} - The mapped solar event title or identifier.
 */
function mapSolarEvent (event, toTitle = true, localeData = DEFAULT_LOCALE_DATA) {
    const events = localeData.solarEvents || DEFAULT_SOLAR_EVENTS
    const found = events.find(e => toTitle ? e.value === event : e.title === event)
    return found ? (toTitle ? found.title : found.value) : event
}

module.exports = {
    setLocale,
    getMsFormatter,
    abbreviateDays,
    formatRelativeMs,
    pastMs,
    futureMs,
    resolveLocalizedString,
    createLocaleData,
    getSolarEventName,
    getDayName,
    getDayAbbreviation,
    humanizeCron,
    mapSolarEvent
}
