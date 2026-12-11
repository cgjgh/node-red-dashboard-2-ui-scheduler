const availableLocales = ['en', 'de', 'fr', 'it', 'nl', 'es', 'pl', 'cs', 'zh-CN']

const DEFAULT_SOLAR_EVENTS = [
    { title: 'Night End', value: 'nightEnd' },
    { title: 'Nautical Dawn', value: 'nauticalDawn' },
    { title: 'Civil Dawn', value: 'civilDawn' },
    { title: 'Sunrise', value: 'sunrise' },
    { title: 'Sunrise End', value: 'sunriseEnd' },
    { title: 'Morning Golden Hour End', value: 'morningGoldenHourEnd' },
    { title: 'Solar Noon', value: 'solarNoon' },
    { title: 'Evening Golden Hour Start', value: 'eveningGoldenHourStart' },
    { title: 'Sunset Start', value: 'sunsetStart' },
    { title: 'Sunset', value: 'sunset' },
    { title: 'Civil Dusk', value: 'civilDusk' },
    { title: 'Nautical Dusk', value: 'nauticalDusk' },
    { title: 'Night Start', value: 'nightStart' },
    { title: 'Nadir', value: 'nadir' }
]

const PERMITTED_SOLAR_EVENTS = DEFAULT_SOLAR_EVENTS.map(event => event.value)

const DEFAULT_DAYS_OF_WEEK = [
    { title: 'Sunday', value: 'sunday', short: 'Sun' },
    { title: 'Monday', value: 'monday', short: 'Mon' },
    { title: 'Tuesday', value: 'tuesday', short: 'Tue' },
    { title: 'Wednesday', value: 'wednesday', short: 'Wed' },
    { title: 'Thursday', value: 'thursday', short: 'Thu' },
    { title: 'Friday', value: 'friday', short: 'Fri' },
    { title: 'Saturday', value: 'saturday', short: 'Sat' }
]

const allDaysOfWeek = DEFAULT_DAYS_OF_WEEK.map(day => day.value)

const months = [
    { title: 'January', value: 'january' },
    { title: 'February', value: 'february' },
    { title: 'March', value: 'march' },
    { title: 'April', value: 'april' },
    { title: 'May', value: 'may' },
    { title: 'June', value: 'june' },
    { title: 'July', value: 'july' },
    { title: 'August', value: 'august' },
    { title: 'September', value: 'september' },
    { title: 'October', value: 'october' },
    { title: 'November', value: 'november' },
    { title: 'December', value: 'december' }
]

const allMonths = months.map(month => month.value)

const DEFAULT_LOCALE_DATA = {
    locale: 'en',
    solarEvents: DEFAULT_SOLAR_EVENTS,
    daysOfWeek: DEFAULT_DAYS_OF_WEEK,
    futureTemplate: 'in {time}',
    pastTemplate: '{time} ago',
    never: 'Never',
    lessThanASecond: 'Less than a second'
}

// accepted commands using topic as the command & (in compatible cases, the payload is the schedule name)
// commands not supported by topic are : add/update & describe
const controlTopics = [
    { command: 'trigger', payloadIsName: true },
    { command: 'status', payloadIsName: true },
    { command: 'list', payloadIsName: true },
    { command: 'export', payloadIsName: true },
    { command: 'stop', payloadIsName: true },
    { command: 'stop-all', payloadIsName: false },
    { command: 'stop-topic', payloadIsName: false },
    { command: 'stop-all-dynamic', payloadIsName: false },
    { command: 'stop-all-static', payloadIsName: false },
    { command: 'pause', payloadIsName: true },
    { command: 'pause-all', payloadIsName: false },
    { command: 'pause-topic', payloadIsName: false },
    { command: 'pause-all-dynamic', payloadIsName: false },
    { command: 'pause-all-static', payloadIsName: false },
    { command: 'start', payloadIsName: true },
    { command: 'start-all', payloadIsName: false },
    { command: 'start-topic', payloadIsName: false },
    { command: 'start-all-dynamic', payloadIsName: false },
    { command: 'start-all-static', payloadIsName: false },
    { command: 'clear', payloadIsName: false },
    { command: 'remove', payloadIsName: true },
    { command: 'delete', payloadIsName: true },
    { command: 'debug', payloadIsName: true },
    { command: 'next', payloadIsName: false },
    { command: 'set-topics', payloadIsTopics: true },
    { command: 'add-topics', payloadIsTopics: true },
    { command: 'remove-topics', payloadIsTopics: true },
    { command: 'list-topics', payloadIsName: false }
]

const addExtendedControlTopics = function (baseCommand) {
    controlTopics.push({ command: `${baseCommand}-all`, payloadIsName: false })
    controlTopics.push({ command: `${baseCommand}-topic`, payloadIsName: false })
    controlTopics.push({ command: `${baseCommand}-all-dynamic`, payloadIsName: false })
    controlTopics.push({ command: `${baseCommand}-all-static`, payloadIsName: false })
    controlTopics.push({ command: `${baseCommand}-active`, payloadIsName: false })
    controlTopics.push({ command: `${baseCommand}-active-dynamic`, payloadIsName: false })
    controlTopics.push({ command: `${baseCommand}-active-static`, payloadIsName: false })
    controlTopics.push({ command: `${baseCommand}-inactive`, payloadIsName: false })
    controlTopics.push({ command: `${baseCommand}-inactive-dynamic`, payloadIsName: false })
    controlTopics.push({ command: `${baseCommand}-inactive-static`, payloadIsName: false })
}
addExtendedControlTopics('trigger')
addExtendedControlTopics('status')
addExtendedControlTopics('export')
addExtendedControlTopics('list')
addExtendedControlTopics('remove')
addExtendedControlTopics('delete')
addExtendedControlTopics('debug')

const SCHEDULER_DIR = 'schedulerdata'
const UPDATE_CHECK_TTL_MS = 60 * 60 * 1000

module.exports = {
    availableLocales,
    DEFAULT_SOLAR_EVENTS,
    PERMITTED_SOLAR_EVENTS,
    DEFAULT_DAYS_OF_WEEK,
    allDaysOfWeek,
    months,
    allMonths,
    DEFAULT_LOCALE_DATA,
    controlTopics,
    SCHEDULER_DIR,
    UPDATE_CHECK_TTL_MS
}
