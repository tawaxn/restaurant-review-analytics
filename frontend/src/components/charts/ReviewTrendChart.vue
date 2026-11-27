<template>
    <div class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">

        <h2 class="text-lg font-semibold text-text-primary">
            Monthly Review Trends
        </h2>

        <p class="mt-1 text-sm text-text-secondary">
            Number of customer reviews per month
        </p>

        <div v-if="points.length" class="mt-5 h-72">
            <Line :data="chartData" :options="chartOptions" />
        </div>

        <div v-else class="flex h-72 items-center justify-center text-gray-500">
            No review data
        </div>

    </div>
</template>

<script>
import { Line } from "vue-chartjs";
import { Chart as ChartJS, registerables } from "chart.js";

ChartJS.register(...registerables);

export default {
    name: "ReviewTrendChart",

    components: {
        Line
    },

    props: {
        points: {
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
            // ใช้ผลรวมรายเดือนจาก API ตามลำดับที่ฐานข้อมูลส่งมา
            return {
                labels: this.points.map(point => point.month),

                datasets: [
                    {
                        label: "Reviews",

                        data: this.points.map(point => point.count),

                        borderColor: "#16A34A",
                        backgroundColor: "rgba(22, 163, 74, 0.1)",
                        pointBackgroundColor: "#16A34A",
                        pointRadius: 4,
                        borderWidth: 3,
                        tension: 0.4,
                        fill: true
                    }
                ]
            };
        }

    }
};
</script>
