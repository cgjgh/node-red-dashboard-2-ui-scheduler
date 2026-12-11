<template>
    <v-card data-cy="schedule-details-card" variant="tonal" rounded="lg" class="details-card overflow-hidden">
        <v-progress-linear
            v-if="item.active"
            color="green-darken-1"
            :model-value="progressValue(item)"
            :height="4"
        />

        <v-card-title class="d-flex align-center justify-space-between flex-wrap ga-2 px-4 py-3">
            <div class="d-flex align-center ga-2 min-width-0">
                <span v-if="item && item.name" class="text-subtitle-1 font-weight-semibold truncate-text">
                    {{ item.name }}
                </span>
                <em v-else class="text-medium-emphasis">No item selected</em>

                <v-chip
                    data-cy="details-status-chip"
                    size="x-small"
                    variant="tonal"
                    :color="statusChipColor"
                >
                    {{ statusChipLabel }}
                </v-chip>

                <span v-if="item.active && remainingText" class="text-caption text-green-darken-1 font-weight-medium">
                    {{ t('endsIn', { time: remainingText }) }}
                </span>
            </div>

            <div class="d-flex align-center ga-1">
                <v-tooltip :text="t('refreshStatus')" location="top">
                    <template #activator="{ props: tipProps }">
                        <v-btn
                            v-bind="tipProps"
                            data-cy="refresh-status-btn"
                            icon="mdi-refresh"
                            size="small"
                            variant="text"
                            :aria-label="t('refreshStatus')"
                            @click="$emit('request-status', item)"
                        />
                    </template>
                </v-tooltip>

                <v-btn
                    v-if="item"
                    data-cy="edit-schedule-btn"
                    variant="tonal"
                    color="primary"
                    size="small"
                    prepend-icon="mdi-pencil"
                    :disabled="item.isStatic || item.readonly"
                    @click="$emit('edit', item)"
                >
                    {{ t('editSchedule') }}
                </v-btn>
            </div>
        </v-card-title>

        <v-card-text class="px-4 pb-4 pt-0">
            <div class="details-grid">
                <!-- Configuration Block -->
                <div class="bg-surface rounded-lg pa-3 bordered-card d-flex flex-column ga-2">
                    <div class="text-overline text-medium-emphasis">{{ t('eventDetails') }}</div>

                    <div v-if="item.topic" class="detail-row">
                        <v-icon size="small" class="text-medium-emphasis">mdi-sitemap-outline</v-icon>
                        <span class="text-caption text-medium-emphasis">{{ t('topic') }}</span>
                        <span class="text-body-2 font-weight-medium ml-auto">{{ item.topic }}</span>
                    </div>

                    <div v-if="item.period" class="detail-row">
                        <v-icon size="small" class="text-medium-emphasis">mdi-calendar-expand-horizontal</v-icon>
                        <span class="text-caption text-medium-emphasis">{{ t('period') }}</span>
                        <span class="text-body-2 font-weight-medium ml-auto">{{ t(item.period) }}</span>
                    </div>

                    <div class="detail-row align-start">
                        <v-icon size="small" class="text-medium-emphasis mt-1">mdi-email-arrow-right-outline</v-icon>
                        <span class="text-caption text-medium-emphasis mt-1">{{ t('output') }}</span>
                        <div class="ml-auto d-flex flex-wrap justify-end align-center ga-1">
                            <template v-if="outputDisplay.kind === 'true_false' || (outputDisplay.kind === 'custom' && outputDisplay.endLabel)">
                                <v-chip size="x-small" variant="tonal" label :color="mapOutputColor(outputDisplay.startColor)">
                                    {{ outputDisplay.startLabel }}
                                </v-chip>
                                <span class="text-caption text-medium-emphasis">{{ t('onStart') }}</span>
                                <v-chip size="x-small" variant="tonal" label :color="mapOutputColor(outputDisplay.endColor)">
                                    {{ outputDisplay.endLabel }}
                                </v-chip>
                                <span class="text-caption text-medium-emphasis">{{ t('onEnd') }}</span>
                            </template>
                            <template v-else>
                                <v-chip size="x-small" variant="tonal" label :color="mapOutputColor(outputDisplay.startColor)">
                                    {{ outputDisplay.startLabel }}
                                </v-chip>
                            </template>
                        </div>
                    </div>

                    <div v-if="item.scheduleType === 'cron'" class="d-flex flex-column ga-1 pt-1">
                        <div class="d-flex align-center ga-1 text-caption text-medium-emphasis">
                            <v-icon size="small">mdi-code-brackets</v-icon>
                            <span>{{ t('cronExpression') }}</span>
                        </div>
                        <code class="text-caption bg-background rounded px-2 py-1">{{ item.startCronExpression }}</code>
                    </div>
                </div>

                <!-- Timing & Days Block -->
                <div
                    v-if="hasTimingDetails"
                    class="bg-surface rounded-lg pa-3 bordered-card d-flex flex-column ga-2"
                >
                    <div class="text-overline text-medium-emphasis">
                        {{ item.scheduleType === 'solar' ? t('solar') : t('timeDetails') }}
                    </div>

                    <div v-if="item.month" class="detail-row">
                        <v-icon size="small" class="text-medium-emphasis">mdi-calendar-month</v-icon>
                        <span class="text-caption text-medium-emphasis">{{ t('month') }}</span>
                        <span class="text-body-2 font-weight-medium ml-auto">{{ mapMonth(item.month) }}</span>
                    </div>

                    <div v-if="weekdaySelection.length > 0" class="d-flex flex-column ga-1">
                        <span class="text-caption text-medium-emphasis">{{ t('days') }}</span>
                        <div class="d-flex flex-wrap ga-1">
                            <v-chip
                                v-for="day in daysOfWeek"
                                :key="day.value"
                                data-cy="details-day-pill"
                                :data-day="day.value"
                                size="x-small"
                                label
                                :color="weekdaySelection.includes(day.value) ? 'primary' : undefined"
                                :variant="weekdaySelection.includes(day.value) ? 'flat' : 'outlined'"
                                :class="{ 'text-medium-emphasis': !weekdaySelection.includes(day.value) }"
                            >
                                {{ day.title.slice(0, 3) }}
                            </v-chip>
                        </div>
                    </div>

                    <div v-else-if="monthDaySelection.length > 0" class="d-flex flex-column ga-1">
                        <span class="text-caption text-medium-emphasis">{{ t('days') }}</span>
                        <div class="d-flex flex-wrap ga-1">
                            <v-chip
                                v-for="(day, index) in monthDaySelection"
                                :key="index"
                                size="x-small"
                                color="primary"
                                variant="tonal"
                                label
                            >
                                {{ day === 'Last' ? t('lastDay') : day }}
                            </v-chip>
                        </div>
                    </div>

                    <div v-if="item.time" class="detail-row">
                        <v-icon
                            size="small"
                            :icon="['time', 'solar'].includes(item.timespan) ? 'mdi-clock-start' : 'mdi-clock'"
                            :color="['time', 'solar'].includes(item.timespan) ? 'green-darken-1' : undefined"
                        />
                        <span class="text-caption text-medium-emphasis">
                            {{ ['time', 'solar'].includes(item.timespan) ? t('startTime') : t('time') }}
                        </span>
                        <span class="text-body-2 font-weight-medium ml-auto">{{ formatTimeValue(item.time) }}</span>
                    </div>

                    <div v-if="item.timespan === 'time' && item.endTime" class="detail-row">
                        <v-icon size="small" color="red-darken-1">mdi-clock-end</v-icon>
                        <span class="text-caption text-medium-emphasis">{{ t('endTime') }}</span>
                        <span class="text-body-2 font-weight-medium ml-auto">{{ formatTimeValue(item.endTime) }}</span>
                    </div>

                    <div v-if="item.solarEvent" class="detail-row">
                        <v-icon size="small" color="amber-darken-2">mdi-weather-sunset</v-icon>
                        <span class="text-caption text-medium-emphasis">{{ t('solarEvent') }}</span>
                        <span class="text-body-2 font-weight-medium ml-auto">
                            {{ mapSolarEvent(item.solarEvent) }}
                            <span v-if="item.offset" class="text-caption text-medium-emphasis">
                                ({{ item.offset > 0 ? `+${item.offset}` : item.offset }}m)
                            </span>
                        </span>
                    </div>

                    <div v-if="item.solarEventTimespanTime" class="detail-row">
                        <v-icon
                            size="small"
                            :icon="!item.solarEventStart ? 'mdi-clock-start' : 'mdi-clock-end'"
                            :color="!item.solarEventStart ? 'green-darken-1' : 'red-darken-1'"
                        />
                        <span class="text-caption text-medium-emphasis">
                            {{ !item.solarEventStart ? t('startTime') : t('endTime') }}
                        </span>
                        <span class="text-body-2 font-weight-medium ml-auto">{{ formatTimeValue(item.solarEventTimespanTime) }}</span>
                    </div>

                    <div v-if="item.timespan === 'solar' && item.solarEventEnd" class="detail-row">
                        <v-icon size="small" color="red-darken-1">mdi-weather-sunset-down</v-icon>
                        <span class="text-caption text-medium-emphasis">{{ t('endEvent') }}</span>
                        <span class="text-body-2 font-weight-medium ml-auto">
                            {{ mapSolarEvent(item.solarEventEnd) }}
                            <span v-if="item.offsetEnd" class="text-caption text-medium-emphasis">
                                ({{ item.offsetEnd > 0 ? `+${item.offsetEnd}` : item.offsetEnd }}m)
                            </span>
                        </span>
                    </div>

                    <div v-if="item.minutesInterval" class="detail-row">
                        <v-icon size="small" class="text-medium-emphasis">mdi-repeat</v-icon>
                        <span class="text-caption text-medium-emphasis">{{ t('intervalMinutes') }}</span>
                        <span class="text-body-2 font-weight-medium ml-auto">{{ item.minutesInterval }}</span>
                    </div>

                    <div v-if="item.hourlyInterval" class="detail-row">
                        <v-icon size="small" class="text-medium-emphasis">mdi-repeat</v-icon>
                        <span class="text-caption text-medium-emphasis">{{ t('intervalHours') }}</span>
                        <span class="text-body-2 font-weight-medium ml-auto">{{ item.hourlyInterval }}</span>
                    </div>

                    <div v-if="Number(item.dailyInterval) > 1" class="detail-row">
                        <v-icon size="small" class="text-medium-emphasis">mdi-repeat</v-icon>
                        <span class="text-caption text-medium-emphasis">{{ t('intervalDays') }}</span>
                        <span class="text-body-2 font-weight-medium ml-auto">{{ item.dailyInterval }}</span>
                    </div>

                    <div v-if="item.startDate && Number(item.dailyInterval) > 1" class="detail-row">
                        <v-icon size="small" class="text-medium-emphasis">mdi-calendar-start</v-icon>
                        <span class="text-caption text-medium-emphasis">{{ t('startDate') }}</span>
                        <span class="text-body-2 font-weight-medium ml-auto">{{ item.startDate }}</span>
                    </div>

                    <div v-if="item.calculatedDurationPretty" class="detail-row">
                        <v-icon size="small" class="text-medium-emphasis">mdi-timer-sand</v-icon>
                        <span class="text-caption text-medium-emphasis">{{ t('duration') }}</span>
                        <span class="text-body-2 font-weight-medium ml-auto">{{ item.calculatedDurationPretty }}</span>
                    </div>
                </div>

                <!-- Upcoming Block -->
                <div class="bg-surface rounded-lg pa-3 bordered-card d-flex flex-column ga-2">
                    <div class="text-overline text-medium-emphasis">{{ t('next') }}</div>

                    <div v-if="item.primaryTask?.nextDescription" class="d-flex flex-column">
                        <span class="text-caption text-medium-emphasis">{{ t('nextDescription') }}</span>
                        <span class="text-body-2 font-weight-medium">{{ item.primaryTask.nextDescription }}</span>
                    </div>

                    <div v-if="item.primaryTask?.nextLocal" class="d-flex flex-column">
                        <div class="d-flex align-center justify-space-between">
                            <span class="text-caption text-medium-emphasis">{{ t('nextDate') }}</span>
                            <v-btn
                                v-if="item.primaryTask?.nextDates?.length > 1"
                                variant="text"
                                size="x-small"
                                density="compact"
                                color="primary"
                                :append-icon="showNextDates ? 'mdi-chevron-up' : 'mdi-chevron-down'"
                                @click="showNextDates = !showNextDates"
                            >
                                {{ t('nextDates') }}
                            </v-btn>
                        </div>
                        <span class="text-body-2 font-weight-medium">{{ item.primaryTask.nextLocal }}</span>

                        <v-expand-transition>
                            <div v-if="showNextDates && item.primaryTask?.nextDates?.length" class="mt-2 pt-2 border-t d-flex flex-column ga-1">
                                <div
                                    v-for="(date, index) in item.primaryTask.nextDates"
                                    :key="index"
                                    class="text-caption text-medium-emphasis"
                                >
                                    <strong>{{ index + 1 }}.</strong> {{ date }}
                                </div>
                            </div>
                        </v-expand-transition>
                    </div>

                    <div v-if="item.endTask?.nextLocal" class="d-flex flex-column">
                        <span class="text-caption text-medium-emphasis">{{ t('nextEndDate') }}</span>
                        <span class="text-body-2 font-weight-medium text-red-darken-1">{{ item.endTask.nextLocal }}</span>
                    </div>
                </div>
            </div>
        </v-card-text>
    </v-card>
