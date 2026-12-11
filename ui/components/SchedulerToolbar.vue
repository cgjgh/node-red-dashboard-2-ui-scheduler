<template>
    <v-toolbar border color="navigation-background" rounded="lg">
        <v-toolbar-title
            data-cy="scheduler-title"
            :class="['truncate-text', { 'text-body-1': selectedTopic !== 'All' && $vuetify.display.xs }]"
            :style="{ margin: (selectedTopic !== 'All' && $vuetify.display.xs) ? '2px !important' : '20px' }"
        >
            {{ label }}
        </v-toolbar-title>
        <v-select
            v-if="uiOptionTopic"
            data-cy="topic-filter"
            :model-value="selectedTopic"
            :items="['All', ...uniqueTopics]"
            :label="t('topic')"
            style="max-width: fit-content"
            rounded="lg"
            variant="solo-inverted"
            @update:model-value="$emit('update:selectedTopic', $event)"
        />
        <v-switch
            v-if="selectedTopic !== 'All'"
            data-cy="toggle-all-switch"
            :model-value="anyScheduleEnabled"
            color="primary"
            hide-details
            class="pl-3"
            @click.stop="$emit('toggle-all')"
        />

        <v-btn
            id="nrdb2-ui-scheduler-new-schedule-button"
            data-cy="new-schedule-btn"
            @click="$emit('open-new')"
        >
            <v-icon>mdi-plus</v-icon>
        </v-btn>
        <v-menu>
            <template #activator="{ props: menuProps }">
                <v-btn v-if="isUpdateAvailable" variant="plain" density="compact" v-bind="menuProps" max-width="20">
                    <v-badge color="red" floating dot density="compact">
                        <v-icon icon="mdi-dots-vertical" />
                    </v-badge>
                </v-btn>
                <v-btn v-else variant="plain" density="compact" v-bind="menuProps" icon="mdi-dots-vertical" />
            </template>

            <v-list>
                <v-list-item
                    v-for="(item, i) in menuItems"
                    :key="i"
                    :value="item.value"
                    @click="$emit('menu-click', item)"
                >
                    <template #prepend>
                        <v-badge v-if="item.value === 'updates' && isUpdateAvailable" color="red" dot floating>
                            <v-icon
                                :color="(item.value === 'updates' && isUpdateAvailable) ? 'orange' : item.color"
                                :icon="item.icon"
                            />
                        </v-badge>
                        <v-icon
                            v-else
                            :color="(item.value === 'updates' && isUpdateAvailable) ? 'orange' : item.color"
                            :icon="item.icon"
                        />
                    </template>
                    <v-list-item-title :color="(item.value === 'updates' && isUpdateAvailable) ? 'orange' : 'primary'">
                        {{ item.label }}
                    </v-list-item-title>
                </v-list-item>
            </v-list>
        </v-menu>
    </v-toolbar>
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
        menuItems: {
            type: Array,
            default: () => []
        },
        t: {
            type: Function,
            required: true
        }
    },
    emits: ['update:selectedTopic', 'toggle-all', 'open-new', 'menu-click']
}
</script>
