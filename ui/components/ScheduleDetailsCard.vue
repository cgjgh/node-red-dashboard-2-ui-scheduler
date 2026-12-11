<template>
    <v-card>
        <v-progress-linear
            v-if="item.active"
            :color="progressColor(item)"
            :model-value="progressValue(item)"
            stream
            rounded
            :height="6"
        />
        <v-card-title class="d-flex align-items-center justify-space-between pb-4">
            <div v-if="item && item.name">
                {{ item.name }}
            </div>
            <div v-else>
                <em>No item selected</em>
            </div>
            <v-btn
                v-if="item"
                data-cy="edit-schedule-btn"
                icon
                color="primary"
                :disabled="item.isStatic || item.readonly"
                @click="$emit('edit', item)"
            >
                <v-icon>mdi-pencil</v-icon>
            </v-btn>
        </v-card-title>
        <v-card-text>
            <v-row>
                <v-list>
                    <v-list-subheader>{{ t('eventDetails') }}</v-list-subheader>

                    <v-list-item v-if="item.topic" class="prepend-icon-spacing">
                        <template #prepend>
                            <v-icon>mdi-sitemap-outline</v-icon>
                        </template>
                        <v-list-item-title>{{ t('topic') }}</v-list-item-title>
                        <v-list-item-subtitle>{{ item.topic }}</v-list-item-subtitle>
                    </v-list-item>

                    <v-list-item v-if="item.period" class="prepend-icon-spacing">
                        <template #prepend>
                            <v-icon>mdi-calendar-expand-horizontal</v-icon>
                        </template>
                        <v-list-item-title>{{ t('period') }}</v-list-item-title>
                        <v-list-item-subtitle>{{ t(item.period) }}</v-list-item-subtitle>
                    </v-list-item>

                    <v-list-item class="prepend-icon-spacing">
                        <template #prepend>
                            <v-icon>mdi-email-arrow-right-outline</v-icon>
                        </template>
                        <v-list-item-title>{{ t('output') }}</v-list-item-title>
                        <v-list-item-subtitle class="pb-2">
                            <template v-if="outputDisplay.kind === 'true_false' || (outputDisplay.kind === 'custom' && outputDisplay.endLabel)">
                                <v-chip density="compact" :color="outputDisplay.startColor">{{ outputDisplay.startLabel }}</v-chip>
                                <span> {{ t('onStart') }} </span>
                                <v-chip density="compact" :color="outputDisplay.endColor">{{ outputDisplay.endLabel }}</v-chip>
                                <span> {{ t('onEnd') }} </span>
                            </template>
                            <template v-else>
                                <v-chip density="compact" :color="outputDisplay.startColor">{{ outputDisplay.startLabel }}</v-chip>
                            </template>
                        </v-list-item-subtitle>
                    </v-list-item>

                    <v-divider />

                    <v-list-subheader v-if="item.period || item.timespan !== false || item.solarDays">
                        {{ t('timeDetails') }}
                    </v-list-subheader>

                    <v-list-item v-if="item.month" class="prepend-icon-spacing">
                        <template #prepend>
                            <v-icon>mdi-calendar-month</v-icon>
                        </template>
                        <v-list-item-title>{{ t('month') }}</v-list-item-title>
                        <v-list-item-subtitle>{{ mapMonth(item.month) }}</v-list-item-subtitle>
                    </v-list-item>

                    <v-list-item v-if="item.days" lines="3" class="prepend-icon-spacing">
                        <template #prepend>
                            <v-icon>mdi-calendar-range</v-icon>
                        </template>
                        <v-list-item-title>{{ t('days') }}</v-list-item-title>
                        <v-list-item-subtitle class="pb-2">
                            <v-chip
                                v-for="(day, index) in orderedDays"
                                :key="index"
                                :color="['monthly', 'yearly'].includes(item.period) ? 'blue' : chipColor(day)"
                                density="compact"
                            >
                                <span v-if="['monthly', 'yearly'].includes(item.period)">
                                    {{ day === 'Last' ? t('lastDay') : day }}
                                </span>
                                <span v-else>
                                    {{ mapDayOfWeek(day).slice(0, 3) }}
                                </span>
                            </v-chip>
                        </v-list-item-subtitle>
                    </v-list-item>

                    <v-list-item v-if="item.solarDays" lines="3" class="prepend-icon-spacing">
                        <template #prepend>
                            <v-icon>mdi-calendar-range</v-icon>
                        </template>
                        <v-list-item-title>{{ t('days') }}</v-list-item-title>
                        <v-list-item-subtitle class="pb-2">
                            <v-chip
                                v-for="(day, index) in orderedSolarDays"
                                :key="index"
                                :color="chipColor(day)"
                                density="compact"
                            >
                                <span>{{ mapDayOfWeek(day).slice(0, 3) }}</span>
                            </v-chip>
                        </v-list-item-subtitle>
                    </v-list-item>

                    <v-list-item v-if="item.time" class="prepend-icon-spacing">
                        <template #prepend>
                            <v-icon
                                :icon="['time', 'solar'].includes(item.timespan) ? 'mdi-clock-start' : 'mdi-clock'"
                                :color="['time', 'solar'].includes(item.timespan) ? 'green' : undefined"
                            />
                        </template>
                        <v-list-item-title>
                            {{ ['time', 'solar'].includes(item.timespan) ? t('startTime') : t('time') }}
                        </v-list-item-title>
                        <v-list-item-subtitle>{{ formatTimeValue(item.time) }}</v-list-item-subtitle>
                    </v-list-item>

                    <v-list-item v-if="item.timespan === 'time' && item.endTime" class="prepend-icon-spacing">
                        <template #prepend>
                            <v-icon color="red">mdi-clock-end</v-icon>
                        </template>
                        <v-list-item-title>{{ t('endTime') }}</v-list-item-title>
                        <v-list-item-subtitle>{{ formatTimeValue(item.endTime) }}</v-list-item-subtitle>
                    </v-list-item>

                    <v-list-item v-if="item.solarEventTimespanTime" class="prepend-icon-spacing">
                        <template #prepend>
                            <v-icon
                                :icon="!item.solarEventStart ? 'mdi-clock-start' : 'mdi-clock-end'"
                                :color="!item.solarEventStart ? 'green' : 'red'"
                            />
                        </template>
                        <v-list-item-title>
                            {{ !item.solarEventStart ? t('startTime') : t('endTime') }}
                        </v-list-item-title>
                        <v-list-item-subtitle>{{ formatTimeValue(item.solarEventTimespanTime) }}</v-list-item-subtitle>
                    </v-list-item>

                    <v-list-item v-if="item.minutesInterval" class="prepend-icon-spacing">
                        <template #prepend>
                            <v-icon>mdi-repeat</v-icon>
                        </template>
                        <v-list-item-title>{{ t('intervalMinutes') }}</v-list-item-title>
                        <v-list-item-subtitle>{{ item.minutesInterval }}</v-list-item-subtitle>
                    </v-list-item>

                    <v-list-item v-if="item.hourlyInterval" class="prepend-icon-spacing">
                        <template #prepend>
                            <v-icon>mdi-repeat</v-icon>
                        </template>
                        <v-list-item-title>{{ t('intervalHours') }}</v-list-item-title>
                        <v-list-item-subtitle>{{ item.hourlyInterval }}</v-list-item-subtitle>
                    </v-list-item>

                    <v-list-item v-if="Number(item.dailyInterval) > 1" class="prepend-icon-spacing">
                        <template #prepend>
                            <v-icon>mdi-repeat</v-icon>
                        </template>
                        <v-list-item-title>{{ t('intervalDays') }}</v-list-item-title>
                        <v-list-item-subtitle>{{ item.dailyInterval }}</v-list-item-subtitle>
                    </v-list-item>

                    <v-list-item v-if="item.startDate && Number(item.dailyInterval) > 1" class="prepend-icon-spacing">
                        <template #prepend>
                            <v-icon>mdi-calendar-start</v-icon>
                        </template>
                        <v-list-item-title>{{ t('startDate') }}</v-list-item-title>
                        <v-list-item-subtitle>{{ item.startDate }}</v-list-item-subtitle>
                    </v-list-item>

                    <v-list-item v-if="item.calculatedDurationPretty" class="prepend-icon-spacing">
                        <template #prepend>
                            <v-icon>mdi-timer-sand</v-icon>
                        </template>
                        <v-list-item-title>{{ t('duration') }}</v-list-item-title>
                        <v-list-item-subtitle>{{ item.calculatedDurationPretty }}</v-list-item-subtitle>
                    </v-list-item>

                    <v-divider v-if="(item.scheduleType === 'solar' && item.timespan !== false) || item.solarDays || item.timespan === 'solar'" />
                    <v-list-subheader v-if="item.solarEvent || item.solarEventEnd">{{ t('solar') }}</v-list-subheader>

                    <v-list-item v-if="item.solarEvent" class="prepend-icon-spacing">
                        <template #prepend>
                            <v-icon>mdi-weather-sunset</v-icon>
                        </template>
                        <v-list-item-title>{{ t('solarEvent') }}</v-list-item-title>
                        <v-list-item-subtitle>{{ mapSolarEvent(item.solarEvent) }}</v-list-item-subtitle>
                    </v-list-item>

                    <v-list-item v-if="item.offset" class="prepend-icon-spacing">
                        <template #prepend>
                            <v-icon>mdi-plus-minus</v-icon>
                        </template>
                        <v-list-item-title>{{ t('offset') }}</v-list-item-title>
                        <v-list-item-subtitle>{{ item.offset }}</v-list-item-subtitle>
                    </v-list-item>

                    <v-list-item v-if="item.timespan === 'solar' && item.solarEventEnd" class="prepend-icon-spacing">
                        <template #prepend>
                            <v-icon color="red">mdi-weather-sunset-down</v-icon>
                        </template>
                        <v-list-item-title>{{ t('endEvent') }}</v-list-item-title>
                        <v-list-item-subtitle>{{ mapSolarEvent(item.solarEventEnd) }}</v-list-item-subtitle>
                    </v-list-item>

                    <v-list-item v-if="item.timespan === 'solar' && item.offsetEnd" class="prepend-icon-spacing">
                        <template #prepend>
                            <v-icon>mdi-plus-minus</v-icon>
                        </template>
                        <v-list-item-title>{{ t('offset') }}</v-list-item-title>
                        <v-list-item-subtitle>{{ item.offsetEnd }}</v-list-item-subtitle>
                    </v-list-item>

                    <v-list-subheader v-if="item.scheduleType === 'cron'">
                        {{ t('cron') }}
                    </v-list-subheader>
                    <v-list-item v-if="item.scheduleType === 'cron'" lines="two" class="prepend-icon-spacing">
                        <template #prepend>
                            <v-icon>mdi-code-brackets</v-icon>
                        </template>
                        <v-list-item-title>{{ t('cronExpression') }}</v-list-item-title>
                        <v-list-item-subtitle>{{ item.startCronExpression }}</v-list-item-subtitle>
                    </v-list-item>

                    <v-divider />
                    <v-list-subheader>{{ t('next') }}</v-list-subheader>

                    <v-list-item
                        v-if="item.primaryTask?.nextDescription"
                        lines="two"
                        class="prepend-icon-spacing"
                        @click="$emit('request-status', item)"
                    >
                        <template #prepend>
                            <v-icon :color="item.timespan ? 'green' : ''">mdi-calendar-text</v-icon>
                        </template>
                        <v-list-item-title>{{ t('nextDescription') }}</v-list-item-title>
                        <v-list-item-subtitle>{{ item.primaryTask?.nextDescription }}</v-list-item-subtitle>
                    </v-list-item>

                    <v-list-group>
                        <template #activator="{ props: activatorProps }">
                            <v-list-item
                                v-bind="activatorProps"
                                class="prepend-icon-spacing no-padding-start"
                                lines="two"
                            >
                                <template #prepend>
                                    <v-icon :color="item.timespan ? 'green' : undefined">
                                        mdi-calendar-arrow-right
                                    </v-icon>
                                </template>
                                <v-list-item-title>{{ t('nextDate') }}</v-list-item-title>
                                <v-list-item-subtitle>{{ item.primaryTask?.nextLocal }}</v-list-item-subtitle>
                            </v-list-item>
                        </template>
                        <v-list-item
                            v-for="(date, index) in item.primaryTask?.nextDates"
                            :key="index"
                            class="no-padding-start"
                            lines="two"
                        >
                            <v-list-item-subtitle>
                                <strong>{{ index + 1 }}.&nbsp;&nbsp;</strong>{{ date }}
                            </v-list-item-subtitle>
                        </v-list-item>
                    </v-list-group>

                    <v-list-item v-if="item.endTask?.nextLocal" lines="two" class="prepend-icon-spacing">
                        <template #prepend>
                            <v-icon color="red">mdi-calendar-arrow-right</v-icon>
                        </template>
                        <v-list-item-title>{{ t('nextEndDate') }}</v-list-item-title>
                        <v-list-item-subtitle>{{ item.endTask?.nextLocal }}</v-list-item-subtitle>
                    </v-list-item>
                </v-list>
            </v-row>
        </v-card-text>
    </v-card>