</template>

<script>
import {
    buildScheduleOutputDisplay,
    calculateProgressValue,
    formatRemainingTime,
    formatTime,
    sortDaysOfWeek
} from '../utils/schedule-helpers.mjs'

export default {
    name: 'ScheduleDetailsCard',
    props: {
        item: {
            type: Object,
            required: true
        },
        now: {
            type: Number,
            required: true
        },
        use24HourFormat: {
            type: Boolean,
            default: true
        },
        customPayloads: {
            type: Array,
            default: () => []
        },
        firstDayOfWeek: {
            type: String,
            default: 'sunday'
        },
        months: {
            type: Array,
            default: () => []
        },
        daysOfWeek: {
            type: Array,
            default: () => []
        },
        solarEvents: {
            type: Array,
            default: () => []
        },
        t: {
            type: Function,
            required: true
        }
    },
    emits: ['edit', 'request-status'],
    data () {
        return {
            showNextDates: false
        }
    },
    computed: {
        weekdaySelection () {
            if (Array.isArray(this.item?.solarDays) && this.item.solarDays.length > 0) {
                return sortDaysOfWeek(this.item.solarDays, this.firstDayOfWeek)
            }
            if (Array.isArray(this.item?.days) && !['monthly', 'yearly'].includes(this.item?.period)) {
                return sortDaysOfWeek(this.item.days, this.firstDayOfWeek)
            }
            return []
        },
        monthDaySelection () {
            if (Array.isArray(this.item?.days) && ['monthly', 'yearly'].includes(this.item?.period)) {
                return this.item.days
            }
            return []
        },
        hasTimingDetails () {
            return Boolean(
                this.item.month ||
                this.weekdaySelection.length > 0 ||
                this.monthDaySelection.length > 0 ||
                this.item.time ||
                this.item.solarEvent ||
                this.item.solarEventTimespanTime ||
                this.item.minutesInterval ||
                this.item.hourlyInterval ||
                Number(this.item.dailyInterval) > 1 ||
                this.item.calculatedDurationPretty
            )
        },
        outputDisplay () {
            return buildScheduleOutputDisplay(this.item, this.customPayloads, this.t)
        },
        statusChipColor () {
            if (this.item?.invalid) return 'red-darken-1'
            if (this.item?.active) return 'green-darken-1'
            return 'default'
        },
        statusChipLabel () {
            if (this.item?.invalid) return this.t('invalid')
            if (this.item?.active) return this.t('active')
            return this.t('idle')
        },
        remainingText () {
            return formatRemainingTime(this.item?.endTask?.nextDate, this.now)
        }
    },
    methods: {
        mapOutputColor (color) {
            if (color === 'green') return 'green-darken-1'
            if (color === 'red') return 'red-darken-1'
            if (color === 'blue') return 'blue-darken-1'
            return color || 'primary'
        },
        formatTimeValue (time) {
            return formatTime(time, this.use24HourFormat)
        },
        mapSolarEvent (event) {
            const found = this.solarEvents.find(e => e.value === event)
            return found ? found.title : event
        },
        mapMonth (value) {
            const month = this.months.find(m => m.value === value)
            return month ? month.title : ''
        },
        progressValue (item) {
            return calculateProgressValue(item, this.now)
        }
    }
}
</script>

<style scoped>
.details-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    gap: 12px;
}

.detail-row {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 24px;
}

.min-width-0 {
    min-width: 0;
}

.border-t {
    border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
</style>
