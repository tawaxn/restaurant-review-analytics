<template>
    <header
        class="flex h-20 items-center gap-3 border-b border-gray-200 bg-white px-6"
    >
        <button
            type="button"
            aria-label="Toggle sidebar"
            aria-controls="app-sidebar"
            :aria-expanded="!isSidebarCollapsed"
            class="cursor-pointer rounded-lg p-2 text-primary hover:bg-green-50 focus-visible:outline-primary"
            @click="$emit('toggle-sidebar')"
        >
            <Menu :size="22" aria-hidden="true" />
        </button>

        <span class="font-semibold text-primary">{{ pageTitle }}</span>
    </header>
</template>

<script>
import { Menu } from "lucide-vue-next";

export default {
    name: "Navbar",

    components: {
        Menu
    },

    props: {
        isSidebarCollapsed: {
            type: Boolean,
            default: false
        }
    },

    emits: ["toggle-sidebar"],

    computed: {
        pageTitle() {
            return this.$route.meta.title;
        }
    }
};
</script>
