<template>
    <div class="space-y-6 p-6">
        <h1 class="text-3xl font-bold text-primary">Reviews</h1>

        <div v-if="needsUnlock" class="space-y-3 rounded-xl border border-gray-200 bg-white p-5 text-sm shadow-sm">
            <p>Unlock review access in Settings.</p>
            <RouterLink to="/settings" class="font-semibold text-primary underline underline-offset-4">Open Settings</RouterLink>
        </div>

        <template v-else>
            <section v-if="locationsLoaded" aria-label="Review filters" class="space-y-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
                <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <div class="sm:col-span-2">
                        <label for="reviews-search" class="mb-2 block text-sm font-medium">Search Reviews</label>
                        <div class="relative">
                            <Search aria-hidden="true" :size="17" class="pointer-events-none absolute left-3 top-3 text-text-secondary" />
                            <input id="reviews-search" v-model="filters.search" type="search" maxlength="200" placeholder="Customer name or review comment"
                                class="w-full rounded-lg border border-gray-300 py-2.5 pl-9 pr-3 text-sm focus:outline-primary" @input="scheduleSearch" />
                        </div>
                    </div>
                    <div>
                        <label for="reviews-branch" class="mb-2 block text-sm font-medium">Branch</label>
                        <select id="reviews-branch" v-model="filters.branchId" class="w-full rounded-lg border border-gray-300 p-2.5 text-sm focus:outline-primary" @change="loadReviews()">
                            <option value="">All Branches</option>
                            <option v-for="location in locations" :key="location.id" :value="location.id">{{ location.title }}</option>
                        </select>
                    </div>
                    <div>
                        <label for="reviews-rating" class="mb-2 block text-sm font-medium">Rating</label>
                        <select id="reviews-rating" v-model="filters.rating" class="w-full rounded-lg border border-gray-300 p-2.5 text-sm focus:outline-primary" @change="loadReviews()">
                            <option value="">All Ratings</option>
                            <option v-for="rating in [5, 4, 3, 2, 1]" :key="rating" :value="rating">{{ rating }} {{ rating === 1 ? "Star" : "Stars" }}</option>
                        </select>
                    </div>
                    <div>
                        <label for="reviews-sentiment" class="mb-2 block text-sm font-medium">Sentiment</label>
                        <select id="reviews-sentiment" v-model="filters.sentiment" class="w-full rounded-lg border border-gray-300 p-2.5 text-sm focus:outline-primary" @change="loadReviews()">
                            <option value="">All Sentiments</option>
                            <option value="Positive">Positive</option>
                            <option value="Neutral">Neutral</option>
                            <option value="Negative">Negative</option>
                        </select>
                    </div>
                    <div>
                        <label for="reviews-start-date" class="mb-2 block text-sm font-medium">From Date</label>
                        <input id="reviews-start-date" v-model="filters.startDate" type="date" min="1000-01-01" :max="filters.endDate || '9999-12-31'"
                            :aria-invalid="dateRangeError ? 'true' : undefined" :aria-describedby="dateRangeError ? 'reviews-date-error' : undefined"
                            class="w-full rounded-lg border border-gray-300 p-2.5 text-sm focus:outline-primary" @change="loadReviews()" />
                    </div>
                    <div>
                        <label for="reviews-end-date" class="mb-2 block text-sm font-medium">To Date</label>
                        <input id="reviews-end-date" v-model="filters.endDate" type="date" :min="filters.startDate || '1000-01-01'" max="9999-12-31"
                            :aria-invalid="dateRangeError ? 'true' : undefined" :aria-describedby="dateRangeError ? 'reviews-date-error' : undefined"
                            class="w-full rounded-lg border border-gray-300 p-2.5 text-sm focus:outline-primary" @change="loadReviews()" />
                    </div>
                    <div>
                        <label for="reviews-sort" class="mb-2 block text-sm font-medium">Sort by Date</label>
                        <select id="reviews-sort" v-model="filters.sort" class="w-full rounded-lg border border-gray-300 p-2.5 text-sm focus:outline-primary" @change="loadReviews()">
                            <option value="newest">Newest First</option>
                            <option value="oldest">Oldest First</option>
                        </select>
                    </div>
                </div>
                <p v-if="dateRangeError" id="reviews-date-error" role="alert" class="text-sm text-red-700">{{ dateRangeError }}</p>
                <button v-if="hasFilters" type="button" class="rounded-lg border border-primary px-3 py-2 text-sm font-semibold text-primary hover:bg-green-50 focus-visible:outline-primary" @click="resetFilters">
                    Reset Filters
                </button>
            </section>

            <p v-if="isLoading" role="status" class="text-sm text-text-secondary">Loading reviews…</p>
            <ApiErrorMessage v-else-if="error" :message="error" @retry="retry" />
            <section v-else-if="result && !dateRangeError" aria-label="Review results" class="space-y-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
                <div class="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <p role="status" class="font-medium tabular-nums text-text-primary">{{ resultCount }}</p>
                    <p class="text-text-secondary">Last Sync Time <time :datetime="result.lastSyncAt">{{ formatSyncTime(result.lastSyncAt) }}</time></p>
                </div>
                <ReviewTable :reviews="result.reviews" show-details @view-review="selectedReview = $event" />
                <Pagination v-if="result.pagination.totalPages > 1" :page="result.pagination.page" :total-pages="result.pagination.totalPages" @update:page="loadReviews" />
            </section>
        </template>

        <ReviewDetailsDialog v-if="selectedReview" :review="selectedReview" @close="selectedReview = null" />
    </div>
