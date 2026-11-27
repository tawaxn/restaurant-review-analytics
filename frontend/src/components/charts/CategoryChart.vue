<template>
    <div class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h2 class="text-lg font-semibold text-text-primary">
            Category Analysis
        </h2>

        <p class="mt-1 text-sm text-text-secondary">
            Reviews mentioning each category
        </p>

        <div v-if="counts.some(row => row.count > 0)" class="mt-5 h-72">
            <Bar :data="chartData" :options="chartOptions" aria-label="Reviews by category" />
        </div>

        <div v-else class="flex h-72 items-center justify-center text-gray-500">
            No review data
        </div>
    </div>
</template>

<script>
import { Bar } from "vue-chartjs";
import { Chart as ChartJS, registerables } from "chart.js";

ChartJS.register(...registerables);

export default {
    name: "CategoryChart",

    components: {
        Bar
    },

    props: {
        counts: {
            type: Array,
            default: () => []
        }
    },

    data() {
        return {
            chartOptions: {
                indexAxis: "y",
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: false
                    }
                },
                scales: {
                    x: {
                        beginAtZero: true,
                        ticks: {
                            precision: 0
                        }
                    },
                    y: {
                        grid: {
                            display: false
                        }
                    }
                }
            }
        };
    },

    computed: {
        chartData() {
            return {
                labels: this.counts.map(row => row.category),
                datasets: [
                    {
                        label: "Reviews",
                        data: this.counts.map(row => row.count),
                        backgroundColor: "#16A34A",
                        borderRadius: 6,
                        maxBarThickness: 22
                    }
                ]
            };
        }
    }
};
</script>
