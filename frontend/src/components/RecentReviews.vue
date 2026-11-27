<template>
    <div class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <div class="mb-5 flex items-center justify-between">
            <div>
                <h2 class="text-lg font-semibold text-text-primary">
                    Recent Reviews
                </h2>

                <p class="mt-1 text-sm text-text-secondary">
                    Latest customer feedback
                </p>
            </div>

            <RouterLink
                to="/reviews"
                class="flex items-center gap-2 text-sm font-medium text-primary hover:text-secondary"
            >
                View All Reviews
                <ArrowRight :size="16" />
            </RouterLink>
        </div>

        <ReviewTable :reviews="reviews" />
    </div>
</template>

<script>
import { ArrowRight } from "lucide-vue-next";
import ReviewTable from "./ReviewTable.vue";

export default {
    name: "RecentReviews",

    components: {
        ArrowRight,
        ReviewTable
    },

    props: {
        reviews: {
            type: Array,
            default: () => []
        }
    }
};
</script>
