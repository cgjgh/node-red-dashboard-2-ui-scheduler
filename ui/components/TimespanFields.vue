<template>
    <div
        v-if="((form.period === 'minutes' || form.period === 'hourly') || form.scheduleType === 'solar' || form.scheduleType === 'cron') && timespanMode !== 'disabled'"
        class="d-flex flex-column ga-3 mb-4"
    >
        <div v-if="timespanMode === 'optional' || form.scheduleType === 'solar'">
            <div class="text-caption text-medium-emphasis font-weight-medium mb-1">
                {{ t('timespan') }}
            </div>
            <v-btn-toggle
                data-cy="timespan-toggle"
                :model-value="form.timespan"
                :class="useTwoColTimespanGrid
                    ? ['scheduler-button', 'scheduler-toggle', 'scheduler-toggle--grid', 'scheduler-toggle--cols-2', 'w-100']
                    : ['scheduler-button', 'scheduler-toggle', 'w-100', 'd-flex']"
                mandatory
                divided
                variant="outlined"
                color="primary"
                density="comfortable"
                rounded="lg"
                @update:model-value="updateField('timespan', $event)"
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
                    prepend-icon="mdi-timer-sand-complete"
                    value="duration"
                >
                    {{ t('duration') }}
                </v-btn>
                <v-btn
                    v-if="form.scheduleType === 'solar'"
                    class="flex-grow-1"
                    prepend-icon="mdi-clock-time-four-outline"
                    value="time"
                >
                    {{ t('time') }}
                </v-btn>
                <v-btn
                    v-if="form.scheduleType === 'solar'"
                    class="flex-grow-1"
                    prepend-icon="mdi-weather-sunset"
                    value="solar"
                >
                    {{ t('solar') }}
                </v-btn>
            </v-btn-toggle>
        </div>

        <v-row v-if="form.timespan === 'duration'" dense>
            <v-col cols="12">
                <NumberStepperField
                    :model-value="form.duration"
                    :label="t('duration') + ' (' + t('minutes') + ')'"
                    :min="1"
                    :max="maxDuration"
                    :step="1"
                    prepend-inner-icon="mdi-timer-sand-complete"
                    :rules="[rules.required]"
                    :presets="durationPresets"
                    @update:model-value="updateField('duration', $event)"
                />
            </v-col>
        </v-row>

        <v-row v-if="form.timespan === 'time'" dense align="center">
            <v-col cols="12" sm="5">
                <v-radio-group
                    :model-value="form.solarEventStart"
                    inline
                    hide-details
                    @update:model-value="updateField('solarEventStart', $event)"
                >
                    <v-radio :label="t('start')" color="green-darken-1" :value="false" class="mr-3" />
                    <v-radio :label="t('end')" color="red-darken-1" :value="true" />
                </v-radio-group>
            </v-col>
            <v-col cols="12" sm="7">
                <v-text-field
                    v-if="uiProps.uiOptionNewTimePicker"
                    :model-value="formattedSolarTime"
                    :active="modalTime"
                    :focused="modalTime"
                    readonly
                    variant="outlined"
                    density="comfortable"
                    :rules="[rules.required]"
                    :label="t('time')"
                >
                    <template #prepend-inner>
                        <v-icon
                            :color="form.solarEventStart ? 'red-darken-1' : 'green-darken-1'"
                            :icon="form.solarEventStart ? 'mdi-clock-end' : 'mdi-clock-start'"
                        />
                    </template>
                    <v-dialog v-model="modalTime" activator="parent" width="auto">
                        <v-time-picker
                            v-if="modalTime"
                            :model-value="form.solarEventTimespanTime"
                            :format="uiProps.use24HourFormat ? '24hr' : 'ampm'"
                            :ampm-in-title="!uiProps.use24HourFormat"
                            @update:hour="onTimeHourUpdate($event)"
                            @update:model-value="updateField('solarEventTimespanTime', $event)"
                        />
                    </v-dialog>
                </v-text-field>
                <v-text-field
                    v-else
                    :model-value="form.solarEventTimespanTime"
                    :label="t('time')"
                    type="time"
                    variant="outlined"
                    density="comfortable"
                    :rules="[rules.required]"
                    @update:model-value="updateField('solarEventTimespanTime', $event)"
                >
                    <template #prepend-inner>
                        <v-icon
                            :color="form.solarEventStart ? 'red-darken-1' : 'green-darken-1'"
                            :icon="form.solarEventStart ? 'mdi-clock-end' : 'mdi-clock-start'"
                        />
                    </template>
                </v-text-field>
            </v-col>
        </v-row>

        <v-row v-if="form.timespan === 'solar'" dense>
            <v-col cols="12" sm="7">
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
            <v-col cols="12" sm="5">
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
    </div>
</template>

<script>
import { formatTime, getTimespanMode, updateTimeHour } from '../utils/schedule-helpers.mjs'

import NumberStepperField from './NumberStepperField.vue'

export default {
    name: 'TimespanFields',
    components: {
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
        durationItems: {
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
    emits: ['update-field'],
    data () {
        return {
            modalTime: false
        }
    },
    computed: {
        formattedSolarTime () {
            return formatTime(this.form.solarEventTimespanTime, this.uiProps.use24HourFormat)
        },
        timespanMode () {
            return getTimespanMode(this.uiProps)
        },
        maxDuration () {
            if (Array.isArray(this.durationItems) && this.durationItems.length > 0) {
                return this.durationItems[this.durationItems.length - 1]
            }
            return 1440
        },
        durationPresets () {
            return [5, 15, 30, 60].filter(v => v <= this.maxDuration)
        },
        useTwoColTimespanGrid () {
            return Boolean(this.$vuetify?.display?.xs) && this.form.scheduleType === 'solar' && this.timespanMode !== 'required'
        }
    },
    methods: {
        updateField (field, value) {
            this.$emit('update-field', field, value)
        },
        onTimeHourUpdate (hour) {
            const updated = updateTimeHour(this.form.solarEventTimespanTime, hour, Boolean(this.uiProps.use24HourFormat))
            this.updateField('solarEventTimespanTime', updated)
        }
    }
}
</script>
