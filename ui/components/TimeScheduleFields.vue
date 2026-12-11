<template>
    <v-row justify="center" class="mb-5">
        <v-row
            v-if="[uiProps.uiOptionMinute, uiProps.uiOptionHour, uiProps.uiOptionDay, uiProps.uiOptionWeek, uiProps.uiOptionMonth, uiProps.uiOptionYear].filter(Boolean).length > 1"
            no-gutters
        >
            <v-col cols="12" class="d-flex justify-center">
                <v-label>{{ t('period') }}</v-label>
            </v-col>
            <v-col cols="12" class="mx-auto">
                <v-btn-toggle
                    :model-value="form.period"
                    class="scheduler-button d-flex flex-wrap"
                    style="min-height: fit-content"
                    :label="t('period')"
                    mandatory
                    border="sm"
                    rounded="xl"
                    @update:model-value="updateField('period', $event)"
                >
                    <v-row v-if="uiProps.uiOptionMinute || uiProps.uiOptionHour || uiProps.uiOptionDay" no-gutters>
                        <v-col v-if="uiProps.uiOptionMinute">
                            <v-btn prepend-icon="mdi-timer-refresh-outline" value="minutes" min-width="100%">
                                {{ t('minute') }}
                            </v-btn>
                        </v-col>
                        <v-col v-if="uiProps.uiOptionHour">
                            <v-btn prepend-icon="mdi-timer-refresh" value="hourly" min-width="100%">
                                {{ t('hour') }}
                            </v-btn>
                        </v-col>
                        <v-col v-if="uiProps.uiOptionDay">
                            <v-btn prepend-icon="mdi-calendar-range" value="daily" min-width="100%">
                                {{ t('day') }}
                            </v-btn>
                        </v-col>
                    </v-row>
                    <v-row v-if="uiProps.uiOptionWeek || uiProps.uiOptionMonth || uiProps.uiOptionYear" no-gutters>
                        <v-col v-if="uiProps.uiOptionWeek">
                            <v-btn prepend-icon="mdi-calendar-weekend" value="weekly" min-width="100%">
                                {{ t('week') }}
                            </v-btn>
                        </v-col>
                        <v-col v-if="uiProps.uiOptionMonth">
                            <v-btn prepend-icon="mdi-calendar-month-outline" value="monthly" min-width="100%">
                                {{ t('month') }}
                            </v-btn>
                        </v-col>
                        <v-col v-if="uiProps.uiOptionYear">
                            <v-btn prepend-icon="mdi-calendar-today-outline" value="yearly" min-width="100%">
                                {{ t('year') }}
                            </v-btn>
                        </v-col>
                    </v-row>
                </v-btn-toggle>
            </v-col>
        </v-row>

        <v-row justify="center">
            <v-col v-if="form.period === 'daily'" cols="12" class="d-flex justify-center">
                <v-select
                    data-cy="daily-interval-select"
                    :model-value="form.dailyInterval || 1"
                    :items="dayIntervals"
                    :label="t('intervalDays')"
                    @update:model-value="updateField('dailyInterval', $event)"
                >
                    <template #prepend-inner>
                        <v-icon>mdi-repeat</v-icon>
                    </template>
                </v-select>
            </v-col>

            <v-col v-if="form.period === 'daily' && Number(form.dailyInterval || 1) > 1" cols="12" class="d-flex justify-center">
                <v-text-field
                    data-cy="start-date-input"
                    :model-value="form.startDate"
                    :label="t('startDate')"
                    type="date"
                    @update:model-value="updateField('startDate', $event)"
                >
                    <template #prepend-inner>
                        <v-icon>mdi-calendar-start</v-icon>
                    </template>
                </v-text-field>
            </v-col>

            <v-col v-if="form.period === 'daily' && Number(form.dailyInterval || 1) === 1" cols="12" class="d-flex justify-center">
                <v-select
                    :model-value="form.dailyDays"
                    :items="daysOfWeek"
                    :label="t('selectDays')"
                    multiple
                    required
                    chips
                    :rules="[rules.required]"
                    @update:model-value="updateField('dailyDays', $event)"
                >
                    <template #prepend-inner>
                        <v-icon>mdi-calendar-range</v-icon>
                    </template>
                    <template #chip="{ item }">
                        <v-chip :color="chipColor(item.value)" density="comfortable">
                            <span>{{ item.title }}</span>
                        </v-chip>
                    </template>
                </v-select>
            </v-col>

            <v-col v-if="form.period === 'weekly'" cols="12" class="d-flex justify-center">
                <v-select
                    :model-value="form.weeklyDays"
                    :items="daysOfWeek"
                    :label="t('selectDays')"
                    multiple
                    required
                    chips
                    :rules="[rules.required]"
                    @update:model-value="updateField('weeklyDays', $event)"
                >
                    <template #prepend-inner>
                        <v-icon>mdi-calendar-weekend</v-icon>
                    </template>
                    <template #chip="{ item }">
                        <v-chip :color="chipColor(item.value)" density="comfortable">
                            <span>{{ item.title }}</span>
                        </v-chip>
                    </template>
                </v-select>
            </v-col>

            <v-col v-if="form.period === 'monthly'" cols="12" class="d-flex justify-center">
                <v-select
                    :model-value="form.monthlyDays"
                    :items="localizedDaysOfMonth"
                    :label="t('selectDays')"
                    multiple
                    chips
                    required
                    :rules="[rules.required]"
                    @update:model-value="updateField('monthlyDays', $event)"
                >
                    <template #prepend-inner>
                        <v-icon>mdi-calendar-month-outline</v-icon>
                    </template>
                    <template #chip="{ item }">
                        <v-chip :color="chipColor(item.value)" density="comfortable">
                            <span>{{ item.title }}</span>
                        </v-chip>
                    </template>
                </v-select>
            </v-col>

            <v-col v-if="form.period === 'yearly'" cols="12" class="d-flex justify-center">
                <v-select
                    :model-value="form.yearlyMonth"
                    :items="months"
                    :label="t('selectMonth')"
                    required
                    :rules="[rules.required]"
                    @update:model-value="updateField('yearlyMonth', $event)"
                >
                    <template #prepend-inner>
                        <v-icon>mdi-calendar-month-outline</v-icon>
                    </template>
                </v-select>
            </v-col>

            <v-col v-if="form.period === 'yearly'" cols="12" class="d-flex justify-center">
                <v-select
                    :model-value="form.yearlyDay"
                    :items="localizedDaysOfMonth"
                    :label="t('selectDay')"
                    required
                    :rules="[rules.required]"
                    @update:model-value="updateField('yearlyDay', $event)"
                >
                    <template #prepend-inner>
                        <v-icon>mdi-calendar-today-outline</v-icon>
                    </template>
                    <template #chip="{ item }">
                        <v-chip color="blue" density="comfortable">
                            <span>{{ item.title }}</span>
                        </v-chip>
                    </template>
                </v-select>
            </v-col>

            <v-col v-if="form.period === 'minutes'" cols="12" class="d-flex justify-center">
                <v-select
                    :model-value="form.minutesInterval"
                    :items="minuteIntervals"
                    :label="t('intervalMinutes')"
                    :rules="[rules.required]"
                    @update:model-value="updateField('minutesInterval', $event)"
                >
                    <template #prepend-inner>
                        <v-icon>mdi-repeat</v-icon>
                    </template>
                </v-select>
            </v-col>

            <v-col v-if="form.period === 'hourly'" cols="12" class="d-flex justify-center">
                <v-select
                    :model-value="form.hourlyInterval"
                    :items="hourIntervals"
                    :label="t('intervalHours')"
                    :rules="[rules.required]"
                    @update:model-value="updateField('hourlyInterval', $event)"
                >
                    <template #prepend-inner>
                        <v-icon>mdi-repeat</v-icon>
                    </template>
                </v-select>
            </v-col>

            <v-col v-if="form.period !== 'minutes' && form.period !== 'hourly'" cols="12" class="d-flex justify-center">
                <v-text-field
                    v-if="uiProps.uiOptionNewTimePicker"
                    :model-value="formattedTime"
                    :active="modalTime"
                    :focused="modalTime"
                    readonly
                    :rules="[rules.required]"
                    :label="['time', 'solar'].includes(form.timespan) ? t('startTime') : t('time')"
                >
                    <template #prepend-inner>
                        <v-icon
                            :color="['time', 'solar'].includes(form.timespan) ? 'green' : undefined"
                            :icon="['time', 'solar'].includes(form.timespan) ? 'mdi-clock-start' : 'mdi-clock-time-four-outline'"
                        />
                    </template>
                    <v-dialog v-model="modalTime" activator="parent" width="auto">
                        <v-time-picker
                            v-if="modalTime"
                            :model-value="form.time"
                            :format="uiProps.use24HourFormat ? '24hr' : 'ampm'"
                            :ampm-in-title="!uiProps.use24HourFormat"
                            @update:hour="onTimeHourUpdate('time', $event)"
                            @update:model-value="updateField('time', $event)"
                        />
                    </v-dialog>
                </v-text-field>
                <v-text-field
                    v-else
                    :model-value="form.time"
                    :label="['time', 'solar'].includes(form.timespan) ? t('startTime') : t('time')"
                    type="time"
                    :rules="[rules.required]"
                    @update:model-value="updateField('time', $event)"
                >
                    <template #prepend-inner>
                        <v-icon
                            :color="['time', 'solar'].includes(form.timespan) ? 'green' : undefined"
                            :icon="['time', 'solar'].includes(form.timespan) ? 'mdi-clock-start' : 'mdi-clock-time-four-outline'"
                        />
                    </template>
                </v-text-field>
            </v-col>

            <v-col
                v-if="form.timespan === 'time' && form.period !== 'minutes' && form.period !== 'hourly'"
                cols="12"
                class="d-flex justify-center"
            >
                <v-text-field
                    v-if="uiProps.uiOptionNewTimePicker"
                    :model-value="formattedEndTime"
                    :active="modalEndTime"
                    :focused="modalEndTime"
                    :label="t('endTime')"
                    readonly
                    :rules="[rules.required]"
                >
                    <template #prepend-inner>
                        <v-icon color="red" icon="mdi-clock-end" />
                    </template>
                    <v-dialog v-model="modalEndTime" activator="parent" width="auto">
                        <v-time-picker
                            v-if="modalEndTime"
                            :model-value="form.endTime"
                            :format="uiProps.use24HourFormat ? '24hr' : 'ampm'"
                            :ampm-in-title="!uiProps.use24HourFormat"
                            @update:hour="onTimeHourUpdate('endTime', $event)"
                            @update:model-value="updateField('endTime', $event)"
                        />
                    </v-dialog>
                </v-text-field>
                <v-text-field
                    v-else
                    :model-value="form.endTime"
                    :label="t('endTime')"
                    type="time"
                    :rules="[rules.required]"
                    @update:model-value="updateField('endTime', $event)"
                >
                    <template #prepend-inner>
                        <v-icon color="red" icon="mdi-clock-end" />
                    </template>
                </v-text-field>
            </v-col>

            <v-col
                v-if="form.timespan === 'solar' && form.period !== 'minutes' && form.period !== 'hourly'"
                cols="12"
                class="d-flex justify-center"
            >
                <v-select
                    :model-value="form.solarEventEnd"
                    :items="solarEvents"
                    :label="t('endEvent')"
                    required
                    :rules="[rules.required]"
                    @update:model-value="updateField('solarEventEnd', $event)"
                >
                    <template #prepend-inner>
                        <v-icon color="red">mdi-weather-sunset-down</v-icon>
                    </template>
                </v-select>
            </v-col>

            <v-col
                v-if="form.timespan === 'solar' && form.period !== 'minutes' && form.period !== 'hourly'"
                cols="12"
                class="d-flex justify-center"
            >
                <v-select
                    :model-value="form.offsetEnd"
                    :items="offsetItems"
                    :label="t('offsetMinutes')"
                    :rules="[rules.requiredNumber]"
                    @update:model-value="updateField('offsetEnd', $event)"
                >
                    <template #prepend-inner>
                        <v-icon>mdi-plus-minus</v-icon>
                    </template>
                </v-select>
            </v-col>
        </v-row>

        <v-row v-if="form.period !== 'minutes' && form.period !== 'hourly' && timespanMode !== 'disabled' && (timespanMode === 'optional' || uiProps.uiOptionSolar)" justify="center" no-gutters>
            <v-col cols="12" class="d-flex justify-center">
                <v-label>{{ t('timespan') }}</v-label>
            </v-col>
            <v-col cols="12" class="d-flex justify-center">
                <v-btn-toggle
                    :model-value="form.timespan"
                    class="scheduler-button"
                    mandatory
                    divided
                    variant="elevated"
                    border="sm"
                    rounded="xl"
                    @update:model-value="onTimespanUpdate"
                >
                    <v-btn v-if="timespanMode !== 'required'" prepend-icon="mdi-circle-off-outline" :value="false">
                        {{ t('none') }}
                    </v-btn>
                    <v-btn prepend-icon="mdi-clock-end" value="time">
                        {{ t('endTime') }}
                    </v-btn>
                    <v-btn v-if="uiProps.uiOptionSolar" prepend-icon="mdi-weather-sunset" value="solar">
                        {{ t('solar') }}
                    </v-btn>
                </v-btn-toggle>
            </v-col>
        </v-row>
    </v-row>
