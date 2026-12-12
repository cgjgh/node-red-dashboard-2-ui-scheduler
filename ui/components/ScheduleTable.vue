<!-- eslint-disable vue/valid-v-slot -->
<template>
    <v-data-table
        data-cy="schedule-table"
        :expanded="expanded"
        :headers="headers"
        :items="items"
        hide-default-footer
        density="compact"
        :show-expand="!isCompact"
        item-value="name"
        :items-per-page="-1"
        :row-props="getRowProps"
        @update:expanded="$emit('update:expanded', $event)"
        @click:row="(event, row) => $emit('row-click', event, row)"
    >
        <template #item.name="{ item }">
            <div class="schedule-row-dimmable py-2">
                <div class="d-flex align-center flex-wrap ga-2">
                    <v-tooltip v-if="item.invalid" :text="t('invalid')" location="top">
                        <template #activator="{ props: tipProps }">
                            <v-icon v-bind="tipProps" size="small" color="red-darken-1">mdi-alert-circle</v-icon>
                        </template>
                    </v-tooltip>
                    <v-tooltip v-else :text="item.active ? t('active') : t('idle')" location="top">
                        <template #activator="{ props: tipProps }">
                            <span
                                v-bind="tipProps"
                                :class="['status-dot', item.active ? 'status-dot--active' : 'status-dot--idle']"
                            />
                        </template>
                    </v-tooltip>

                    <v-icon size="x-small" class="text-medium-emphasis flex-shrink-0">
                        {{ scheduleTypeIcon(item.scheduleType) }}
                    </v-icon>

                    <span class="font-weight-medium text-body-2">{{ item.name }}</span>

                    <v-chip
                        v-if="isCompact && item.topic"
                        data-cy="compact-topic-chip"
                        size="x-small"
                        variant="tonal"
                        density="compact"
                        class="text-medium-emphasis"
                    >
                        {{ item.topic }}
                    </v-chip>
                </div>

                <div v-if="isCompact" class="mt-1 ml-5 d-flex flex-column ga-1">
                    <div class="text-caption text-medium-emphasis">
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
                                        <v-icon size="x-small" color="amber-darken-2" class="mr-1" data-cy="solar-time-icon">mdi-weather-sunny</v-icon>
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
                                            <v-icon size="x-small" color="amber-darken-2" class="mr-1" data-cy="solar-time-icon">mdi-weather-sunny</v-icon>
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
                    </div>

                    <div data-cy="schedule-row-output" class="d-inline-flex align-center ga-1 flex-wrap">
                        <v-chip size="x-small" variant="tonal" density="compact" label :color="mapOutputColor(getOutputDisplay(item).startColor)">
                            {{ getOutputDisplay(item).startLabel }}
                        </v-chip>
                        <template v-if="getOutputDisplay(item).endLabel">
                            <v-icon size="x-small" class="text-medium-emphasis">mdi-arrow-right</v-icon>
                            <v-chip size="x-small" variant="tonal" density="compact" label :color="mapOutputColor(getOutputDisplay(item).endColor)">
                                {{ getOutputDisplay(item).endLabel }}
                            </v-chip>
                        </template>
                    </div>
                </div>
            </div>
        </template>

        <template #item.description="{ item }">
            <div class="schedule-row-dimmable text-body-2">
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
            </div>
        </template>

        <template #item.output="{ item }">
            <div data-cy="schedule-row-output" class="schedule-row-dimmable d-inline-flex align-center ga-1">
                <v-chip size="x-small" variant="tonal" density="compact" label :color="mapOutputColor(getOutputDisplay(item).startColor)">
                    {{ getOutputDisplay(item).startLabel }}
                </v-chip>
                <template v-if="getOutputDisplay(item).endLabel">
                    <v-icon size="x-small" class="text-medium-emphasis">mdi-arrow-right</v-icon>
                    <v-chip size="x-small" variant="tonal" density="compact" label :color="mapOutputColor(getOutputDisplay(item).endColor)">
                        {{ getOutputDisplay(item).endLabel }}
                    </v-chip>
                </template>
            </div>
        </template>

        <template #item.action="{ item }">
            <div class="schedule-action-cell d-inline-flex align-center justify-end ga-1">
                <v-tooltip v-if="!item.isStatic && !item.readonly" :text="t('editSchedule')" location="top">
                    <template #activator="{ props: tipProps }">
                        <v-btn
                            v-bind="tipProps"
                            data-cy="quick-edit-schedule-btn"
                            class="quick-edit-btn"
                            icon="mdi-pencil-outline"
                            size="small"
                            density="compact"
                            variant="text"
                            color="medium-emphasis"
                            :aria-label="t('editSchedule')"
                            @click.stop="$emit('edit-schedule', item)"
                        />
                    </template>
                </v-tooltip>

                <template v-if="item.isStatic">
                    <v-icon :color="item.enabled ? 'green-darken-1' : 'red-darken-1'">
                        {{ item.enabled ? 'mdi-check' : 'mdi-close' }}
                    </v-icon>
                </template>
                <template v-else>
                    <v-switch
                        data-cy="schedule-row-enable-switch"
                        class="schedule-enable-switch"
                        :model-value="item.enabled"
                        :disabled="item.invalid"
                        :aria-label="item.name"
                        density="compact"
                        color="green-darken-1"
                        hide-details
                        @click.stop="$emit('toggle-schedule', item)"
                    />
                </template>
            </div>
        </template>

        <template #expanded-row="{ columns, item }">
            <tr>
                <td :colspan="columns.length" class="pa-0">
                    <v-expand-transition appear>
                        <div v-if="item" class="pa-2 pa-sm-3">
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
                        </div>
                    </v-expand-transition>
                </td>
            </tr>
        </template>

        <template #no-data>
            <div data-cy="no-schedules" class="d-flex flex-column align-center justify-center text-center py-8 px-4">
                <v-icon size="40" class="text-medium-emphasis mb-2">mdi-calendar-clock-outline</v-icon>
                <div class="text-subtitle-1 font-weight-medium mb-3">{{ t('noSchedules') }}</div>
                <v-btn
                    v-if="hasActiveFilter"
                    data-cy="empty-clear-filter-btn"
                    variant="tonal"
                    color="primary"
                    size="small"
                    @click="$emit('clear-filter')"
                >
                    {{ t('clearFilter') }}
                </v-btn>
                <v-btn
                    v-else
                    data-cy="empty-create-schedule-btn"
                    variant="tonal"
                    color="primary"
                    size="small"
                    prepend-icon="mdi-plus"
                    @click="$emit('create-new')"
                >
                    {{ t('createSchedule') }}
                </v-btn>
            </div>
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
        isCompact: {
            type: Boolean,
            default: false
        },
        hasActiveFilter: {
            type: Boolean,
            default: false
        },
        t: {
            type: Function,
            required: true
        }
    },
    emits: ['update:expanded', 'row-click', 'toggle-schedule', 'edit-schedule', 'request-status', 'create-new', 'clear-filter'],
    methods: {
        getRowProps ({ item }) {
            const classes = ['schedule-row-clickable']
            if (this.expanded.includes(item.name)) {
                classes.push('highlighted-row')
            }
            if (!item.enabled) {
                classes.push('schedule-row-disabled')
            }
            return {
                class: classes.join(' '),
                'data-cy': 'schedule-row'
            }
        },
        scheduleTypeIcon (type) {
            if (type === 'solar') return 'mdi-weather-sunny'
            if (type === 'cron') return 'mdi-code-brackets'
            return 'mdi-clock-outline'
        },
        mapOutputColor (color) {
            if (color === 'green') return 'green-darken-1'
            if (color === 'red') return 'red-darken-1'
            if (color === 'blue') return 'blue-darken-1'
            return color || 'primary'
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

<style scoped>
.status-dot {
    display: inline-block;
    width: 9px;
    height: 9px;
    border-radius: 50%;
    flex-shrink: 0;
}

.status-dot--active {
    background-color: #43a047;
    box-shadow: 0 0 0 2px rgba(67, 160, 71, 0.25);
    animation: status-pulse 2s infinite;
}

.status-dot--idle {
    border: 1.5px solid rgba(var(--v-theme-on-surface), 0.4);
    background-color: transparent;
}

@keyframes status-pulse {
    0% {
        box-shadow: 0 0 0 0 rgba(67, 160, 71, 0.45);
    }
    70% {
        box-shadow: 0 0 0 5px rgba(67, 160, 71, 0);
    }
    100% {
        box-shadow: 0 0 0 0 rgba(67, 160, 71, 0);
    }
}
</style>
