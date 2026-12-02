import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
import HomeView from '../views/HomeView.vue';
import LobbyView from '../views/LobbyView.vue';
import GameView from '../views/GameView.vue';
import StudioView from '../views/StudioView.vue';
import AnalyticsView from '../views/AnalyticsView.vue';
import PracticeView from '../views/PracticeView.vue';

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'home',
    component: HomeView,
    meta: { title: '墨简研习 · 资料库大厅' },
  },
  {
    path: '/lobby',
    name: 'lobby',
    component: LobbyView,
    meta: { title: '墨简研习 · 共研讲堂' },
  },
  {
    path: '/game',
    alias: '/study',
    name: 'game',
    component: GameView,
    meta: { title: '墨简研习 · 研习答题' },
  },
  {
    path: '/studio',
    alias: '/extract',
    name: 'studio',
    component: StudioView,
    meta: { title: '墨简研习 · 资料解析工坊' },
  },
  {
    path: '/analytics',
    name: 'analytics',
    component: AnalyticsView,
    meta: { title: '墨简研习 · 掌握度分析' },
  },
  {
    path: '/practice',
    name: 'practice',
    component: PracticeView,
    meta: { title: '墨简研习 · 针对性强化练习' },
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/',
  },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

router.afterEach((to) => {
  if (to.meta.title && typeof to.meta.title === 'string') {
    document.title = to.meta.title;
  }
});

export default router;
