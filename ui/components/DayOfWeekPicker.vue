<template>
    <div class="w-100">
        <div class="d-flex align-center justify-space-between flex-wrap ga-1 mb-2">
            <span class="text-caption text-medium-emphasis font-weight-medium">{{ label }}</span>
            <div class="d-flex align-center ga-1 flex-wrap">
                <v-chip
                    data-cy="day-preset-all"
                    size="x-small"
                    :variant="isAllSelected ? 'flat' : 'tonal'"
                    :color="isAllSelected ? 'primary' : undefined"
                    @click="selectPreset('all')"
                >
                    {{ t('allDays') }}
                </v-chip>
                <v-chip
                    data-cy="day-preset-weekdays"
                    size="x-small"
                    :variant="isWeekdaysSelected ? 'flat' : 'tonal'"
                    :color="isWeekdaysSelected ? 'primary' : undefined"
                    @click="selectPreset('weekdays')"
                >
                    {{ t('weekdays') }}
                </v-chip>
                <v-chip
                    data-cy="day-preset-weekends"
                    size="x-small"
                    :variant="isWeekendsSelected ? 'flat' : 'tonal'"
                    :color="isWeekendsSelected ? 'primary' : undefined"
                    @click="selectPreset('weekends')"
                >
                    {{ t('weekends') }}
                </v-chip>
            </div>
        </div>

        <div data-cy="day-of-week-picker" class="d-flex flex-wrap ga-1">
            <v-chip
                v-for="day in daysOfWeek"
                :key="day.value"
                data-cy="day-pill"
                :data-day="day.value"
                :color="isSelected(day.value) ? 'primary' : undefined"
                :variant="isSelected(day.value) ? 'flat' : 'outlined'"
                :title="day.title"
                :aria-label="day.title"
                :aria-pressed="isSelected(day.value)"
                size="small"
                label
                @click="toggleDay(day.value)"
            >
                {{ day.title.slice(0, 3) }}
            </v-chip>
        </div>

        <div v-if="error && (!modelValue || modelValue.length === 0)" class="text-error text-caption mt-1">
            {{ t('required') }}
        </div>
    </div>
</template>

<script>
const WEEKDAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']
const WEEKENDS = ['saturday', 'sunday']

export default {
    name: 'DayOfWeekPicker',
    props: {
        modelValue: {
            type: Array,
            default: () => []
        },
        daysOfWeek: {
            type: Array,
            default: () => []
        },
        label: {
            type: String,
            default: ''
        },
        error: {
            type: Boolean,
            default: false
        },
        t: {
            type: Function,
            required: true
        }
    },
    emits: ['update:modelValue'],
    computed: {
        isAllSelected () {
            return Array.isArray(this.modelValue) && this.modelValue.length === 7
        },
        isWeekdaysSelected () {
            return Array.isArray(this.modelValue) &&
                this.modelValue.length === WEEKDAYS.length &&
                WEEKDAYS.every(day => this.modelValue.includes(day))
        },
        isWeekendsSelected () {
            return Array.isArray(this.modelValue) &&
                this.modelValue.length === WEEKENDS.length &&
                WEEKENDS.every(day => this.modelValue.includes(day))
        }
    },
    methods: {
        isSelected (dayValue) {
            return Array.isArray(this.modelValue) && this.modelValue.includes(dayValue)
        },
        orderedFilter (allowedValues) {
            return this.daysOfWeek
                .map(d => d.value)
                .filter(v => allowedValues.includes(v))
        },
        toggleDay (dayValue) {
            const current = Array.isArray(this.modelValue) ? [...this.modelValue] : []
            const idx = current.indexOf(dayValue)
            if (idx >= 0) {
                current.splice(idx, 1)
            } else {
                current.push(dayValue)
            }
            this.$emit('update:modelValue', this.orderedFilter(current))
        },
        selectPreset (preset) {
            if (preset === 'all') {
                this.$emit('update:modelValue', this.daysOfWeek.map(d => d.value))
            } else if (preset === 'weekdays') {
                this.$emit('update:modelValue', this.orderedFilter(WEEKDAYS))
            } else if (preset === 'weekends') {
                this.$emit('update:modelValue', this.orderedFilter(WEEKENDS))
            }
        }
    }
}
</script>
