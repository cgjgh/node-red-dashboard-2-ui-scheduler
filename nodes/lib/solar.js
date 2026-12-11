const { TZDate } = require('@date-fns/tz')
const coordParser = require('coord-parser')
const SunCalc = require('suncalc2')

const { PERMITTED_SOLAR_EVENTS, allDaysOfWeek } = require('./constants.js')
const {
    formatShortDateTimeWithTZ,
    getLastWeekday,
    getNextWeekday,
    isNumber,
    isValidDateObject,
    parseDateSequence
} = require('./date-utils.js')

SunCalc.addTime(-18, 'nightEnd', 'nightStart')
SunCalc.addTime(-6, 'civilDawn', 'civilDusk')
SunCalc.addTime(6, 'morningGoldenHourEnd', 'eveningGoldenHourStart')

/**
 * Retrieves the most recent event from a list of events that matches a specified
 * solar event and occurred before or at the current time.
 *
 * @param {Array} events - Event objects containing 'event' and 'timeOffset'.
 * @param {Array} solarEventsArr - Solar event names to match against.
 * @param {Date} now - Reference date/time.
 * @returns {Object|null}
 */
function getLastOccurredEvent (events, solarEventsArr, now) {
    for (let i = events.length - 1; i >= 0; i--) {
        const item = events[i]
        if (solarEventsArr.includes(item.event) && new Date(item.timeOffset) <= now) {
            return item
        }
    }
    return null
}

/**
 * Calculates solar event times for a given location and date range.
 *
 * @param {number} lat - Latitude.
 * @param {number} lng - Longitude.
 * @param {number} elevation - Elevation (currently unused).
 * @param {string|string[]} solarEvents - CSV or array of solar event names.
 * @param {Date|null} [startDate=null] - Starting date for calculations.
 * @param {number} [offset=0] - Offset in minutes.
 * @param {string[]|null} [daysOfWeek=null] - Weekdays filter.
 * @param {string|null} [timezone=null] - IANA timezone.
 * @param {boolean|null} [timeFormat=null] - 24-hour format flag.
 * @param {string|null} [locale=null] - Locale code.
 * @returns {Object}
 */
