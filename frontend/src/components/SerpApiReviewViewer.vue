<template>
    <section aria-labelledby="google-reviews-title" class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <div class="flex flex-wrap items-center justify-between gap-3">
            <h2 id="google-reviews-title" class="text-lg font-semibold text-text-primary">
                {{ dashboard ? "Branch Overview" : "Google Maps Reviews" }}
            </h2>
        </div>
        <p class="mt-2 text-sm text-text-secondary">Read-only reviews from Google Maps via SerpApi.</p>

        <div v-if="needsUnlock" class="mt-4 space-y-3 rounded-lg bg-gray-50 p-4 text-sm">
            <p>Unlock review access in Settings.</p>
            <RouterLink to="/settings" class="font-semibold text-primary underline underline-offset-4">
                Open Settings
            </RouterLink>
        </div>

        <template v-else>
            <div v-if="locations.length" class="mt-4 flex flex-wrap items-end gap-3">
                <div class="min-w-0 flex-1 basis-48">
                    <label for="google-review-location" class="mb-2 block text-sm font-medium">Google Location</label>
                    <select
                        id="google-review-location"
                        :value="locationId"
                        class="w-full rounded-lg border border-gray-300 p-2.5 focus:outline-primary"
                        @change="changeLocation($event.target.value)"
                    >
                        <option value="" disabled>Select a branch</option>
                        <option v-for="location in locations" :key="location.id" :value="location.id">
                            {{ location.title }}
                        </option>
                    </select>
                </div>
            </div>

            <p v-if="isLoading" role="status" class="mt-4 text-sm text-text-secondary">Loading reviews…</p>
            <ApiErrorMessage v-else-if="error" class="mt-4" :message="error" @retry="retry" />
            <template v-else-if="page?.summary">
                <dl class="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
                    <div>
                        <dt class="text-text-secondary">{{ page.summary.storedReviewCount == null ? "Fetched Reviews" : "Stored Reviews" }}</dt>
                        <dd class="font-medium">{{ page.summary.storedReviewCount ?? page.summary.fetchedReviewCount }}</dd>
                    </div>
                    <div v-if="page.summary.totalReviewCount !== null">
                        <dt class="text-text-secondary">Reported Branch Total</dt>
                        <dd class="font-medium">{{ page.summary.totalReviewCount }}</dd>
                    </div>
                    <div v-if="page.summary.averageRating !== null">
                        <dt class="text-text-secondary">Reported Branch Rating</dt>
                        <dd class="font-medium">{{ page.summary.averageRating }} / 5</dd>
                    </div>
                    <div>
                        <dt class="text-text-secondary">Last Sync Time</dt>
                        <dd class="font-medium">{{ formatSyncTime(page.summary.lastSyncAt ?? page.summary.finishedAt) }}</dd>
                    </div>
                </dl>
                <p v-if="page.summary.status === 'partial'" class="mt-2 text-sm text-yellow-900">Partial results. {{ page.summary.message }}</p>
                <p v-if="page.fetchStatus?.status === 'running'" class="mt-2 text-sm text-text-secondary">A new fetch is running. This is the latest available review set.</p>

                <section v-if="dashboard && page.charts" aria-labelledby="review-charts-title" class="mt-6 space-y-4">
                    <div>
                        <h3 id="review-charts-title" class="font-semibold text-text-primary">Fetched Review Analysis</h3>
                        <p class="mt-1 text-sm text-text-secondary">
                            All charts use the same set of {{ page.charts.reviewCount }} {{ page.summary.storedReviewCount == null ? "fetched" : "stored" }} {{ page.charts.reviewCount === 1 ? "review" : "reviews" }}.
                        </p>
                        <p v-if="page.charts.ratingBasedCount" class="mt-1 text-xs text-text-secondary">
                            Rating-based classification for {{ page.charts.ratingBasedCount }} {{ page.charts.ratingBasedCount === 1 ? "review" : "reviews" }} without written comments.
                        </p>
                    </div>
                    <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
                        <ReviewTrendChart :points="page.charts.trends" />
                        <RatingChart :counts="page.charts.ratings" />
                        <SentimentChart :counts="page.charts.sentiment" />
                        <CategoryChart :counts="page.charts.categories" />
                    </div>
                </section>

                <h3 v-if="dashboard" class="mt-5 font-semibold text-text-primary">Recent Reviews</h3>
                <p v-if="!page.reviews.length" class="mt-4 text-sm text-text-secondary">No Google reviews found.</p>
                <ul v-else class="mt-4 divide-y divide-gray-100">
                    <li v-for="review in page.reviews" :key="review.id" class="space-y-2 py-4 text-sm">
                        <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <p class="font-semibold text-text-primary">{{ review.reviewerName || "Anonymous reviewer" }}</p>
                            <p class="font-medium text-yellow-800">{{ review.rating === null ? "—" : `${review.rating} / 5` }}</p>
                        </div>
                        <p class="whitespace-pre-wrap wrap-break-word text-text-primary">{{ review.comment || "No written comment." }}</p>
                        <p class="text-xs text-text-secondary">
                            Posted <time :datetime="review.createTime">{{ formatSyncTime(review.createTime) }}</time>
                        </p>
                        <p v-if="review.updateTime && review.updateTime !== review.createTime" class="text-xs text-text-secondary">
                            Updated <time :datetime="review.updateTime">{{ formatSyncTime(review.updateTime) }}</time>
                        </p>
                        <div v-if="review.reviewReply" class="rounded-lg bg-gray-50 p-3">
                            <p class="font-medium text-text-primary">Business reply</p>
                            <p class="mt-1 whitespace-pre-wrap wrap-break-word">{{ review.reviewReply.comment }}</p>
                            <time v-if="review.reviewReply.updateTime" :datetime="review.reviewReply.updateTime" class="text-xs text-text-secondary">
                                {{ formatSyncTime(review.reviewReply.updateTime) }}
                            </time>
                        </div>
                    </li>
                </ul>

                <RouterLink
                    v-if="dashboard"
                    :to="{ name: 'reviews', query: { location: locationId } }"
                    class="inline-block text-sm font-semibold text-primary underline underline-offset-4"
                >
                    Browse Fetched Reviews
                </RouterLink>
                <nav v-else-if="page.totalPages > 1" aria-label="Fetched reviews pagination" class="flex flex-wrap items-center gap-3 border-t border-gray-100 pt-4 text-sm">
                    <button
                        type="button"
                        :disabled="page.page === 1"
                        class="cursor-pointer rounded-lg border border-gray-300 px-3 py-2 text-primary hover:bg-green-50 disabled:opacity-60"
                        @click="loadReviews(page.page - 1)"
                    >
                        Previous
                    </button>
                    <button
                        type="button"
                        :disabled="page.page === page.totalPages"
                        class="cursor-pointer rounded-lg border border-gray-300 px-3 py-2 text-primary hover:bg-green-50 disabled:opacity-60"
                        @click="loadReviews(page.page + 1)"
                    >
                        Next
                    </button>
                    <p role="status">Page {{ page.page }} of {{ page.totalPages }}</p>
                </nav>
            </template>
            <div v-else-if="page" class="mt-4 space-y-2 rounded-lg bg-gray-50 p-4 text-sm">
                <p>{{ page.fetchStatus?.status === "running" ? "This branch's reviews are being synced." : "Reviews will appear after this branch's first sync." }}</p>
                <RouterLink v-if="!page.usesDatabase" to="/settings" class="font-semibold text-primary underline underline-offset-4">Open Review Sync in Settings</RouterLink>
            </div>
            <p v-else-if="!locations.length" class="mt-4 text-sm text-text-secondary">No Google locations available.</p>
        </template>
    </section>
