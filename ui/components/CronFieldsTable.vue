<template>
    <v-container class="pa-0">
        <v-data-table
            :headers="cronHeaders" hide-default-footer items-per-page="-1" :items="cronItems"
            class="elevation-1"
        >
            <template #top>
                <v-toolbar border color="navigation-background" rounded="lg">
                    <v-toolbar-title>{{ t('cronFieldsTitle') }}</v-toolbar-title>
                </v-toolbar>
            </template>
        </v-data-table>
        <v-divider class="my-4" />
        <p>{{ t('cronIntroFields') }}</p>
        <br>
        <p>{{ t('cronIntroValues') }}</p>
        <br>
        <p>{{ t('cronIntroDow') }}</p>
        <br>
        <p>
            <b>{{ t('cronIntroNoteLabel') }}</b> {{ t('cronIntroNote') }}
        </p>
    </v-container>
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

<style scoped>
.v-data-table {
    width: 100%;
}

.v-divider {
    margin-top: 16px;
    margin-bottom: 16px;
}
</style>
