<template>
    <div class="d-flex flex-column ga-3 mb-4">
        <div v-if="enabledPeriodCount > 1">
            <div class="text-caption text-medium-emphasis font-weight-medium mb-1">
                {{ t('period') }}
            </div>
            <v-btn-toggle
                :model-value="form.period"
                :class="periodToggleClass"
                mandatory
                divided
                variant="outlined"
                color="primary"
                density="comfortable"
                rounded="lg"
                @update:model-value="updateField('period', $event)"
            >
                <v-btn v-if="uiProps.uiOptionMinute" prepend-icon="mdi-timer-refresh-outline" value="minutes">
                    {{ t('minute') }}
                </v-btn>
                <v-btn v-if="uiProps.uiOptionHour" prepend-icon="mdi-timer-refresh" value="hourly">
                    {{ t('hour') }}
                </v-btn>
                <v-btn v-if="uiProps.uiOptionDay" prepend-icon="mdi-calendar-range" value="daily">
                    {{ t('day') }}
                </v-btn>
                <v-btn v-if="uiProps.uiOptionWeek" prepend-icon="mdi-calendar-weekend" value="weekly">
                    {{ t('week') }}
                </v-btn>
                <v-btn v-if="uiProps.uiOptionMonth" prepend-icon="mdi-calendar-month-outline" value="monthly">
                    {{ t('month') }}
                </v-btn>
                <v-btn v-if="uiProps.uiOptionYear" prepend-icon="mdi-calendar-today-outline" value="yearly">
                    {{ t('year') }}
                </v-btn>
            </v-btn-toggle>
        </div>

        <v-row dense>
            <v-col v-if="form.period === 'daily'" cols="12" :sm="Number(form.dailyInterval || 1) > 1 ? 6 : 12">
                <v-select
                    data-cy="daily-interval-select"
                    :model-value="form.dailyInterval || 1"
                    :items="dayIntervals"
                    :label="t('intervalDays')"
                    variant="outlined"
                    density="comfortable"
                    @update:model-value="updateField('dailyInterval', $event)"
                >
                    <template #prepend-inner>
                        <v-icon>mdi-repeat</v-icon>
                    </template>
                </v-select>
            </v-col>

            <v-col v-if="form.period === 'daily' && Number(form.dailyInterval || 1) > 1" cols="12" sm="6">
                <v-text-field
                    data-cy="start-date-input"
                    :model-value="form.startDate"
                    :label="t('startDate')"
                    type="date"
                    variant="outlined"
                    density="comfortable"
                    @update:model-value="updateField('startDate', $event)"
                >
                    <template #prepend-inner>
                        <v-icon>mdi-calendar-start</v-icon>
                    </template>
                </v-text-field>
            </v-col>

            <v-col v-if="form.period === 'daily' && Number(form.dailyInterval || 1) === 1" cols="12" class="mb-2">
                <DayOfWeekPicker
                    :model-value="form.dailyDays"
                    :daysOfWeek="daysOfWeek"
                    :label="t('selectDays')"
                    :error="!form.dailyDays || form.dailyDays.length === 0"
                    :t="t"
                    @update:model-value="updateField('dailyDays', $event)"
                />
            </v-col>

            <v-col v-if="form.period === 'weekly'" cols="12" class="mb-2">
                <DayOfWeekPicker
                    :model-value="form.weeklyDays"
                    :daysOfWeek="daysOfWeek"
                    :label="t('selectDays')"
                    :error="!form.weeklyDays || form.weeklyDays.length === 0"
                    :t="t"
                    @update:model-value="updateField('weeklyDays', $event)"
                />
            </v-col>

            <v-col v-if="form.period === 'monthly'" cols="12">
                <v-select
                    :model-value="form.monthlyDays"
                    :items="localizedDaysOfMonth"
                    :label="t('selectDays')"
                    multiple
                    chips
                    required
                    variant="outlined"
                    density="comfortable"
                    :rules="[rules.required]"
                    @update:model-value="updateField('monthlyDays', $event)"
                >
                    <template #prepend-inner>
                        <v-icon>mdi-calendar-month-outline</v-icon>
                    </template>
                    <template #chip="{ item }">
                        <v-chip color="primary" variant="tonal" density="comfortable" label>
                            <span>{{ item.title }}</span>
                        </v-chip>
                    </template>
                </v-select>
            </v-col>

            <v-col v-if="form.period === 'yearly'" cols="12" sm="6">
                <v-select
                    :model-value="form.yearlyMonth"
                    :items="months"
                    :label="t('selectMonth')"
                    required
                    variant="outlined"
                    density="comfortable"
                    :rules="[rules.required]"
                    @update:model-value="updateField('yearlyMonth', $event)"
                >
                    <template #prepend-inner>
                        <v-icon>mdi-calendar-month-outline</v-icon>
                    </template>
                </v-select>
            </v-col>

            <v-col v-if="form.period === 'yearly'" cols="12" sm="6">
                <v-select
                    :model-value="form.yearlyDay"
                    :items="localizedDaysOfMonth"
                    :label="t('selectDay')"
                    required
                    variant="outlined"
                    density="comfortable"
                    :rules="[rules.required]"
                    @update:model-value="updateField('yearlyDay', $event)"
                >
                    <template #prepend-inner>
                        <v-icon>mdi-calendar-today-outline</v-icon>
                    </template>
                    <template #chip="{ item }">
                        <v-chip color="primary" variant="tonal" density="comfortable" label>
                            <span>{{ item.title }}</span>
                        </v-chip>
                    </template>
                </v-select>
            </v-col>

            <v-col v-if="form.period === 'minutes'" cols="12">
                <v-select
                    :model-value="form.minutesInterval"
                    :items="minuteIntervals"
                    :label="t('intervalMinutes')"
                    variant="outlined"
                    density="comfortable"
                    :rules="[rules.required]"
                    @update:model-value="updateField('minutesInterval', $event)"
                >
                    <template #prepend-inner>
                        <v-icon>mdi-repeat</v-icon>
                    </template>
                </v-select>
            </v-col>

            <v-col v-if="form.period === 'hourly'" cols="12">
                <v-select
                    :model-value="form.hourlyInterval"
                    :items="hourIntervals"
                    :label="t('intervalHours')"
                    variant="outlined"
                    density="comfortable"
                    :rules="[rules.required]"
                    @update:model-value="updateField('hourlyInterval', $event)"
                >
                    <template #prepend-inner>
                        <v-icon>mdi-repeat</v-icon>
                    </template>
                </v-select>
            </v-col>

            <v-col
                v-if="form.period !== 'minutes' && form.period !== 'hourly'"
                cols="12"
                :sm="form.timespan === 'time' ? 6 : 12"
            >
                <v-text-field
                    v-if="uiProps.uiOptionNewTimePicker"
                    :model-value="formattedTime"
                    :active="modalTime"
                    :focused="modalTime"
                    readonly
                    variant="outlined"
                    density="comfortable"
                    :rules="[rules.required]"
                    :label="['time', 'solar'].includes(form.timespan) ? t('startTime') : t('time')"
                >
                    <template #prepend-inner>
                        <v-icon
                            :color="['time', 'solar'].includes(form.timespan) ? 'green-darken-1' : undefined"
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
                    variant="outlined"
                    density="comfortable"
                    :rules="[rules.required]"
                    @update:model-value="updateField('time', $event)"
                >
                    <template #prepend-inner>
                        <v-icon
                            :color="['time', 'solar'].includes(form.timespan) ? 'green-darken-1' : undefined"
                            :icon="['time', 'solar'].includes(form.timespan) ? 'mdi-clock-start' : 'mdi-clock-time-four-outline'"
                        />
                    </template>
                </v-text-field>
            </v-col>

            <v-col
                v-if="form.timespan === 'time' && form.period !== 'minutes' && form.period !== 'hourly'"
                cols="12"
                sm="6"
            >
                <v-text-field
                    v-if="uiProps.uiOptionNewTimePicker"
                    :model-value="formattedEndTime"
                    :active="modalEndTime"
                    :focused="modalEndTime"
                    :label="t('endTime')"
                    readonly
                    variant="outlined"
                    density="comfortable"
                    :rules="[rules.required]"
                >
                    <template #prepend-inner>
                        <v-icon color="red-darken-1" icon="mdi-clock-end" />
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
                    variant="outlined"
                    density="comfortable"
                    :rules="[rules.required]"
                    @update:model-value="updateField('endTime', $event)"
                >
                    <template #prepend-inner>
                        <v-icon color="red-darken-1" icon="mdi-clock-end" />
                    </template>
                </v-text-field>
            </v-col>

            <v-col
                v-if="form.timespan === 'solar' && form.period !== 'minutes' && form.period !== 'hourly'"
                cols="12"
                sm="7"
            >
                <v-select
                    :model-value="form.solarEventEnd"
                    :items="solarEvents"
                    :label="t('endEvent')"
                    required
                    variant="outlined"
                    density="comfortable"
                    :rules="[rules.required]"
                    @update:model-value="updateField('solarEventEnd', $event)"
                >
                    <template #prepend-inner>
                        <v-icon color="red-darken-1">mdi-weather-sunset-down</v-icon>
                    </template>
                </v-select>
            </v-col>

            <v-col
                v-if="form.timespan === 'solar' && form.period !== 'minutes' && form.period !== 'hourly'"
                cols="12"
                sm="5"
            >
                <NumberStepperField
                    :model-value="form.offsetEnd"
                    :label="t('offsetMinutes')"
                    :min="-120"
                    :max="120"
                    :step="5"
                    prepend-inner-icon="mdi-plus-minus"
                    :rules="[rules.requiredNumber]"
                    :presets="[-30, -15, 0, 15, 30]"
                    @update:model-value="updateField('offsetEnd', $event)"
                />
            </v-col>
        </v-row>

        <div
            v-if="form.period !== 'minutes' && form.period !== 'hourly' && timespanMode !== 'disabled' && (timespanMode === 'optional' || uiProps.uiOptionSolar)"
        >
            <div class="text-caption text-medium-emphasis font-weight-medium mb-1">
                {{ t('timespan') }}
            </div>
            <v-btn-toggle
                :model-value="form.timespan"
                class="scheduler-button scheduler-toggle w-100 d-flex"
                mandatory
                divided
                variant="outlined"
                color="primary"
                density="comfortable"
                rounded="lg"
                @update:model-value="onTimespanUpdate"
            >
                <v-btn
                    v-if="timespanMode !== 'required'"
                    class="flex-grow-1"
                    prepend-icon="mdi-circle-off-outline"
                    :value="false"
                >
                    {{ t('none') }}
                </v-btn>
                <v-btn
                    class="flex-grow-1"
                    prepend-icon="mdi-clock-end"
                    value="time"
                >
                    {{ t('endTime') }}
                </v-btn>
                <v-btn
                    v-if="uiProps.uiOptionSolar"
                    class="flex-grow-1"
                    prepend-icon="mdi-weather-sunset"
                    value="solar"
                >
                    {{ t('solar') }}
                </v-btn>
            </v-btn-toggle>
        </div>
    </div>
