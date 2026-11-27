<template>
    <section aria-labelledby="review-fetch-title" class="space-y-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h2 id="review-fetch-title" class="text-lg font-semibold text-text-primary">Manual Review Sync</h2>
        <p v-if="!analysisAllowed" class="text-sm text-text-secondary">
            Bulk fetching and analysis require authorization. An administrator can enable them in the backend after checking the usage rights.
        </p>
        <template v-else>
            <p class="text-sm text-text-secondary">{{ storageAllowed ? "Review sets are saved in MariaDB." : "Review sets are available until the backend restarts." }}</p>

            <div class="flex flex-wrap items-end gap-3">
                <div class="min-w-0 flex-1 basis-48">
                    <label for="fetch-branch" class="mb-2 block text-sm font-medium">Branch</label>
                    <select id="fetch-branch" v-model="branchId" :disabled="busy || !locations.length"
                        class="w-full rounded-lg border border-gray-300 p-2.5 focus:outline-primary disabled:opacity-60"
                        @change="changeBranch">
                        <option value="" disabled>Select a branch</option>
                        <option v-for="location in locations" :key="location.id" :value="location.id">{{ location.title }}</option>
                    </select>
                </div>
                <button v-if="storageAllowed" type="button" :disabled="!syncApproved || !branchId || busy || job?.status === 'running'"
                    class="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-secondary disabled:opacity-60"
                    @click="syncNow">
                    {{ busy === "sync" ? "Starting…" : "Sync Now" }}
                </button>
                <div>
                    <label for="fetch-page-size" class="mb-2 block text-sm font-medium">Reviews per page for full history</label>
                    <select id="fetch-page-size" v-model.number="pageSize" :disabled="!branchId || Boolean(busy) || job?.status === 'running'"
                        class="rounded-lg border border-gray-300 p-2.5 focus:outline-primary disabled:opacity-60" @change="plan = null">
                        <option :value="60">60 (default)</option>
                        <option :value="30">30 (retry with smaller pages)</option>
                    </select>
                </div>
                <button type="button" :disabled="!branchId || busy || job?.status === 'running'"
                    class="rounded-lg border border-primary px-4 py-2 text-sm font-semibold text-primary hover:bg-green-50 disabled:opacity-60"
                    @click="estimate">
                    {{ busy === "estimate" ? "Preparing estimate…" : "Fetch All Reviews" }}
                </button>
            </div>
            <p v-if="branchId && !plan && job?.status !== 'running'" class="text-sm text-text-secondary">
                Fetch All Reviews checks one review page to estimate usage. You then confirm the limit before fetching the remaining pages.
            </p>
            <p v-if="error" role="alert" class="text-sm text-red-700">{{ error }}</p>

            <form v-if="plan" class="space-y-3 rounded-lg bg-gray-50 p-4" @submit.prevent="start">
                <dl class="grid gap-2 text-sm sm:grid-cols-2">
                    <div><dt class="text-text-secondary">Reported reviews</dt><dd class="font-medium">{{ plan.totalReviewCount ?? "Unknown" }}</dd></div>
                    <div><dt class="text-text-secondary">Estimated review requests</dt><dd class="font-medium">{{ plan.estimatedRequests === null ? "Unknown" : `At least ${plan.estimatedRequests}` }}</dd></div>
                    <div><dt class="text-text-secondary">Estimated searches remaining</dt><dd class="font-medium">{{ plan.remainingSearches }}</dd></div>
                    <div><dt class="text-text-secondary">Estimated hourly allowance remaining</dt><dd class="font-medium">{{ plan.hourlyRemaining }}</dd></div>
                </dl>
                <p v-if="plan.estimatedRequests === null || plan.estimatedRequests > plan.maxRequests" class="text-sm text-yellow-900">
                    The available request limit may only cover part of this branch's reviews.
                </p>
                <div class="flex flex-wrap items-end gap-3">
                    <div>
                        <label for="fetch-request-limit" class="mb-2 block text-sm font-medium">Request limit (including the first page)</label>
                        <input id="fetch-request-limit" v-model.number="approvedRequests" type="number" required min="1" :max="plan.maxRequests"
                            :disabled="Boolean(busy)" class="w-36 rounded-lg border border-gray-300 bg-white p-2.5 focus:outline-primary" />
                    </div>
                    <button type="submit" :disabled="Boolean(busy)"
                        class="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-secondary disabled:opacity-60">
                        {{ busy === "start" ? "Starting…" : "Confirm and Fetch" }}
                    </button>
                </div>
            </form>

            <div v-if="job" class="space-y-2 rounded-lg border border-gray-200 p-4">
                <p class="font-semibold text-text-primary" role="status">{{ jobLabel }}</p>
                <progress v-if="job.totalReviewCount > 0 || job.status === 'running'"
                    :value="job.totalReviewCount > 0 ? Math.min(job.fetchedReviewCount, job.totalReviewCount) : undefined"
                    :max="job.totalReviewCount || undefined" aria-label="Review fetch progress" class="h-3 w-full accent-primary" />
                <p class="text-sm text-text-secondary">{{ job.fetchedReviewCount }} unique reviews checked<span v-if="job.totalReviewCount != null"> · {{ job.totalReviewCount }} reported for this branch</span></p>
                <p class="text-sm text-text-secondary">{{ job.requestsMade }} of {{ job.maxRequests }} allowed review requests · {{ job.pagesFetched }} pages</p>
                <p v-if="job.insertedCount != null" class="text-sm text-text-secondary">{{ job.insertedCount }} new · {{ job.updatedCount }} updated</p>
                <p v-if="job.message" class="text-sm text-yellow-900">{{ job.message }}</p>
                <p v-if="job.failedRequest" class="break-all text-sm text-text-secondary">
                    Failed request {{ job.failedRequest }}<span v-if="job.providerHttpStatus"> · SerpApi HTTP {{ job.providerHttpStatus }}</span><span v-if="job.providerSearchId"> · Search ID {{ job.providerSearchId }}</span>
                </p>
                <RouterLink v-if="job.status === 'complete' || job.status === 'partial'" :to="{ path: '/', query: { location: branchId } }"
                    class="text-sm font-semibold text-primary underline underline-offset-4">View Branch Dashboard</RouterLink>
            </div>
        </template>
    </section>
