<template>
    <div class="overflow-x-auto">

        <table aria-label="Customer reviews" class="w-full text-left text-sm">

            <thead class="bg-gray-50 text-text-secondary">
                <tr>
                    <th scope="col" class="p-4">Customer</th>
                    <th scope="col" class="p-4">Rating</th>
                    <th scope="col" class="p-4">Review</th>
                    <th scope="col" class="p-4">Sentiment</th>
                    <th scope="col" class="p-4">Branch</th>
                    <th scope="col" class="p-4">Date</th>
                    <template v-if="showDetails">
                        <th scope="col" class="p-4">Category</th>
                        <th scope="col" class="whitespace-nowrap p-4">Reply Status</th>
                    </template>
                </tr>
            </thead>

            <tbody>

                <tr
                    v-for="review in reviews"
                    :key="review.branchId ? review.branchId + ':' + review.id : review.id"
                    class="border-b border-gray-100 hover:bg-gray-50"
                >

                    <!-- ชื่อลูกค้า -->
                    <td class="whitespace-nowrap p-4">

                        <div class="flex items-center gap-3">

                            <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-green-100 font-semibold text-primary">

                                {{ review.customerName.charAt(0).toUpperCase() }}

                            </div>

                            <button
                                v-if="showDetails"
                                type="button"
                                :aria-label="'View review by ' + review.customerName"
                                aria-haspopup="dialog"
                                class="cursor-pointer font-medium text-primary underline underline-offset-4 hover:text-secondary focus-visible:outline-primary"
                                @click="$emit('view-review', review)"
                            >
                                {{ review.customerName }}
                            </button>

                            <span v-else class="font-medium text-text-primary">
                                {{ review.customerName }}
                            </span>

                        </div>

                    </td>

                    <!-- คะแนนรีวิว -->
                    <td class="p-4">

                        <div class="flex items-center gap-1">

                            <Star
                                v-if="review.rating != null"
                                :size="16"
                                class="fill-gold text-gold"
                            />

                            {{ review.rating == null ? "—" : review.rating.toFixed(1) }}

                        </div>

                    </td>

                    <!-- ข้อความรีวิว -->
                    <td class="min-w-48 p-4 wrap-break-word text-text-secondary">
                        <p :class="{ 'line-clamp-3': showDetails }">{{ review.comment || "—" }}</p>
                    </td>

                    <!-- ความรู้สึก -->
                    <td class="p-4">

                        <span
                            class="rounded-full px-3 py-1 text-xs font-medium"
                            :class="getSentimentClass(review.sentiment)"
                        >
                            {{ review.sentiment ?? "—" }}
                        </span>

                    </td>

                    <!-- สาขา -->
                    <td class="whitespace-nowrap p-4">
                        {{ review.branch }}
                    </td>

                    <!-- วันที่ -->
                    <td class="whitespace-nowrap p-4 text-text-secondary">
                        <time :datetime="review.date">{{ formatReviewDate(review.date) }}</time>
                    </td>

                    <!-- คอลัมน์เพิ่มเติมสำหรับหน้า Reviews -->
                    <template v-if="showDetails">
                        <td class="min-w-32 p-4 text-text-secondary">
                            {{ review.categories?.join(", ") || "—" }}
                        </td>
                        <td class="whitespace-nowrap p-4">
                            <span
                                class="rounded-full px-3 py-1 text-xs font-medium"
                                :class="getReplyStatusClass(review.replyStatus)"
                            >
                                {{ review.replyStatus || "—" }}
                            </span>
                        </td>
                    </template>

                </tr>

                <!-- กรณีไม่มีข้อมูล -->
                <tr v-if="reviews.length === 0">
                    <td
                        :colspan="showDetails ? 8 : 6"
                        class="p-10 text-center text-gray-500"
                    >
                        No reviews found
                    </td>
                </tr>

            </tbody>

        </table>

    </div>
</template>

<script>
import { Star } from "lucide-vue-next";
import { formatReviewDate } from "../utils/reviewDate.js";

export default {
    name: "ReviewTable",

    components: {
        Star
    },

    props: {
        reviews: {
            type: Array,
            default: () => []
        },
        showDetails: {
            type: Boolean,
            default: false
        }
    },

    emits: ["view-review"],

    methods: {
        formatReviewDate,

        // กำหนดสีตามประเภทความรู้สึก
        getSentimentClass(sentiment) {

            if (sentiment === "Positive") {
                return "bg-green-100 text-green-700";
            }

            if (sentiment === "Negative") {
                return "bg-red-100 text-red-700";
            }

            if (sentiment === "Neutral") {
                return "bg-yellow-100 text-yellow-700";
            }

            return "bg-gray-100 text-gray-700";
        },

        getReplyStatusClass(status) {
            if (status === "Replied") {
                return "bg-green-100 text-green-700";
            }

            if (status === "Pending") {
                return "bg-yellow-100 text-yellow-800";
            }

            return "bg-gray-100 text-gray-700";
        }
    }
};
</script>