</template>

<script>
import { formatTime, generateNumberArray, getTimespanMode, updateTimeHour } from '../utils/schedule-helpers.mjs'

import DayOfWeekPicker from './DayOfWeekPicker.vue'
import NumberStepperField from './NumberStepperField.vue'

export default {
    name: 'TimeScheduleFields',
    components: {
        DayOfWeekPicker,
        NumberStepperField
    },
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
        },
        enabledPeriodCount () {
            return [
                this.uiProps.uiOptionMinute,
                this.uiProps.uiOptionHour,
                this.uiProps.uiOptionDay,
                this.uiProps.uiOptionWeek,
                this.uiProps.uiOptionMonth,
                this.uiProps.uiOptionYear
            ].filter(Boolean).length
        },
        periodToggleClass () {
            if (this.enabledPeriodCount <= 3) {
                return ['scheduler-button', 'scheduler-toggle', 'w-100', 'd-flex']
            }
            if (this.enabledPeriodCount === 4) {
                return ['scheduler-button', 'scheduler-toggle', 'scheduler-toggle--grid', 'scheduler-toggle--cols-2', 'w-100']
            }
            return ['scheduler-button', 'scheduler-toggle', 'scheduler-toggle--grid', 'scheduler-toggle--cols-3', 'w-100']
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
        }
    }
}
</script>
