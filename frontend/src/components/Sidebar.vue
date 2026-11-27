<template>
    <aside
        id="app-sidebar"
        class="flex min-h-screen shrink-0 flex-col bg-primary text-white transition-all duration-300"
        :class="isCollapsed ? 'w-20' : 'w-64'"
    >

        <!-- Logo และชื่อร้าน -->
        <div class="flex h-20 items-center gap-3 border-b border-white/20 px-5">

            <div v-if="!isCollapsed">
                <h1 class="text-xl font-bold">
                    Al Saray
                </h1>

                <p class="text-xs text-green-200">
                    Review Analytics
                </p>
            </div>

        </div>

        <nav aria-label="Main menu" class="flex-1 space-y-2 p-3">

            <p
                v-if="!isCollapsed"
                class="px-3 py-3 text-xs text-green-200"
            >
                MAIN MENU
            </p>

            <RouterLink
                v-for="menu in menus"
                :key="menu.name"
                :to="{ name: menu.name }"
                :title="menu.meta.title"
                class="flex items-center gap-3 rounded-lg p-3 transition-colors hover:bg-white/10"
                active-class="bg-white/20 text-gold"
                :class="{ 'justify-center': isCollapsed }"
            >

                <component
                    :is="menu.meta.menuIcon"
                    :size="21"
                    aria-hidden="true"
                    class="shrink-0"
                />

                <span v-if="!isCollapsed" class="text-sm">
                    {{ menu.meta.title }}
                </span>

            </RouterLink>

        </nav>

        <!-- Footer -->
        <div
            v-if="!isCollapsed"
            class="border-t border-white/20 p-4 text-xs text-green-200"
        >
            © 2026 Al Saray
        </div>

    </aside>
</template>

<script>
import {
    LayoutDashboard,
    MessageSquare,
    Settings
} from "lucide-vue-next";

export default {
    name: "Sidebar",

    components: {
        LayoutDashboard,
        MessageSquare,
        Settings
    },

    props: {
        isCollapsed: {
            type: Boolean,
            default: false
        }
    },

    computed: {
        menus() {
            return this.$router.options.routes.filter(route => route.meta?.menuIcon);
        }
    }
};
</script>
