<template>
    <v-row no-gutters class="mt-6">
        <v-col cols="12" class="d-flex justify-center">
            <v-label>{{ t('event') }}</v-label>
        </v-col>
        <v-col cols="12" class="d-flex justify-center">
            <v-select
                :model-value="form.solarEvent"
                :items="solarEvents"
                :label="t('selectEvent')"
                required
                :rules="[rules.required]"
                @update:model-value="$emit('update-field', 'solarEvent', $event)"
            >
                <template #prepend-inner>
                    <v-icon>mdi-weather-sunset</v-icon>
                </template>
            </v-select>
        </v-col>
        <v-col cols="12" class="d-flex justify-center">
            <v-select
                :model-value="form.offset"
                :items="offsetItems"
                :label="t('offsetMinutes')"
                :rules="[rules.requiredNumber]"
                @update:model-value="$emit('update-field', 'offset', $event)"
            >
                <template #prepend-inner>
                    <v-icon>mdi-plus-minus</v-icon>
                </template>
            </v-select>
        </v-col>
        <v-col cols="12" class="d-flex justify-center">
            <v-expansion-panels
                :model-value="form.solarShowMore"
                class="my-4"
                variant="popout"
                @update:model-value="$emit('update-field', 'solarShowMore', $event)"
            >
                <v-expansion-panel :title="t('moreOptions')" value="moreOptions">
                    <v-expansion-panel-text>
                        <v-select
                            :model-value="form.solarDays"
                            :items="daysOfWeek"
                            :label="t('selectDays')"
                            multiple
                            required
                            chips
                            :rules="[rules.required]"
                            @update:model-value="$emit('update-field', 'solarDays', $event)"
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
                    </v-expansion-panel-text>
                </v-expansion-panel>
            </v-expansion-panels>
        </v-col>
    </v-row>
</template>

<script>
import { getChipColor } from '../utils/schedule-helpers.mjs'

export default {
    name: 'SolarScheduleFields',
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
    emits: ['update-field'],
    methods: {
        chipColor (day) {
            return getChipColor(day)
        }
    }
}
</script>
