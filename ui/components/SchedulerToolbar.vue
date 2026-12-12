<template>
    <div>
        <v-toolbar
            flat
            density="comfortable"
            height="56"
            color="navigation-background"
            class="px-3 py-1"
        >
            <v-toolbar-title
                data-cy="scheduler-title"
                class="text-subtitle-1 font-weight-semibold truncate-text flex-grow-1 mr-2 ml-0"
            >
                {{ label }}
            </v-toolbar-title>

            <div class="d-flex align-center ga-2 flex-shrink-0">
                <v-select
                    v-if="uiOptionTopic"
                    data-cy="topic-filter"
                    class="scheduler-toolbar-select"
                    :model-value="selectedTopic"
                    :items="topicFilterItems"
                    item-title="title"
                    item-value="value"
                    :label="t('topic')"
                    :style="{ minWidth: isCompact ? '95px' : '125px', maxWidth: isCompact ? '130px' : '180px' }"
                    density="compact"
                    hide-details
                    rounded="lg"
                    variant="outlined"
                    @update:model-value="$emit('update:selectedTopic', $event)"
                />

                <v-tooltip v-if="selectedTopic !== 'All'" :text="t('toggleAllSchedules')" location="bottom">
                    <template #activator="{ props: tipProps }">
                        <div v-bind="tipProps" class="d-flex align-center">
                            <v-switch
                                data-cy="toggle-all-switch"
                                class="schedule-enable-switch"
                                :model-value="anyScheduleEnabled"
                                :aria-label="t('toggleAllSchedules')"
                                color="primary"
                                density="compact"
                                hide-details
                                @click.stop="$emit('toggle-all')"
                            />
                        </div>
                    </template>
                </v-tooltip>

                <v-tooltip :text="t('newSchedule')" :disabled="!isCompact" location="bottom">
                    <template #activator="{ props: tipProps }">
                        <v-btn
                            id="nrdb2-ui-scheduler-new-schedule-button"
                            v-bind="tipProps"
                            data-cy="new-schedule-btn"
                            class="scheduler-toolbar-btn"
                            color="primary"
                            variant="tonal"
                            rounded="lg"
                            density="comfortable"
                            :icon="isCompact"
                            :aria-label="t('newSchedule')"
                            @click="$emit('open-new')"
                        >
                            <v-icon :start="!isCompact">mdi-plus</v-icon>
                            <span v-if="!isCompact">{{ t('newSchedule') }}</span>
                        </v-btn>
                    </template>
                </v-tooltip>

                <v-menu>
                    <template #activator="{ props: menuProps }">
                        <v-btn
                            v-bind="menuProps"
                            class="scheduler-toolbar-icon-btn"
                            variant="text"
                            density="compact"
                            icon
                            :aria-label="t('moreOptions')"
                        >
                            <v-badge v-if="isUpdateAvailable" color="red-darken-1" floating dot density="compact">
                                <v-icon icon="mdi-dots-vertical" />
                            </v-badge>
                            <v-icon v-else icon="mdi-dots-vertical" />
                        </v-btn>
                    </template>

                    <v-list density="compact">
                        <v-list-item
                            v-for="(item, i) in menuItems"
                            :key="i"
                            :value="item.value"
                            @click="$emit('menu-click', item)"
                        >
                            <template #prepend>
                                <v-badge v-if="item.value === 'updates' && isUpdateAvailable" color="red-darken-1" dot floating>
                                    <v-icon
                                        color="amber-darken-2"
                                        :icon="item.icon"
                                    />
                                </v-badge>
                                <v-icon
                                    v-else
                                    :color="item.color"
                                    :icon="item.icon"
                                />
                            </template>
                            <v-list-item-title
                                :class="{ 'text-amber-darken-2 font-weight-medium': item.value === 'updates' && isUpdateAvailable }"
                            >
                                {{ item.label }}
                            </v-list-item-title>
                        </v-list-item>
                    </v-list>
                </v-menu>
            </div>
        </v-toolbar>
        <v-divider />
    </div>
</template>

<script>
export default {
    name: 'SchedulerToolbar',
    props: {
        label: {
            type: String,
            default: ''
        },
        selectedTopic: {
            type: String,
            default: 'All'
        },
        uniqueTopics: {
            type: Array,
            default: () => []
        },
        anyScheduleEnabled: {
            type: Boolean,
            default: false
        },
        uiOptionTopic: {
            type: Boolean,
            default: true
        },
        isUpdateAvailable: {
            type: Boolean,
            default: false
        },
        isCompact: {
            type: Boolean,
            default: false
        },
        menuItems: {
            type: Array,
            default: () => []
        },
        t: {
            type: Function,
            required: true
        }
    },
    emits: ['update:selectedTopic', 'toggle-all', 'open-new', 'menu-click'],
    computed: {
        topicFilterItems () {
            return [
                { title: this.t('all'), value: 'All' },
                ...this.uniqueTopics.map(topic => ({ title: topic, value: topic }))
            ]
        }
    }
}
</script>
