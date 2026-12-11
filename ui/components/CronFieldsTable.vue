<template>
    <div>
        <div class="text-subtitle-2 font-weight-semibold mb-2">{{ t('cronFieldsTitle') }}</div>
        <v-data-table
            :headers="cronHeaders"
            :items="cronItems"
            density="compact"
            hide-default-footer
            items-per-page="-1"
            class="bordered-card rounded-lg"
        />
        <div class="text-caption text-medium-emphasis mt-3 d-flex flex-column ga-2">
            <p class="ma-0">{{ t('cronIntroFields') }}</p>
            <p class="ma-0">{{ t('cronIntroValues') }}</p>
            <p class="ma-0">{{ t('cronIntroDow') }}</p>
            <p class="ma-0">
                <strong>{{ t('cronIntroNoteLabel') }}</strong> {{ t('cronIntroNote') }}
            </p>
        </div>
    </div>
</template>

<script>
export default {
    name: 'CronFieldsTable',
    props: {
        t: {
            type: Function,
            default: key => key
        }
    },
    computed: {
        cronHeaders () {
            return [
                { title: '#', value: 'number' },
                { title: this.t('cronFieldName'), value: 'field' },
                { title: this.t('cronAllowedValues'), value: 'allowed' },
                { title: this.t('cronSpecialChars'), value: 'special' }
            ]
        },
        cronItems () {
            return [
                { number: 1, field: this.t('cronFieldSecond'), allowed: '0-59', special: '* / , -' },
                { number: 2, field: this.t('cronFieldMinute'), allowed: '0-59', special: '* / , -' },
                { number: 3, field: this.t('cronFieldHour'), allowed: '0-23', special: '* / , -' },
                { number: 4, field: this.t('cronFieldDayOfMonth'), allowed: '1-31', special: '* / , - ? L W' },
                { number: 5, field: this.t('cronFieldMonth'), allowed: this.t('cronAllowedMonth'), special: '* / , -' },
                { number: 6, field: this.t('cronFieldDayOfWeek'), allowed: this.t('cronAllowedDayOfWeek'), special: '* / , - ? L #' },
                { number: 7, field: this.t('cronFieldYear'), allowed: '0-275759', special: '* / , -' }
            ]
        }
    }
}
</script>
