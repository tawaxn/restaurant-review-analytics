<template>
    <div class="rounded-xl border border-gray-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md">

        <div class="flex items-center justify-between">

            <!-- ชื่อหัวข้อ -->
            <p class="text-sm font-medium text-text-secondary">
                {{ title }}
            </p>

            <!-- ไอคอน -->
            <div
                class="rounded-lg p-3"
                :class="iconClass"
            >
                <component :is="icon" :size="24" />
            </div>

        </div>

        <!-- ค่าสถิติ -->
        <h2 class="mt-3 text-3xl font-bold text-text-primary">
            {{ value }}
        </h2>

        <!-- คำอธิบาย -->
        <p class="mt-2 text-xs text-text-secondary">
            {{ description }}
        </p>

    </div>
</template>

<script>
import {
    MessageSquare,
    Star,
    MessageSquarePlus,
    ThumbsUp
} from "lucide-vue-next";

export default {
    name: "StatCard",

    components: {
        MessageSquare,
        Star,
        MessageSquarePlus,
        ThumbsUp
    },

    props: {
        title: {
            type: String,
            required: true
        },

        value: {
            type: [String, Number],
            required: true
        },

        description: {
            type: String,
            default: ""
        },

        icon: {
            type: String,
            required: true
        },

        iconClass: {
            type: String,
            default: "bg-green-100 text-primary"
        }
    }
};
</script>