</template>

<script>
import { fetchApi } from "../api.js";

export default {
    name: "SerpApiBulkFetch",
    props: {
        analysisAllowed: { type: Boolean, required: true },
        storageAllowed: { type: Boolean, required: true },
        syncApproved: { type: Boolean, default: false }
    },
    data() {
        return { locations: [], branchId: "", pageSize: 60, plan: null, approvedRequests: 1, job: null, busy: "", error: "", request: null, poll: null };
    },
    computed: {
        jobLabel() {
            return { running: "Syncing reviews", complete: "Sync complete", partial: "Partial result", failed: "Sync failed", skipped: "Sync skipped" }[this.job?.status];
        }
    },
    mounted() {
        if (this.analysisAllowed) this.loadLocations();
    },
    beforeUnmount() {
        this.request?.abort();
        clearTimeout(this.poll);
    },
    methods: {
        async loadLocations() {
            const controller = new AbortController();
            this.request = controller;
            try {
                const { data } = await fetchApi("/serpapi/locations", { signal: controller.signal, credentials: "include" });
                this.locations = data;
            } catch (error) {
                if (!controller.signal.aborted) this.error = error.message;
            }
        },
        changeBranch() {
            clearTimeout(this.poll);
            this.request?.abort();
            this.request = new AbortController();
            this.plan = null;
            this.job = null;
            this.error = "";
            this.loadJob();
        },
        async loadJob() {
            const { signal } = this.request;
            try {
                const { data } = await this.branchRequest("fetch-job", { signal });
                if (!signal.aborted) {
                    this.job = data;
                    this.error = "";
                    if (data?.status === "running") this.schedulePoll();
                }
            } catch (error) {
                if (!signal.aborted) {
                    this.error = error.message;
                    if (this.job?.status === "running" && error.status !== 401 && error.status !== 403) this.schedulePoll();
                }
            }
        },
        schedulePoll() {
            // ตรวจความคืบหน้าจาก Backend เท่านั้น คำขอนี้ไม่กินโควตา SerpApi
            clearTimeout(this.poll);
            this.poll = setTimeout(() => this.loadJob(), 1000);
        },
        branchRequest(action, options) {
            return fetchApi(`/serpapi/locations/${this.branchId}/${action}`, { credentials: "include", ...options });
        },
        async estimate() {
            this.plan = null;
            await this.submit("estimate", "fetch-plan", { pageSize: this.pageSize }, data => {
                this.plan = data;
                const suggested = data.estimatedRequests === null ? data.maxRequests : Math.ceil(data.estimatedRequests * 1.25) + 2;
                this.approvedRequests = Math.min(data.maxRequests, suggested);
            });
        },
        async start() {
            await this.submit("start", "fetch-job", { planId: this.plan.id, approvedRequests: this.approvedRequests }, data => {
                this.plan = null;
                this.job = data;
                this.schedulePoll();
            });
        },
        async syncNow() {
            await this.submit("sync", "sync-now", {}, data => {
                this.plan = null;
                this.job = data;
                this.schedulePoll();
            });
        },
        async submit(action, endpoint, body, applyResult) {
            if (this.busy) return;
            const { signal } = this.request;
            this.busy = action;
            this.error = "";
            try {
                const { data } = await this.branchRequest(endpoint, { method: "POST", body, signal });
                if (!signal.aborted) applyResult(data);
            } catch (error) {
                if (!signal.aborted) this.error = error.message;
            } finally {
                if (!signal.aborted) this.busy = "";
            }
        }
    }
};
</script>
