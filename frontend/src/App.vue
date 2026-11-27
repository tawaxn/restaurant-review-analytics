<template>
    <div class="flex min-h-screen bg-background">

        <!-- เมนูด้านซ้าย -->
        <Sidebar :is-collapsed="isCollapsed" />

        <!-- พื้นที่ด้านขวา -->
        <div class="flex min-w-0 flex-1 flex-col">

            <!-- เมนูด้านบน -->
            <Navbar
                :is-sidebar-collapsed="isCollapsed"
                @toggle-sidebar="toggleSidebar"
            />

            <!-- แสดงเนื้อหาตาม Route -->
            <main class="flex-1">
                <RouterView />
            </main>

        </div>

    </div>
</template>

<script>
import Sidebar from "./components/Sidebar.vue";
import Navbar from "./components/Navbar.vue";

export default {
    name: "App",

    components: {
        Sidebar,
        Navbar
    },

    data() {
        return {
            // เริ่มแบบย่อบนจอเล็กเพื่อให้พื้นที่เนื้อหาพอสำหรับ Dashboard
            isCollapsed: window.matchMedia("(max-width: 639px)").matches
        };
    },

    methods: {
        toggleSidebar() {
            this.isCollapsed = !this.isCollapsed;
        }
    }
};
</script>
