<template>
    <div class="d-flex flex-column ga-3">
        <div>
            <div class="text-caption text-medium-emphasis font-weight-medium mb-1">
                {{ t('output') }}
            </div>
            <v-btn-toggle
                :model-value="form.payloadType"
                class="scheduler-button scheduler-toggle w-100 d-flex"
                mandatory
                divided
                variant="outlined"
                density="comfortable"
                rounded="lg"
                @update:model-value="updateField('payloadType', $event)"
            >
                <v-btn
                    v-if="!isTimespan"
                    class="flex-grow-1"
                    prepend-icon="mdi-close-circle-outline"
                    :value="false"
                    color="red-darken-1"
                >
                    {{ t('false') }}
                </v-btn>
                <v-btn
                    v-if="!isTimespan"
                    class="flex-grow-1"
                    prepend-icon="mdi-check-circle-outline"
                    :value="true"
                    color="green-darken-1"
                >
                    {{ t('true') }}
                </v-btn>
                <v-btn
                    v-if="isTimespan"
                    class="flex-grow-1"
                    prepend-icon="mdi-check-circle-outline"
                    value="true_false"
                    color="green-darken-1"
                >
                    {{ t('trueFalse') }}
                </v-btn>
                <v-btn
                    v-if="uiProps.uiOptionCustomOutput"
                    class="flex-grow-1"
                    prepend-icon="mdi-code-braces"
                    value="custom"
                    color="primary"
                >
                    {{ t('custom') }}
                </v-btn>
            </v-btn-toggle>
        </div>

        <v-row v-if="form.payloadType === 'custom'" dense>
            <v-col cols="12" :sm="isTimespan ? 6 : 12">
                <v-select
                    :model-value="form.customPayloadStart?.id ?? form.customPayloadStart"
                    :items="customPayloads"
                    :item-title="payloadTitle"
                    item-value="id"
                    :label="isTimespan ? (form.timespan !== 'time' ? t('customOutputStart') : (form.solarEventStart && form.scheduleType === 'solar' ? t('customOutputSolarEvent') : t('customOutputStart'))) : t('customOutput')"
                    no-data-text="No custom payloads defined"
                    variant="outlined"
                    density="comfortable"
                    :rules="[rules.required]"
                    @update:model-value="updateField('customPayloadStart', $event)"
                >
                    <template #prepend-inner>
                        <v-icon
                            v-if="isTimespan && form.scheduleType === 'solar' && form.timespan === 'time'"
                            color="green-darken-1"
                            :icon="form.solarEventStart ? 'mdi-weather-sunset' : 'mdi-clock'"
                        />
                        <v-icon
                            :color="isTimespan ? 'green-darken-1' : undefined"
                            :icon="isTimespan ? 'mdi-arrow-expand-right' : 'mdi-arrow-right-thin'"
                        />
                    </template>
                </v-select>
            </v-col>

            <v-col v-if="isTimespan" cols="12" sm="6">
                <v-select
                    :model-value="form.customPayloadEnd?.id ?? form.customPayloadEnd"
                    :items="customPayloads"
                    :item-title="payloadTitle"
                    item-value="id"
                    :label="isTimespan && form.timespan !== 'time' ? t('customOutputEnd') : (!form.solarEventStart && form.scheduleType === 'solar' ? t('customOutputSolarEvent') : t('customOutputEnd'))"
                    no-data-text="No custom payloads defined"
                    variant="outlined"
                    density="comfortable"
                    :rules="[rules.required]"
                    @update:model-value="updateField('customPayloadEnd', $event)"
                >
                    <template #prepend-inner>
                        <v-icon
                            v-if="isTimespan && form.scheduleType === 'solar' && form.timespan === 'time'"
                            color="red-darken-1"
                            :icon="!form.solarEventStart ? 'mdi-weather-sunset' : 'mdi-clock'"
                        />
                        <v-icon color="red-darken-1" icon="mdi-arrow-collapse-right" />
                    </template>
                </v-select>
            </v-col>
        </v-row>
    </div>
</template>

<script>
import { getCustomPayloadTitle } from '../utils/schedule-helpers.mjs'

export default {
    name: 'OutputPayloadFields',
    props: {
        form: {
            type: Object,
            required: true
        },
        uiProps: {
            type: Object,
            default: () => ({})
        },
        isTimespan: {
            type: Boolean,
            default: false
        },
        customPayloads: {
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
        updateField (field, value) {
            this.$emit('update-field', field, value)
        },
        payloadTitle (item) {
            return getCustomPayloadTitle(item)
        }
    }
}
</script>