</template>

<script>
import {
    buildScheduleOutputDisplay,
    calculateProgressColor,
    calculateProgressValue,
    formatTime,
    getChipColor,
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
    computed: {
        orderedDays () {
            if (!Array.isArray(this.item?.days)) return []
            if (['monthly', 'yearly'].includes(this.item?.period)) return this.item.days
            return sortDaysOfWeek(this.item.days, this.firstDayOfWeek)
        },
        orderedSolarDays () {
            if (!Array.isArray(this.item?.solarDays)) return []
            return sortDaysOfWeek(this.item.solarDays, this.firstDayOfWeek)
        },
        outputDisplay () {
            return buildScheduleOutputDisplay(this.item, this.customPayloads, this.t)
        }
    },
    methods: {
        chipColor (day) {
            return getChipColor(day)
        },
        formatTimeValue (time) {
            return formatTime(time, this.use24HourFormat)
        },
        mapSolarEvent (event) {
            const found = this.solarEvents.find(e => e.value === event)
            return found ? found.title : event
        },
        mapDayOfWeek (value) {
            const day = this.daysOfWeek.find(d => d.value === value)
            return day ? day.title : ''
        },
        mapMonth (value) {
            const month = this.months.find(m => m.value === value)
            return month ? month.title : ''
        },
        progressValue (item) {
            return calculateProgressValue(item, this.now)
        },
        progressColor (item) {
            return calculateProgressColor(item, this.now)
        }
    }
}
</script>
