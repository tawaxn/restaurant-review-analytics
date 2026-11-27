<template>
    <nav :aria-label="label" class="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4">
        <p role="status" class="text-sm text-text-secondary">
            Page {{ page }} of {{ totalPages }}
        </p>

        <div class="flex flex-wrap gap-2">
            <button
                type="button"
                :disabled="page <= 1"
                class="cursor-pointer rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-primary enabled:hover:bg-green-50 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50"
                @click="$emit('update:page', page - 1)"
            >
                Previous
            </button>
            <button
                type="button"
                :disabled="page >= totalPages"
                class="cursor-pointer rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-primary enabled:hover:bg-green-50 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50"
                @click="$emit('update:page', page + 1)"
            >
                Next
            </button>
        </div>
    </nav>
</template>

<script>
export default {
    name: "Pagination",

    // หน้าแม่กำหนดจำนวนหน้าและโหลดข้อมูล คอมโพเนนต์นี้ดูแลเฉพาะปุ่มเปลี่ยนหน้า
    props: {
        label: {
            type: String,
            default: "Reviews pagination"
        },
        page: {
            type: Number,
            required: true
        },
        totalPages: {
            type: Number,
            required: true
        }
    },

    emits: ["update:page"]
};
</script>
