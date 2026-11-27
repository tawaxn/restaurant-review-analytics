<template>
    <dialog
        ref="dialog"
        aria-labelledby="review-dialog-title"
        class="fixed inset-0 m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-lg overflow-y-auto rounded-xl border border-gray-200 bg-white p-5 text-text-primary shadow-lg backdrop:bg-black/50 sm:p-6"
        @close="$emit('close')"
    >
        <div class="flex items-start justify-between gap-4">
            <div>
                <h2 id="review-dialog-title" class="text-xl font-bold text-primary">
                    Review Details
                </h2>
                <p v-if="review" class="mt-1 font-medium">{{ review.customerName }}</p>
            </div>

            <form method="dialog">
                <button
                    type="submit"
                    autofocus
                    class="cursor-pointer rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-primary hover:bg-green-50 focus-visible:outline-primary"
                >
                    Close
                </button>
            </form>
        </div>

        <p v-if="loading" role="status" class="mt-5 text-sm text-text-secondary">
            Loading review details…
        </p>
        <ApiErrorMessage v-else-if="error" class="mt-5" :message="error" @retry="$emit('retry')" />

        <template v-else-if="review">
            <dl class="my-5 grid grid-cols-2 gap-4 border-y border-gray-200 py-4 text-sm">
                <div>
                    <dt class="text-text-secondary">Rating</dt>
                    <dd class="mt-1 font-medium">{{ review.rating == null ? "—" : `${review.rating.toFixed(1)} / 5` }}</dd>
                </div>
                <div>
                    <dt class="text-text-secondary">Sentiment</dt>
                    <dd class="mt-1 font-medium">{{ review.sentiment ?? "—" }}</dd>
                    <dd v-if="review.sentimentSource === 'Rating'" class="mt-1 text-xs text-text-secondary">
                        Rating-based classification
                    </dd>
                </div>
                <div>
                    <dt class="text-text-secondary">Branch</dt>
                    <dd class="mt-1 font-medium">{{ review.branch }}</dd>
                </div>
                <div>
                    <dt class="text-text-secondary">Review Date</dt>
                    <dd class="mt-1 font-medium">
                        <time :datetime="review.date">{{ formatReviewDate(review.date) }}</time>
                    </dd>
                </div>
                <div>
                    <dt class="text-text-secondary">Category</dt>
                    <dd class="mt-1 font-medium">{{ review.categories?.join(", ") || "—" }}</dd>
                </div>
                <div>
                    <dt class="text-text-secondary">Reply Status</dt>
                    <dd class="mt-1 font-medium">{{ review.replyStatus || "—" }}</dd>
                </div>
            </dl>

            <h3 class="text-sm font-semibold">Review Comment</h3>
            <p class="mt-2 rounded-lg bg-gray-50 p-3 text-sm whitespace-pre-wrap wrap-break-word text-text-secondary">
                {{ review.comment || "No written comment." }}
            </p>
            <section v-if="review.reviewReply" class="mt-5 border-t border-gray-200 pt-4" aria-label="Business reply">
                <h3 class="text-sm font-semibold">Business Reply</h3>
                <p class="mt-2 whitespace-pre-wrap wrap-break-word text-sm text-text-secondary">{{ review.reviewReply.comment || "—" }}</p>
                <time v-if="review.reviewReply.updateTime" :datetime="review.reviewReply.updateTime" class="mt-2 block text-xs text-text-secondary">
                    {{ formatSyncTime(review.reviewReply.updateTime) }}
                </time>
            </section>
        </template>
    </dialog>
</template>

<script>
import ApiErrorMessage from "./ApiErrorMessage.vue";
import { formatReviewDate, formatSyncTime } from "../utils/reviewDate.js";

export default {
    name: "ReviewDetailsDialog",

    components: { ApiErrorMessage },

    props: {
        review: {
            type: Object,
            default: null
        },
        loading: {
            type: Boolean,
            default: false
        },
        error: {
            type: String,
            default: ""
        }
    },

    emits: ["close", "retry"],

    mounted() {
        // ใช้ dialog ของเบราว์เซอร์เพื่อให้ปิดด้วย Escape และคืน focus ได้
        this.$refs.dialog.showModal();
    },

    methods: {
        formatReviewDate,
        formatSyncTime
    }
};
</script>
