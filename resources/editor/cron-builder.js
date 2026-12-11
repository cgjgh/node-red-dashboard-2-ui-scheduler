/* global jQuery */
(function ($) {
    /*
        cronBuilder - adapted for ui-scheduler from https://github.com/juliacscai/jquery-cron-quartz - License...
        The MIT License (MIT)
        Copyright (c) 2016 Julia Cai
    */

    const cronInputs = {
        period: '<div class="cron-select-period"><label></label><select class="cron-period-select"></select></div>',
        startTime: '<div class="cron-input cron-start-time">Start time <select class="cron-clock-hour"></select>:<select class="cron-clock-minute"></select></div>',
        container: '<div class="cron-input"></div>',
        minutes: {
            tag: 'cron-minutes',
            inputs: ['<p>Every <select class="cron-minutes-select"></select> minutes(s)</p>']
        },
        hourly: {
            tag: 'cron-hourly',
            inputs: ['<p><input type="radio" name="hourlyType" value="every"> Every <select class="cron-hourly-select"></select> hour(s)</p>',
                '<p><input type="radio" name="hourlyType" value="clock"> Every day at <select class="cron-hourly-hour"></select>:<select class="cron-hourly-minute"></select></p>']
        },
        daily: {
            tag: 'cron-daily',
            inputs: ['<p><input type="radio" name="dailyType" value="every"> Every <select class="cron-daily-select"></select> day(s)</p>',
                '<p><input type="radio" name="dailyType" value="clock"> Every week day</p>']
        },
        weekly: {
            tag: 'cron-weekly',
            inputs: ['<p><input type="checkbox" name="dayOfWeekMon"> Monday  <input type="checkbox" name="dayOfWeekTue"> Tuesday  ' +
                '<input type="checkbox" name="dayOfWeekWed"> Wednesday  <input type="checkbox" name="dayOfWeekThu"> Thursday</p>',
            '<p><input type="checkbox" name="dayOfWeekFri"> Friday  <input type="checkbox" name="dayOfWeekSat"> Saturday  ' +
            '<input type="checkbox" name="dayOfWeekSun"> Sunday</p>']
        },
        monthly: {
            tag: 'cron-monthly',
            inputs: ['<p><input type="radio" name="monthlyType" value="byDay"> Day <select class="cron-monthly-day"></select> of every <select class="cron-monthly-month"></select> month(s)</p>',
                '<p><input type="radio" name="monthlyType" value="byWeek"> The <select class="cron-monthly-nth-day"></select> ' +
                '<select class="cron-monthly-day-of-week"></select> of every <select class="cron-monthly-month-by-week"></select> month(s)</p>']
        },
        yearly: {
            tag: 'cron-yearly',
            inputs: ['<p><input type="radio" name="yearlyType" value="byDay"> Every <select class="cron-yearly-month"></select> <select class="cron-yearly-day"></select></p>',
                '<p><input type="radio" name="yearlyType" value="byWeek"> The <select class="cron-yearly-nth-day"></select> ' +
                '<select class="cron-yearly-day-of-week"></select> of <select class="cron-yearly-month-by-week"></select></p>']
        }
    }

    const periodOpts = arrayToOptions(['Minutes', 'Hourly', 'Daily', 'Weekly', 'Monthly', 'Yearly'])
    const minuteOpts = rangeToOptions(1, 59)
    const hourOpts = rangeToOptions(1, 24)
    const dayOpts = rangeToOptions(1, 31)
    const minuteClockOpts = rangeToOptions(0, 59, true)
    const hourClockOpts = rangeToOptions(0, 23, true)
    const dayInMonthOpts = rangeToOptions(1, 31)
    const monthOpts = arrayToOptions(['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
        [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
    const monthNumOpts = rangeToOptions(1, 12)
    const nthWeekOpts = arrayToOptions(['First', 'Second', 'Third', 'Forth', 'Last'], [1, 2, 3, 4, 'L'])
    const dayOfWeekOpts = arrayToOptions(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'])

    // Convert an array of values to options to append to select input
    function arrayToOptions (opts, values) {
        let inputOpts = ''
        for (let i = 0; i < opts.length; i++) {
            let value = opts[i]
            if (values != null) value = values[i]
            inputOpts += "<option value='" + value + "'>" + opts[i] + '</option>\n'
        }
        return inputOpts
    }

    // Convert an integer range to options to append to select input
    function rangeToOptions (start, end, isClock) {
        let inputOpts = ''
        let label
        for (let i = start; i <= end; i++) {
            if (isClock && i < 10) label = '0' + i
            else label = i
            inputOpts += "<option value='" + i + "'>" + label + '</option>\n'
        }
        return inputOpts
    }

    // Add input elements to UI as defined in cronInputs
    function addInputElements ($baseEl, inputObj, onFinish) {
        $(cronInputs.container).addClass(inputObj.tag).appendTo($baseEl)
        $baseEl.children('.' + inputObj.tag).append(inputObj.inputs)
        if (typeof onFinish === 'function') onFinish()
    }

    const eventHandlers = {
        periodSelect: function () {
            const period = ($(this).val())
            const $selector = $(this).parent()
            $selector.siblings('div.cron-input').hide()
            $selector.siblings().find('select option').removeAttr('selected')
            $selector.siblings().find('select option:first').attr('selected', 'selected')
            $selector.siblings('div.cron-start-time').show()
            $selector.siblings('div.cron-start-time').children('select.cron-clock-hour').val('12')
            switch (period) {
            case 'Minutes':
                $selector.siblings('div.cron-minutes')
                    .show()
                    .find('select.cron-minutes-select').val('1')
                $selector.siblings('div.cron-start-time').hide()
                break
            case 'Hourly': {
                const $hourlyEl = $selector.siblings('div.cron-hourly')
                $hourlyEl.show()
                    .find('input[name=hourlyType][value=every]').prop('checked', true)
                $hourlyEl.find('select.cron-hourly-hour').val('12')
                $selector.siblings('div.cron-start-time').hide()
                break
            }
            case 'Daily': {
                const $dailyEl = $selector.siblings('div.cron-daily')
                $dailyEl.show()
                    .find('input[name=dailyType][value=every]').prop('checked', true)
                break
            }
            case 'Weekly':
                $selector.siblings('div.cron-weekly')
                    .show()
                    .find('input[type=checkbox]').prop('checked', false)
                break
            case 'Monthly': {
                const $monthlyEl = $selector.siblings('div.cron-monthly')
                $monthlyEl.show()
                    .find('input[name=monthlyType][value=byDay]').prop('checked', true)
                break
            }
            case 'Yearly': {
                const $yearlyEl = $selector.siblings('div.cron-yearly')
                $yearlyEl.show()
                    .find('input[name=yearlyType][value=byDay]').prop('checked', true)
                break
            }
            }
        }
    }

    // Public functions
    $.cronBuilder = function (el, options) {
        const base = this

        // Access to jQuery and DOM versions of element
        base.$el = $(el)
        base.el = el

        // Reverse reference to the DOM object
        base.$el.data('cronBuilder', base)

        // Initialization
        base.init = function () {
            base.options = $.extend({}, $.cronBuilder.defaultOptions, options)
            base.$el.append(cronInputs.period)
            base.$el.find('div.cron-select-period label').text(base.options.selectorLabel)
            base.$el.find('select.cron-period-select')
                .append(periodOpts)
                .bind('change', eventHandlers.periodSelect)

            addInputElements(base.$el, cronInputs.minutes, function () {
                base.$el.find('select.cron-minutes-select').append(minuteOpts)
            })

            addInputElements(base.$el, cronInputs.hourly, function () {
                base.$el.find('select.cron-hourly-select').append(hourOpts)
                base.$el.find('select.cron-hourly-hour').append(hourClockOpts)
                base.$el.find('select.cron-hourly-minute').append(minuteClockOpts)
            })

            addInputElements(base.$el, cronInputs.daily, function () {
                base.$el.find('select.cron-daily-select').append(dayOpts)
            })

            addInputElements(base.$el, cronInputs.weekly)

            addInputElements(base.$el, cronInputs.monthly, function () {
                base.$el.find('select.cron-monthly-day').append(dayInMonthOpts)
                base.$el.find('select.cron-monthly-month').append(monthNumOpts)
                base.$el.find('select.cron-monthly-nth-day').append(nthWeekOpts)
                base.$el.find('select.cron-monthly-day-of-week').append(dayOfWeekOpts)
                base.$el.find('select.cron-monthly-month-by-week').append(monthNumOpts)
            })

            addInputElements(base.$el, cronInputs.yearly, function () {
                base.$el.find('select.cron-yearly-month').append(monthOpts)
                base.$el.find('select.cron-yearly-day').append(dayInMonthOpts)
                base.$el.find('select.cron-yearly-nth-day').append(nthWeekOpts)
                base.$el.find('select.cron-yearly-day-of-week').append(dayOfWeekOpts)
                base.$el.find('select.cron-yearly-month-by-week').append(monthOpts)
            })

            base.$el.append(cronInputs.startTime)
            base.$el.find('select.cron-clock-hour').append(hourClockOpts)
            base.$el.find('select.cron-clock-minute').append(minuteClockOpts)

            if (typeof base.options.onChange === 'function') {
                base.$el.find('select, input').change(function () {
                    base.options.onChange(base.getExpression())
                })
            }

            base.$el.find('select.cron-period-select')
                .triggerHandler('change')
        }

        base.getExpression = function () {
            const sec = 0 // ignoring seconds by default
            const year = '*' // every year by default
            let dow = '?'
            let month = '*'
            let dom = '*'
            let min = base.$el.find('select.cron-clock-minute').val()
            let hour = base.$el.find('select.cron-clock-hour').val()
            const period = base.$el.find('select.cron-period-select').val()
            switch (period) {
            case 'Minutes': {
                const $selector = base.$el.find('div.cron-minutes')
                const nmin = $selector.find('select.cron-minutes-select').val()
                if (nmin > 1) min = '0/' + nmin
                else min = '*'
                hour = '*'
                break
            }
            case 'Hourly': {
                const $selector = base.$el.find('div.cron-hourly')
                if ($selector.find('input[name=hourlyType][value=every]').is(':checked')) {
                    min = 0
                    hour = '*'
                    const nhour = $selector.find('select.cron-hourly-select').val()
                    if (nhour > 1) hour = '0/' + nhour
                } else {
                    min = $selector.find('select.cron-hourly-minute').val()
                    hour = $selector.find('select.cron-hourly-hour').val()
                }
                break
            }
            case 'Daily': {
                const $selector = base.$el.find('div.cron-daily')
                if ($selector.find('input[name=dailyType][value=every]').is(':checked')) {
                    const ndom = $selector.find('select.cron-daily-select').val()
                    if (ndom > 1) dom = '1/' + ndom
                } else {
                    dom = '?'
                    dow = 'MON-FRI'
                }
                break
            }
            case 'Weekly': {
                const $selector = base.$el.find('div.cron-weekly')
                const ndow = []
                if ($selector.find('input[name=dayOfWeekMon]').is(':checked')) { ndow.push('MON') }
                if ($selector.find('input[name=dayOfWeekTue]').is(':checked')) { ndow.push('TUE') }
                if ($selector.find('input[name=dayOfWeekWed]').is(':checked')) { ndow.push('WED') }
                if ($selector.find('input[name=dayOfWeekThu]').is(':checked')) { ndow.push('THU') }
                if ($selector.find('input[name=dayOfWeekFri]').is(':checked')) { ndow.push('FRI') }
                if ($selector.find('input[name=dayOfWeekSat]').is(':checked')) { ndow.push('SAT') }
                if ($selector.find('input[name=dayOfWeekSun]').is(':checked')) { ndow.push('SUN') }
                dow = '*'
                dom = '?'
                if (ndow.length < 7 && ndow.length > 0) dow = ndow.join(',')
                break
            }
            case 'Monthly': {
                const $selector = base.$el.find('div.cron-monthly')
                let nmonth
                let mnd
                if ($selector.find('input[name=monthlyType][value=byDay]').is(':checked')) {
                    month = '*'
                    nmonth = $selector.find('select.cron-monthly-month').val()
                    dom = $selector.find('select.cron-monthly-day').val()
                    dow = '?'
                } else {
                    mnd = $selector.find('select.cron-monthly-nth-day').val()
                    dow = $selector.find('select.cron-monthly-day-of-week').val() +
                        (mnd === 'L' ? 'L' : '#' + mnd)
                    nmonth = $selector.find('select.cron-monthly-month-by-week').val()
                    dom = '?'
                }
                if (nmonth > 1) month = '1/' + nmonth
                break
            }
            case 'Yearly': {
                const $selector = base.$el.find('div.cron-yearly')
                let ynd
                if ($selector.find('input[name=yearlyType][value=byDay]').is(':checked')) {
                    dom = $selector.find('select.cron-yearly-day').val()
                    month = $selector.find('select.cron-yearly-month').val()
                    dow = '?'
                } else {
                    ynd = $selector.find('select.cron-yearly-nth-day').val()
                    dow = $selector.find('select.cron-yearly-day-of-week').val() +
                        (ynd === 'L' ? 'L' : '#' + ynd)
                    month = $selector.find('select.cron-yearly-month-by-week').val()
                    dom = '?'
                }
                break
            }
            default:
                break
            }
            return [sec, min, hour, dom, month, dow, year].join(' ')
        }

        base.init()
    }

    // Plugin default options
    $.cronBuilder.defaultOptions = {
        selectorLabel: 'Select period: '
    }

    // Plugin definition
    $.fn.cronBuilder = function (options) {
        return this.each(function () {
            // eslint-disable-next-line no-new, new-cap
            new $.cronBuilder(this, options)
        })
    }
}(jQuery))
