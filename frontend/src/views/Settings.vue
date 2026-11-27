<template>
    <div class="space-y-6 p-6">
        <h1 class="text-3xl font-bold text-primary">Settings</h1>

        <p v-if="isLoading" role="status" class="text-sm text-text-secondary">Loading review access…</p>
        <ApiErrorMessage v-else-if="loadError" :message="loadError" @retry="loadStatus" />

        <section v-else-if="status" aria-labelledby="review-access-title" class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <h2 id="review-access-title" class="text-lg font-semibold text-text-primary">SerpApi Review Access</h2>
                <span class="rounded-full bg-gold/20 px-3 py-1 text-sm font-medium text-yellow-900">
                    {{ status.unlocked ? "Unlocked" : (status.configured ? "Locked" : "Not configured") }}
                </span>
            </div>

            <p v-if="!status.configured" class="mt-3 text-sm text-text-secondary">
                Set up SerpApi in the backend to enable Google Maps reviews.
            </p>
            <p v-if="message" role="alert" class="mt-3 text-sm text-red-700">{{ message }}</p>

            <template v-if="status.configured">
                <div v-if="status.unlocked" class="mt-5 flex flex-wrap items-center gap-3">
                    <RouterLink to="/" class="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-secondary">
                        Open Dashboard
                    </RouterLink>
                    <RouterLink to="/reviews" class="rounded-lg border border-primary px-4 py-2 text-sm font-medium text-primary hover:bg-green-50">
                        Browse Reviews
                    </RouterLink>
                    <button
                        type="button"
                        :disabled="isChangingAccess"
                        class="cursor-pointer rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-primary disabled:opacity-60"
                        @click="changeAccess(false)"
                    >
                        {{ isChangingAccess ? "Locking…" : "Lock Access" }}
                    </button>
                </div>
                <form v-else class="mt-5 max-w-sm space-y-2" @submit.prevent="changeAccess(true)">
                    <label for="serp-preview-password" class="block text-sm font-medium text-text-primary">
                        Admin Password
                    </label>
                    <input
                        id="serp-preview-password"
                        v-model="password"
                        type="password"
                        autocomplete="current-password"
                        required
                        maxlength="256"
                        :disabled="isChangingAccess"
                        class="w-full rounded-lg border border-gray-300 px-3 py-2 focus:outline-primary"
                    />
                    <button
                        type="submit"
                        :disabled="isChangingAccess"
                        class="cursor-pointer rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-secondary disabled:opacity-60"
                    >
                        {{ isChangingAccess ? "Unlocking…" : "Unlock Review Access" }}
                    </button>
                </form>
            </template>
        </section>

        <SerpApiSyncSettings v-if="status?.unlocked" :storage-allowed="status.storageAllowed" @approval="syncApproved = $event" />
        <SerpApiBulkFetch
            v-if="status?.unlocked"
            :analysis-allowed="status.bulkAnalysisAllowed"
            :storage-allowed="status.storageAllowed"
            :sync-approved="syncApproved"
        />
    </div>
</template>

<script>
import { fetchApi } from "../api.js";
import ApiErrorMessage from "../components/ApiErrorMessage.vue";
import SerpApiBulkFetch from "../components/SerpApiBulkFetch.vue";
import SerpApiSyncSettings from "../components/SerpApiSyncSettings.vue";

export default {
    name: "Settings",
    components: { ApiErrorMessage, SerpApiBulkFetch, SerpApiSyncSettings },

    data() {
        return {
            status: null,
            syncApproved: false,
            password: "",
            isLoading: true,
            isChangingAccess: false,
            loadError: "",
            message: "",
            request: null
        };
    },

    mounted() {
        this.loadStatus();
    },

    beforeUnmount() {
        this.request?.abort();
    },

    methods: {
        async loadStatus() {
            const controller = new AbortController();
            const { signal } = controller;
            this.request = controller;
            this.isLoading = true;
            this.loadError = "";
            try {
                const { data } = await fetchApi("/serpapi/status", { signal, credentials: "include" });
                if (!signal.aborted) this.status = data;
            } catch (error) {
                if (!signal.aborted) this.loadError = error.message;
            } finally {
                if (!signal.aborted) this.isLoading = false;
            }
        },

        async changeAccess(unlock) {
            if (this.isChangingAccess) return;

            const controller = new AbortController();
            const { signal } = controller;
            this.request = controller;
            this.isChangingAccess = true;
            this.message = "";
            const body = unlock ? { password: this.password } : undefined;
            this.password = "";
            try {
                // ใช้ session ผู้ดูแลสำหรับอนุมัติโควตาและสั่งซิงก์
                const { data } = await fetchApi("/serpapi/session", {
                    method: unlock ? "POST" : "DELETE", body, signal, credentials: "include"
                });
                if (!signal.aborted) {
                    this.status = { ...this.status, ...data };
                    if (!data.unlocked) this.syncApproved = false;
                }
            } catch (error) {
                if (!signal.aborted) {
                    this.message = error.message;
                    if (error.status === 401) this.status = { ...this.status, unlocked: false };
                }
            } finally {
                if (!signal.aborted) this.isChangingAccess = false;
            }
        }
    }
};
</script>
