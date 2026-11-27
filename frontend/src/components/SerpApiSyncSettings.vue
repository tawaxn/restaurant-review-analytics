<template>
    <section aria-labelledby="automatic-sync-title" class="space-y-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <h2 id="automatic-sync-title" class="text-lg font-semibold text-text-primary">Automatic Sync</h2>
        <p v-if="!storageAllowed" class="text-sm text-text-secondary">Automatic sync is unavailable while MariaDB review storage is disabled.</p>
        <p v-if="busy === 'load'" role="status" class="text-sm text-text-secondary">Loading schedule…</p>
        <p v-if="error" role="alert" class="text-sm text-red-700">{{ error }}</p>
        <button v-if="error && !schedule" type="button" class="text-sm font-semibold text-primary underline" @click="load">Retry</button>

        <template v-if="schedule">
            <dl class="flex flex-wrap gap-x-8 gap-y-2 text-sm">
                <div><dt class="text-text-secondary">Status</dt><dd class="font-medium">{{ schedule.settings?.enabled ? "Enabled" : "Paused" }}</dd></div>
                <div><dt class="text-text-secondary">Daily schedule</dt><dd class="font-medium">00:00 Bangkok time</dd></div>
                <div><dt class="text-text-secondary">Next sync</dt><dd class="font-medium">{{ formatSyncTime(schedule.nextSyncAt) }}</dd></div>
            </dl>
            <form class="space-y-4" @submit.prevent="save(true)">
                <div class="grid max-w-xl gap-3 sm:grid-cols-2">
                    <div>
                        <label for="sync-initial-limit" class="mb-2 block text-sm font-medium">Initial request limit per branch</label>
                        <input id="sync-initial-limit" v-model.number="initialLimit" type="number" min="1" :max="schedule.maxRequestLimit" required
                            :disabled="Boolean(busy)" class="w-full rounded-lg border border-gray-300 p-2.5 focus:outline-primary" />
                    </div>
                    <div>
                        <label for="sync-daily-limit" class="mb-2 block text-sm font-medium">Update request limit per branch</label>
                        <input id="sync-daily-limit" v-model.number="dailyLimit" type="number" min="1" :max="schedule.maxRequestLimit" required
                            :disabled="Boolean(busy)" class="w-full rounded-lg border border-gray-300 p-2.5 focus:outline-primary" />
                    </div>
                </div>
                <p v-if="initialLimit > 0 && dailyLimit > 0" class="text-sm text-text-secondary">
                    Across {{ schedule.branchCount }} branches, up to {{ initialLimit * schedule.branchCount }} review requests for the initial sync
                    and {{ dailyLimit * schedule.branchCount }} per scheduled update, subject to available quota.
                </p>
                <label class="flex items-start gap-2 text-sm text-text-primary">
                    <input v-model="confirmed" type="checkbox" required :disabled="Boolean(busy)" class="mt-0.5 accent-primary" />
                    I approve these limits and any initial sync that still needs to run.
                </label>
                <div class="flex flex-wrap gap-2">
                    <button type="submit" :disabled="Boolean(busy) || !confirmed" class="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-secondary disabled:opacity-60">
                        {{ schedule.settings?.enabled ? "Save Approved Limits" : "Approve and Enable" }}
                    </button>
                    <button v-if="schedule.settings?.enabled" type="button" :disabled="Boolean(busy)"
                        class="rounded-lg border border-primary px-4 py-2 text-sm font-semibold text-primary hover:bg-green-50 disabled:opacity-60" @click="save(false)">
                        Pause Automatic Sync
                    </button>
                </div>
            </form>
        </template>
    </section>
</template>

<script>
import { fetchApi } from "../api.js";
import { formatSyncTime } from "../utils/reviewDate.js";

export default {
    name: "SerpApiSyncSettings",
    props: { storageAllowed: { type: Boolean, required: true } },
    emits: ["approval"],
    data() {
        return { schedule: null, initialLimit: "", dailyLimit: "", confirmed: false, busy: "", error: "", request: null };
    },
    mounted() {
        if (this.storageAllowed) this.load();
    },
    beforeUnmount() {
        this.request?.abort();
    },
    methods: {
        formatSyncTime,
        load() {
            return this.update("load");
        },
        save(enabled) {
            const { initialLimit, dailyLimit, confirmed } = this;
            return this.update("save", { enabled, initialLimit, dailyLimit, confirmed });
        },
        async update(action, body) {
            if (this.busy) return;
            const controller = new AbortController();
            const { signal } = controller;
            this.request = controller;
            this.busy = action;
            this.error = "";
            try {
                const { data } = await fetchApi("/serpapi/sync-settings", {
                    method: body ? "PUT" : "GET", body, signal, credentials: "include"
                });
                if (!signal.aborted) {
                    this.schedule = data;
                    this.initialLimit = data.settings?.initialLimit ?? "";
                    this.dailyLimit = data.settings?.dailyLimit ?? "";
                    this.confirmed = false;
                    this.$emit("approval", Boolean(data.settings));
                }
            } catch (error) {
                if (!signal.aborted) this.error = error.message;
            } finally {
                if (!signal.aborted) this.busy = "";
            }
        }
    }
};
</script>