function getSolarTimes (lat, lng, elevation, solarEvents, startDate = null, offset = 0, daysOfWeek = null, timezone = null, timeFormat = null, locale = null) {
    let getNextWeek = false
    let initialStartDate
    let nextType
    let nextTime
    let nextTimeOffset
    let lastType
    let lastTime
    let lastTimeOffset
    const now = new Date()

    offset = isNumber(offset) ? parseInt(offset) : 0
    elevation = isNumber(elevation) ? parseInt(elevation) : 0
    startDate = startDate ? new Date(startDate) : new Date()

    function updateSolarState (stateObject, state, direction, day, night,
        astrologicalTwilight, nauticalTwilight, civilTwilight,
        morningGoldenHour, eveningGoldenHour) {
        if (arguments.length > 1) {
            if (state) stateObject.state = state
            stateObject.direction = direction
            if (arguments.length > 3) {
                stateObject.day = day
                stateObject.night = night
                stateObject.astrologicalTwilight = astrologicalTwilight
                stateObject.nauticalTwilight = nauticalTwilight
                stateObject.civilTwilight = civilTwilight
                stateObject.goldenHour = morningGoldenHour || eveningGoldenHour
                stateObject.twilight = stateObject.astrologicalTwilight || stateObject.nauticalTwilight || stateObject.civilTwilight
            }
            return
        }
        stateObject.morningTwilight = stateObject.direction === 'rise' && stateObject.twilight
        stateObject.eveningTwilight = stateObject.direction === 'fall' && stateObject.twilight
        stateObject.dawn = stateObject.direction === 'rise' && stateObject.civilTwilight
        stateObject.dusk = stateObject.direction === 'fall' && stateObject.civilTwilight
        stateObject.morningGoldenHour = stateObject.direction === 'rise' && stateObject.goldenHour
        stateObject.eveningGoldenHour = stateObject.direction === 'fall' && stateObject.goldenHour
    }

    function getSolarEvents (scanStartDate, solarEventsPast, solarEventsFuture) {
        const utcNoon = new Date(Date.UTC(
            scanStartDate.getUTCFullYear(),
            scanStartDate.getUTCMonth(),
            scanStartDate.getUTCDate(),
            12,
            0,
            0,
            0
        ))
        let scanDate = new Date(utcNoon.getTime())
        scanDate.setUTCDate(scanDate.getUTCDate() + 2)
        let loopMonitor = 0
        const result = []

        while (loopMonitor < 5 && solarEventsPast.length) {
            loopMonitor++
            const timesIteration1 = SunCalc.getTimes(scanDate, lat, lng)

            for (let index = 0; index < solarEventsPast.length; index++) {
                const se = solarEventsPast[index]
                const seTime = timesIteration1[se]
                const seTimeOffset = new Date(seTime.getTime() + offset * 60000)
                const localTime = formatShortDateTimeWithTZ(seTimeOffset, timezone, timeFormat, locale)
                if (isValidDateObject(seTimeOffset) && seTimeOffset <= scanStartDate) {
                    result.push({ event: se, time: seTime, timeOffset: seTimeOffset, localTimeOffset: localTime })
                    solarEventsPast.splice(index, 1)
                    index--
                }
            }
            scanDate.setUTCDate(scanDate.getUTCDate() - 1)
        }

        scanDate = new Date(utcNoon.getTime())
        scanDate.setUTCDate(scanDate.getUTCDate() - 2)
        loopMonitor = 0
        while (loopMonitor < 185 && solarEventsFuture.length) {
            loopMonitor++
            const timesIteration2 = SunCalc.getTimes(scanDate, lat, lng)
            for (let index = 0; index < solarEventsFuture.length; index++) {
                const se = solarEventsFuture[index]
                const seTime = timesIteration2[se]
                const seTimeOffset = new Date(seTime.getTime() + offset * 60000)
                const localTime = formatShortDateTimeWithTZ(seTimeOffset, timezone, timeFormat, locale)
                if (isValidDateObject(seTimeOffset) && seTimeOffset > scanStartDate) {
                    result.push({ event: se, time: seTime, timeOffset: seTimeOffset, localTimeOffset: localTime })
                    solarEventsFuture.splice(index, 1)
                    index--
                }
            }
            scanDate.setUTCDate(scanDate.getUTCDate() + 1)
        }

        return result.sort((a, b) => {
            if (a.time < b.time) {
                return -1
            } else if (a.time > b.time) {
                return 1
            } else {
                return 0
            }
        })
    }

    for (let retries = 0; retries < 2; retries++) {
        const solarEventsPast = [...PERMITTED_SOLAR_EVENTS]
        const solarEventsFuture = [...PERMITTED_SOLAR_EVENTS]
        const solarEventsArr = []

        let solarEventsArrTemp = []
        if (typeof solarEvents === 'string') {
            solarEventsArrTemp = solarEvents.split(',')
        } else if (Array.isArray(solarEvents)) {
            solarEventsArrTemp = [...solarEvents]
        } else {
            throw new Error('solarEvents must be a CSV or Array')
        }
        for (let index = 0; index < solarEventsArrTemp.length; index++) {
            const se = solarEventsArrTemp[index].trim()
            if (PERMITTED_SOLAR_EVENTS.includes(se)) {
                solarEventsArr.push(se)
            }
        }

        if (daysOfWeek && daysOfWeek.length > 0) {
            startDate = getNextWeekday(daysOfWeek, startDate, timezone)
        }
        if (!getNextWeek) {
            initialStartDate = startDate
        }

        const sorted = getSolarEvents(startDate, solarEventsPast, solarEventsFuture)

        let state = ''
        const solarState = {}
        for (let index = 0; index < sorted.length; index++) {
            const event = sorted[index]
            if (event.time < startDate) {
                switch (event.event) {
                case 'nightEnd':
                    state = 'Astronomical Twilight'
                    updateSolarState(solarState, state, 'rise', false, false, true, false, false, false, false)
                    break
                case 'nauticalDawn':
                    state = 'Nautical Twilight'
                    updateSolarState(solarState, state, 'rise', false, false, false, true, false, false, false)
                    break
                case 'civilDawn':
                    state = 'Civil Twilight'
                    updateSolarState(solarState, state, 'rise', false, false, false, false, true, true, false)
                    break
                case 'sunrise':
                    state = 'Civil Twilight'
                    updateSolarState(solarState, state, 'rise', false, false, false, false, true, true, false)
                    break
                case 'sunriseEnd':
                    state = 'Day'
                    updateSolarState(solarState, state, 'rise', true, false, false, false, false, true, false)
                    break
                case 'morningGoldenHourEnd':
                    state = 'Day'
                    updateSolarState(solarState, state, 'rise', true, false, false, false, false, false, false)
                    break
                case 'solarNoon':
                    updateSolarState(solarState, null, 'fall')
                    break
                case 'eveningGoldenHourStart':
                    state = 'Day'
                    updateSolarState(solarState, state, 'fall', true, false, false, false, false, false, true)
                    break
                case 'sunsetStart':
                    state = 'Day'
                    updateSolarState(solarState, state, 'fall', true, false, false, false, false, false, true)
                    break
                case 'sunset':
                    state = 'Civil Twilight'
                    updateSolarState(solarState, state, 'fall', false, false, false, false, true, false, true)
                    break
                case 'civilDusk':
                    state = 'Nautical Twilight'
                    updateSolarState(solarState, state, 'fall', false, false, false, true, false, false, false)
                    break
                case 'nauticalDusk':
                    state = 'Astronomical Twilight'
                    updateSolarState(solarState, state, 'fall', false, false, true, false, false, false, false)
                    break
                case 'night':
                case 'nightStart':
                    state = 'Night'
                    updateSolarState(solarState, state, 'fall', false, true, false, false, false, false, false)
                    break
                case 'nadir':
                    updateSolarState(solarState, null, 'rise')
                    break
                }
            } else {
                break
            }
        }
        updateSolarState(solarState)
        let lastOccurredEvent

        if ((Math.abs(now - startDate)) <= 60000) {
            lastOccurredEvent = getLastOccurredEvent(sorted, solarEventsArr, now)
        }

        if (lastOccurredEvent) {
            lastType = lastOccurredEvent.event
            lastTime = lastOccurredEvent.time
            lastTimeOffset = lastOccurredEvent.timeOffset
        } else {
            const lastWeekday = getLastWeekday(daysOfWeek, now)
            const prevSorted = getSolarEvents(lastWeekday, [...PERMITTED_SOLAR_EVENTS], [])
            const prevOccurredEvent = getLastOccurredEvent(prevSorted, solarEventsArr, now)
            if (prevOccurredEvent) {
                lastType = prevOccurredEvent.event
                lastTime = prevOccurredEvent.time
                lastTimeOffset = prevOccurredEvent.timeOffset
            }
        }

        const futureEvents = !getNextWeek ? sorted.filter((e) => e && e.timeOffset >= startDate) : sorted.filter((e) => e && e.timeOffset >= initialStartDate)
        const wantedFutureEvents = []
        for (let index = 0; index < futureEvents.length; index++) {
            const fe = futureEvents[index]
            let eventDay
            if (timezone) {
                try {
                    eventDay = new TZDate(fe.timeOffset, timezone).getDay()
                } catch (e) {
                    eventDay = fe.timeOffset.getUTCDay()
                }
            } else {
                eventDay = fe.timeOffset.getUTCDay()
            }
            const eventDayName = allDaysOfWeek[eventDay]

            if (solarEventsArr.includes(fe.event) && (!daysOfWeek || daysOfWeek.includes(eventDayName))) {
                wantedFutureEvents.push(fe)
            }
        }

        if (wantedFutureEvents[0] === undefined) {
            startDate = new Date(startDate.getTime() + 1 * 24 * 60 * 60 * 1000)
            getNextWeek = true
        } else {
            nextType = wantedFutureEvents[0].event
            nextTime = wantedFutureEvents[0].time
            nextTimeOffset = wantedFutureEvents[0].timeOffset
            return {
                solarState,
                nextEvent: nextType,
                nextEventTime: nextTime,
                nextEventTimeOffset: nextTimeOffset,
                eventTimes: wantedFutureEvents,
                lastEvent: lastType,
                lastEventTime: lastTime,
                lastEventTimeOffset: lastTimeOffset
            }
        }
    }

    console.debug('failed getting solar times')
    return {
        solarState: {},
        nextEvent: 'N.A.',
        nextEventTime: 'N.A.',
        nextEventTimeOffset: 'N.A.',
        eventTimes: []
    }
}

/**
 * Parses solar times based on the provided options and returns a task object
 * containing solar event times and a date sequence.
 *
 * @param {Object} opt - Options for parsing solar times.
 * @returns {Object}
 */
function parseSolarTimes (opt) {
    const pos = coordParser(opt.location || '0.0,0.0')
    const offset = opt.offset ? parseInt(opt.offset) : 0
    const date = opt.date ? new Date(opt.date) : new Date()
    const daysOfWeek = opt.solarDays || null
    const events = opt.solarType === 'all' ? PERMITTED_SOLAR_EVENTS : opt.solarEvents
    const result = getSolarTimes(pos.lat, pos.lon, 0, events, date, offset, daysOfWeek, opt.timezone, opt.timeFormat, opt.locale)
    const task = parseDateSequence(result.eventTimes.map((o) => o.timeOffset))
    task.solarEventTimes = result
    return task
}

module.exports = {
    getLastOccurredEvent,
    getSolarTimes,
    parseSolarTimes
}
