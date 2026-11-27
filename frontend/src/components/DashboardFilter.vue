<template>
    <div class="flex flex-wrap items-end gap-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">

        <!-- เลือกสาขา -->
        <div class="min-w-0 flex-1 basis-44">

            <label for="dashboard-branch" class="mb-2 block text-sm font-medium">
                Restaurant Branch
            </label>

            <select
                id="dashboard-branch"
                :value="selectedBranch"
                @change="$emit('update:selectedBranch', $event.target.value)"
                class="w-full rounded-lg border border-gray-300 p-2.5 outline-none focus:border-primary"
            >
                <option value="">All Branches</option>

                <option
                    v-for="branch in branches"
                    :key="branch.id"
                    :value="branch.id"
                >
                    {{ branch.name }}
                </option>

            </select>

        </div>

        <!-- เลือกช่วงวันที่ -->
        <div class="min-w-0 flex-1 basis-44">

            <label for="dashboard-period" class="mb-2 block text-sm font-medium">
                Date Range
            </label>

            <select
                id="dashboard-period"
                :value="selectedPeriod"
                @change="$emit('update:selectedPeriod', $event.target.value)"
                class="w-full rounded-lg border border-gray-300 p-2.5 outline-none focus:border-primary"
            >
                <option value="all">All Time</option>
                <option value="today">Today</option>
                <option value="week">Last 7 Days</option>
                <option value="month">This Month</option>
                <option value="year">This Year</option>
                <option value="custom">Custom Date Range</option>
            </select>

        </div>

        <!-- ปุ่มล้างตัวกรอง -->
        <button
            type="button"
            @click="$emit('reset')"
            class="flex cursor-pointer items-center gap-2 rounded-lg border border-gray-300 px-4 py-2.5 hover:bg-gray-100"
        >
            <RotateCcw :size="16" />
            Reset Filters
        </button>

        <!-- ช่วงวันที่กำหนดเองจะแสดงเมื่อผู้ใช้เลือก Custom Date Range -->
        <div v-if="selectedPeriod === 'custom'" class="grid w-full grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
                <label for="dashboard-start-date" class="mb-2 block text-sm font-medium">
                    Start Date
                </label>
                <input
                    id="dashboard-start-date"
                    type="date"
                    :value="customStartDate"
                    :aria-describedby="dateMessage ? 'dashboard-date-message' : undefined"
                    class="w-full rounded-lg border border-gray-300 p-2.5 outline-none focus:border-primary"
                    @input="$emit('update:customStartDate', $event.target.value)"
                />
            </div>

            <div>
                <label for="dashboard-end-date" class="mb-2 block text-sm font-medium">
                    End Date
                </label>
                <input
                    id="dashboard-end-date"
                    type="date"
                    :value="customEndDate"
                    :aria-describedby="dateMessage ? 'dashboard-date-message' : undefined"
                    class="w-full rounded-lg border border-gray-300 p-2.5 outline-none focus:border-primary"
                    @input="$emit('update:customEndDate', $event.target.value)"
                />
            </div>

            <p
                v-if="dateMessage"
                id="dashboard-date-message"
                role="status"
                class="text-sm text-yellow-800 sm:col-span-2"
            >
                {{ dateMessage }}
            </p>
        </div>

    </div>
</template>

<script>
import { RotateCcw } from "lucide-vue-next";

export default {
    name: "DashboardFilter",

    components: {
        RotateCcw
    },

    props: {
        branches: {
            type: Array,
            default: () => []
        },

        selectedBranch: {
            type: String,
            default: ""
        },

        selectedPeriod: {
            type: String,
            default: "all"
        },

        customStartDate: {
            type: String,
            default: ""
        },

        customEndDate: {
            type: String,
            default: ""
        },

        dateMessage: {
            type: String,
            default: ""
        }
    },

    emits: [
        "update:selectedBranch",
        "update:selectedPeriod",
        "update:customStartDate",
        "update:customEndDate",
        "reset"
    ]
};
</script>
