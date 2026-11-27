import { createRouter, createWebHistory } from "vue-router";

import Overview from "../views/Overview.vue";
import Reviews from "../views/Reviews.vue";
import Settings from "../views/Settings.vue";

// เก็บชื่อหน้าและไอคอนที่ Sidebar กับ Navbar ใช้ร่วมกัน
const routes = [
    {
        path: "/",
        name: "overview",
        component: Overview,
        meta: { title: "Dashboard", menuIcon: "LayoutDashboard" }
    },
    {
        path: "/reviews",
        name: "reviews",
        component: Reviews,
        meta: { title: "Reviews", menuIcon: "MessageSquare" }
    },
    {
        path: "/settings",
        name: "settings",
        component: Settings,
        meta: { title: "Settings", menuIcon: "Settings" }
    },
    {
        // พา URL เก่าและ URL ที่ไม่ตรงกับหน้าใดกลับไป Dashboard
        path: "/:pathMatch(.*)*",
        redirect: "/"
    }
];

// สร้าง Router
const router = createRouter({
    history: createWebHistory(),
    routes: routes
});

export default router;
