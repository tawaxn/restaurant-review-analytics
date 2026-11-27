<template>
    <div class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">

        <h2 class="text-lg font-semibold text-text-primary">
            Sentiment Analysis
        </h2>

        <p class="mt-1 text-sm text-text-secondary">
            Customer sentiment distribution
        </p>

        <div v-if="counts.some(row => row.count > 0)" class="mt-5 h-72">
            <Doughnut :data="chartData" :options="chartOptions" />
        </div>

        <div v-else class="flex h-72 items-center justify-center text-gray-500">
            No review data
        </div>

    </div>
</template>

<script>
import { Doughnut } from "vue-chartjs";
import { Chart as ChartJS, registerables } from "chart.js";

ChartJS.register(...registerables);

export default {
    name: "SentimentChart",

    components: {
        Doughnut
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
                cutout: "70%",

                plugins: {
                    legend: {
                        position: "bottom",

                        labels: {
                            padding: 20,
                            usePointStyle: true
                        }
                    }
                }
            }
        };
    },

    computed: {

        chartData() {
            return {
                labels: this.counts.map(row => row.sentiment),

                datasets: [
                    {
                        data: this.counts.map(row => row.count),

                        backgroundColor: [
                            "#16A34A",
                            "#EAB308",
                            "#EF4444"
                        ],

                        borderColor: "#FFFFFF",
                        borderWidth: 3,
                        hoverOffset: 6
                    }
                ]
            };
        }

    }
};
</script>
