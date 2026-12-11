<!-- eslint-disable vue/valid-v-slot -->
<template>
    <v-data-table
        data-cy="schedule-table"
        :expanded="expanded"
        :headers="headers"
        :items="items"
        hide-default-footer
        density="compact"
        :show-expand="!$vuetify.display.xs"
        item-value="name"
        :items-per-page="-1"
        :row-props="getRowProps"
        @update:expanded="$emit('update:expanded', $event)"
        @click:row="(event, row) => $emit('row-click', event, row)"
    >
        <template #item.rowNumber="{ item }">
            <v-badge v-if="item.invalid" color="error">
                <template #badge>
                    <v-icon size="small">mdi-alert</v-icon>
                </template>
                <v-chip
                    :color="item.active === undefined ? 'gray' : (item.active ? 'green' : 'red')"
                    density="compact"
                >
                    {{ item.rowNumber }}
                </v-chip>
            </v-badge>
            <v-chip
                v-else
                :color="item.active === undefined ? 'gray' : (item.active ? 'green' : 'red')"
                density="compact"
            >
                {{ item.rowNumber }}
            </v-chip>
        </template>

        <template #item.name="{ item }">
            <v-badge v-if="item.invalid" color="error">
                <template #badge>
                    <v-icon size="small">mdi-alert</v-icon>
                </template>
                <v-chip :color="item.active ? 'green' : 'red'">
                    {{ item.name }}
                </v-chip>
            </v-badge>

            <v-chip v-else :color="item.active === undefined ? 'gray' : (item.active ? 'green' : 'red')">
                {{ item.name }}
            </v-chip>
        </template>

        <template #item.description="{ item }">
            <span
                v-if="getOverviewDisplay(item).mode === 'text'"
                data-cy="schedule-row-description"
            >{{ getOverviewDisplay(item).text }}</span>
            <span
                v-else
                data-cy="schedule-row-description"
                class="d-inline-flex align-center flex-wrap ga-1"
            >
                <v-tooltip
                    v-if="getOverviewDisplay(item).startSolar"
                    :text="getOverviewDisplay(item).startTooltip"
                    location="top"
                >
                    <template #activator="{ props: tipProps }">
                        <span v-bind="tipProps" class="d-inline-flex align-center">
                            <v-icon size="small" color="amber-darken-2" class="mr-1" data-cy="solar-time-icon">mdi-weather-sunny</v-icon>
                            {{ getOverviewDisplay(item).startText }}
                        </span>
                    </template>
                </v-tooltip>
                <span v-else>{{ getOverviewDisplay(item).startText }}</span>

                <template v-if="getOverviewDisplay(item).endText">
                    <span class="mx-1">–</span>
                    <v-tooltip
                        v-if="getOverviewDisplay(item).endSolar"
                        :text="getOverviewDisplay(item).endTooltip"
                        location="top"
                    >
                        <template #activator="{ props: tipProps }">
                            <span v-bind="tipProps" class="d-inline-flex align-center">
                                <v-icon size="small" color="amber-darken-2" class="mr-1" data-cy="solar-time-icon">mdi-weather-sunny</v-icon>
                                {{ getOverviewDisplay(item).endText }}
                            </span>
                        </template>
                    </v-tooltip>
                    <span v-else>{{ getOverviewDisplay(item).endText }}</span>
                </template>

                <span
                    v-if="getOverviewDisplay(item).suffix"
                    class="text-medium-emphasis ml-1"
                >{{ getOverviewDisplay(item).suffix }}</span>
            </span>
        </template>

        <template #item.output="{ item }">
            <div data-cy="schedule-row-output" class="d-inline-flex align-center ga-1">
                <v-chip size="small" density="compact" :color="getOutputDisplay(item).startColor">
                    {{ getOutputDisplay(item).startLabel }}
                </v-chip>
                <template v-if="getOutputDisplay(item).endLabel">
                    <span>→</span>
                    <v-chip size="small" density="compact" :color="getOutputDisplay(item).endColor">
                        {{ getOutputDisplay(item).endLabel }}
                    </v-chip>
                </template>
            </div>
        </template>

        <template #item.action="{ item }">
            <div style="padding-right: 0; margin-right: 0; width: fit-content">
                <template v-if="item.isStatic">
                    <v-icon :color="item.enabled ? 'green' : 'red'">
                        {{ item.enabled ? 'mdi-check' : 'mdi-close' }}
                    </v-icon>
                </template>
                <template v-else>
                    <v-switch
                        data-cy="schedule-row-enable-switch"
                        :model-value="item.enabled"
                        :disabled="item.invalid"
                        color="green"
                        hide-details
                        @click.stop="$emit('toggle-schedule', item)"
                    />
                </template>
            </div>
        </template>

        <template #expanded-row="{ columns, item }">
            <v-slide-x-transition appear>
                <tr v-if="item">
                    <td :colspan="columns.length" class="px-0">
                        <ScheduleDetailsCard
                            :item="item"
                            :now="now"
                            :use24HourFormat="use24HourFormat"
                            :customPayloads="customPayloads"
                            :firstDayOfWeek="firstDayOfWeek"
                            :months="months"
                            :daysOfWeek="daysOfWeek"
                            :solarEvents="solarEvents"
                            :t="t"
                            @edit="$emit('edit-schedule', $event)"
                            @request-status="$emit('request-status', $event)"
                        />
                    </td>
                </tr>
            </v-slide-x-transition>
        </template>

        <template #no-data>
            <div data-cy="no-schedules" class="text-center my-4">{{ t('noSchedules') }}</div>
        </template>
    </v-data-table>
</template>

<script>
import { buildScheduleOutputDisplay, buildScheduleOverviewDisplay } from '../utils/schedule-helpers.mjs'

import ScheduleDetailsCard from './ScheduleDetailsCard.vue'

export default {
    name: 'ScheduleTable',
    components: {
        ScheduleDetailsCard
    },
    props: {
        expanded: {
            type: Array,
            default: () => []
        },
        headers: {
            type: Array,
            default: () => []
        },
        items: {
            type: Array,
            default: () => []
        },
        now: {
            type: Number,
            required: true
        },
        use24HourFormat: {
            type: Boolean,
            default: true
        },
        timeZone: {
            type: String,
            default: ''
        },
        locale: {
            type: String,
            default: 'en'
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
    emits: ['update:expanded', 'row-click', 'toggle-schedule', 'edit-schedule', 'request-status'],
    methods: {
        getRowProps ({ item }) {
            return {
                class: this.expanded.includes(item.name) ? 'highlighted-row' : '',
                'data-cy': 'schedule-row'
            }
        },
        getOverviewDisplay (item) {
            return buildScheduleOverviewDisplay(item, {
                use24HourFormat: this.use24HourFormat,
                timeZone: this.timeZone,
                locale: this.locale,
                solarEvents: this.solarEvents,
                daysOfWeek: this.daysOfWeek,
                t: this.t
            })
        },
        getOutputDisplay (item) {
            return buildScheduleOutputDisplay(item, this.customPayloads, this.t)
        }
    }
}
</script>
