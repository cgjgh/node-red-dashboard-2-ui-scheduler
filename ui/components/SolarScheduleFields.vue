<template>
    <v-row dense class="mb-3">
        <v-col cols="12" sm="7">
            <v-select
                :model-value="form.solarEvent"
                :items="solarEvents"
                :label="t('selectEvent')"
                variant="outlined"
                density="comfortable"
                required
                :rules="[rules.required]"
                @update:model-value="$emit('update-field', 'solarEvent', $event)"
            >
                <template #prepend-inner>
                    <v-icon color="amber-darken-2">mdi-weather-sunset</v-icon>
                </template>
            </v-select>
        </v-col>

        <v-col cols="12" sm="5">
            <NumberStepperField
                dataCy="solar-offset-input"
                :model-value="form.offset"
                :label="t('offsetMinutes')"
                :min="-120"
                :max="120"
                :step="5"
                prepend-inner-icon="mdi-plus-minus"
                :rules="[rules.requiredNumber]"
                :presets="[-30, -15, 0, 15, 30]"
                @update:model-value="$emit('update-field', 'offset', $event)"
            />
        </v-col>

        <v-col cols="12" class="mt-1">
            <DayOfWeekPicker
                :model-value="form.solarDays"
                :daysOfWeek="daysOfWeek"
                :label="t('selectDays')"
                :error="!form.solarDays || form.solarDays.length === 0"
                :t="t"
                @update:model-value="$emit('update-field', 'solarDays', $event)"
            />
        </v-col>
    </v-row>
</template>

<script>
import DayOfWeekPicker from './DayOfWeekPicker.vue'
import NumberStepperField from './NumberStepperField.vue'

export default {
    name: 'SolarScheduleFields',
    components: {
        DayOfWeekPicker,
        NumberStepperField
    },
    props: {
        form: {
            type: Object,
            required: true
        },
        solarEvents: {
            type: Array,
            default: () => []
        },
        offsetItems: {
            type: Array,
            default: () => []
        },
        daysOfWeek: {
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
    emits: ['update-field']
}
</script>
