<template>
    <div class="space-y-6 p-6">
        <h1 class="text-3xl font-bold text-primary">Dashboard</h1>
        <SerpApiReviewViewer dashboard />
    </div>
</template>

<script>
import SerpApiReviewViewer from "../components/SerpApiReviewViewer.vue";

export default {
    name: "OverviewView",
    components: { SerpApiReviewViewer }
};
</script>
