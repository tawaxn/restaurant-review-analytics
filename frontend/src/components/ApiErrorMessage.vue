<template>
    <div role="alert" class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        <p>{{ message }}</p>
        <button
            type="button"
            class="cursor-pointer rounded-lg border border-red-200 bg-white px-3 py-2 font-medium hover:bg-red-100 focus-visible:outline-red-800"
            @click="$emit('retry')"
        >
            Try Again
        </button>
    </div>
</template>

<script>
export default {
    name: "ApiErrorMessage",

    props: {
        message: {
            type: String,
            required: true
        }
    },

    emits: ["retry"]
};
</script>
