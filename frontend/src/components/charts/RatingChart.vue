<template>
    <div class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">

        <h2 class="text-lg font-semibold text-text-primary">
            Rating Distribution
        </h2>

        <p class="mt-1 text-sm text-text-secondary">
            Customer reviews by star rating
        </p>

        <div v-if="counts.some(row => row.count > 0)" class="mt-5 h-72">
            <Bar :data="chartData" :options="chartOptions" />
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
    name: "RatingChart",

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
                responsive: true,
                maintainAspectRatio: false,

                plugins: {
                    legend: {
                        display: false
                    }
                },

                scales: {
                    y: {
                        beginAtZero: true,
                        ticks: {
                            precision: 0
                        }
                    },

                    x: {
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
                labels: this.counts.map(({ rating }) => `${rating} ${rating === 1 ? "Star" : "Stars"}`),

                datasets: [
                    {
                        label: "Reviews",
                        data: this.counts.map(row => row.count),

                        backgroundColor: [
                            "#EF4444",
                            "#F97316",
                            "#EAB308",
                            "#84CC16",
                            "#16A34A"
                        ],

                        borderRadius: 6,
                        maxBarThickness: 50
                    }
                ]
            };
        }

    }
};
</script>