</template>

<script>
import ApiErrorMessage from "./ApiErrorMessage.vue";
import ReviewTrendChart from "./charts/ReviewTrendChart.vue";
import RatingChart from "./charts/RatingChart.vue";
import SentimentChart from "./charts/SentimentChart.vue";
import CategoryChart from "./charts/CategoryChart.vue";
import { fetchApi } from "../api.js";
import { formatSyncTime } from "../utils/reviewDate.js";

export default {
    name: "SerpApiReviewViewer",
    components: { ApiErrorMessage, ReviewTrendChart, RatingChart, SentimentChart, CategoryChart },
    props: {
        dashboard: { type: Boolean, default: false }
    },

    data() {
        return {
            needsUnlock: false,
            locations: [],
            locationId: "",
            page: null,
            requestedPage: 1,
            isLoading: false,
            error: "",
            request: null,
            refreshTimer: null
        };
    },

    mounted() {
        this.loadLocations();
    },

    beforeUnmount() {
        this.request?.abort();
        clearTimeout(this.refreshTimer);
    },

    methods: {
        formatSyncTime,

        async requestGoogleData(path, query, update, silent = false) {
            this.request?.abort();
            const controller = new AbortController();
            const { signal } = controller;
            this.request = controller;
            this.isLoading = !silent;
            this.error = "";
            this.needsUnlock = false;

            try {
                const { data } = await fetchApi(path, { query, signal, credentials: "include" });
                if (!signal.aborted) {
                    update(data);
                }
            } catch (error) {
                if (!signal.aborted) {
                    this.error = error.message;
                    if (error.status === 401) {
                        this.needsUnlock = true;
                    }
                }
            } finally {
                if (!signal.aborted) {
                    this.isLoading = false;
                }
            }
        },

        loadLocations() {
            this.requestGoogleData("/serpapi/locations", {}, data => {
                this.locations = data;
                const preferred = this.$route.query.location;
                const preferredLocation = data.find(location => location.id === preferred);
                this.locationId = preferredLocation?.id ?? data.find(location => location.hasStoredData)?.id ?? data[0]?.id ?? "";
                if (this.locationId) this.loadReviews();
            });
        },

        loadReviews(pageNumber = 1, silent = false) {
            clearTimeout(this.refreshTimer);
            this.requestedPage = pageNumber;
            // อ่านชุดรีวิวที่ Backend เตรียมไว้โดยไม่ขอหน้าถัดไปจาก SerpApi
            const query = this.dashboard ? { includeCharts: "1" } : { page: pageNumber };
            this.requestGoogleData(`/serpapi/locations/${this.locationId}/review-set`, query, data => {
                this.page = data;
                if (data.waiting || data.fetchStatus?.status === "running") {
                    this.refreshTimer = setTimeout(() => this.loadReviews(pageNumber, true), 5000);
                }
            }, silent);
        },

        changeLocation(locationId) {
            this.request?.abort();
            clearTimeout(this.refreshTimer);
            this.locationId = locationId;
            this.page = null;
            this.isLoading = false;
            this.error = "";
            if (locationId) this.loadReviews();
        },

        retry() {
            if (this.locationId) {
                this.loadReviews(this.requestedPage);
            } else {
                this.loadLocations();
            }
        }
    }
};
</script>