</template>

<script>
import { formatTime, generateNumberArray, getChipColor, getTimespanMode, updateTimeHour } from '../utils/schedule-helpers.mjs'

export default {
    name: 'TimeScheduleFields',
    props: {
        form: {
            type: Object,
            required: true
        },
        uiProps: {
            type: Object,
            default: () => ({})
        },
        daysOfWeek: {
            type: Array,
            default: () => []
        },
        months: {
            type: Array,
            default: () => []
        },
        localizedDaysOfMonth: {
            type: Array,
            default: () => []
        },
        solarEvents: {
            type: Array,
            default: () => []
        },
        offsetItems: {
            type: Array,
            default: () => []
        },
        rules: {
            type: Object,
            required: true
        },
        t: {
            type: Function,
            required: true
        }
    },
    emits: ['update-field', 'timespan-change'],
    data () {
        return {
            modalTime: false,
            modalEndTime: false
        }
    },
    computed: {
        minuteIntervals () {
            return generateNumberArray(1, 59)
        },
        hourIntervals () {
            return generateNumberArray(1, 23)
        },
        dayIntervals () {
            return generateNumberArray(1, 31)
        },
        formattedTime () {
            return formatTime(this.form.time, this.uiProps.use24HourFormat)
        },
        formattedEndTime () {
            return formatTime(this.form.endTime, this.uiProps.use24HourFormat)
        },
        timespanMode () {
            return getTimespanMode(this.uiProps)
        }
    },
    methods: {
        updateField (field, value) {
            this.$emit('update-field', field, value)
        },
        onTimeHourUpdate (field, hour) {
            const updated = updateTimeHour(this.form[field], hour, Boolean(this.uiProps.use24HourFormat))
            this.updateField(field, updated)
        },
        onTimespanUpdate (value) {
            this.$emit('update-field', 'timespan', value)
            this.$emit('timespan-change', value)
        },
        chipColor (day) {
            return getChipColor(day)
        }
    }
}
</script>