</template>

<script>
import { Search } from "lucide-vue-next";
import { fetchApi } from "../api.js";
import ApiErrorMessage from "../components/ApiErrorMessage.vue";
import Pagination from "../components/Pagination.vue";
import ReviewDetailsDialog from "../components/ReviewDetailsDialog.vue";
import ReviewTable from "../components/ReviewTable.vue";
import { formatSyncTime } from "../utils/reviewDate.js";

function defaultFilters() {
    return { search: "", branchId: "", rating: "", sentiment: "", startDate: "", endDate: "", sort: "newest" };
}

export default {
    name: "Reviews",
    components: { ApiErrorMessage, Pagination, ReviewDetailsDialog, ReviewTable, Search },
    data() {
        return {
            filters: defaultFilters(), locations: [], locationsLoaded: false, result: null, selectedReview: null,
            isLoading: true, needsUnlock: false, error: "", requestedPage: 1, request: null, searchTimer: null
        };
    },
    computed: {
        dateRangeError() {
            const { startDate, endDate } = this.filters;
            return startDate && endDate && startDate > endDate ? "From Date must be on or before To Date." : "";
        },
        hasFilters() {
            const defaults = defaultFilters();
            return Object.keys(defaults).some(key => this.filters[key] !== defaults[key]);
        },
        resultCount() {
            const { pagination, reviews } = this.result;
            if (!pagination.total) return "0 reviews";
            const first = (pagination.page - 1) * pagination.pageSize + 1;
            return `Showing ${first}–${first + reviews.length - 1} of ${pagination.total.toLocaleString("en-US")} reviews`;
        }
    },
    watch: {
        "$route.query.location"(location) {
            if (this.$route.name === "reviews" && this.locationsLoaded) {
                this.filters.branchId = this.knownBranch(location);
                this.loadReviews();
            }
        }
    },
    mounted() {
        this.loadLocations();
    },
    beforeUnmount() {
        clearTimeout(this.searchTimer);
        this.request?.abort();
    },
    methods: {
        formatSyncTime,
        knownBranch(branchId) {
            return this.locations.some(location => location.id === branchId) ? branchId : "";
        },
        async requestData(path, query, update) {
            this.request?.abort();
            const controller = new AbortController();
            this.request = controller;
            const { signal } = controller;
            this.isLoading = true;
            this.error = "";
            this.needsUnlock = false;
            try {
                const { data } = await fetchApi(path, { query, signal, credentials: "include" });
                if (!signal.aborted) update(data);
            } catch (error) {
                if (!signal.aborted) {
                    this.needsUnlock = error.status === 401;
                    this.error = error.message;
                }
            } finally {
                if (!signal.aborted) this.isLoading = false;
            }
        },
        loadLocations() {
            this.requestData("/serpapi/locations", {}, data => {
                this.locations = data;
                this.filters.branchId = this.knownBranch(this.$route.query.location);
                this.locationsLoaded = true;
                this.loadReviews();
            });
        },
        loadReviews(page = 1) {
            clearTimeout(this.searchTimer);
            this.requestedPage = page;
            if (this.dateRangeError) {
                this.request?.abort();
                this.isLoading = false;
                this.error = "";
                return;
            }
            this.requestData("/serpapi/reviews", { ...this.filters, page }, data => {
                this.result = data;
            });
        },
        scheduleSearch() {
            // รอให้พิมพ์เสร็จและยกเลิกคำขอเดิม เพื่อให้ผลตอบกลับตรงกับคำค้นล่าสุด
            clearTimeout(this.searchTimer);
            this.request?.abort();
            this.isLoading = true;
            this.searchTimer = setTimeout(() => this.loadReviews(), 300);
        },
        resetFilters() {
            this.filters = defaultFilters();
            this.loadReviews();
        },
        retry() {
            if (this.locationsLoaded) this.loadReviews(this.requestedPage);
            else this.loadLocations();
        }
    }
};
</script>
