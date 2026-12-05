<script setup lang="ts">
import { computed, onMounted, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import StorySubtitleBar from './components/panels/StorySubtitleBar.vue';
import DetectiveLoginModal from './components/modals/DetectiveLoginModal.vue';
import DossierBackground from './components/common/DossierBackground.vue';
import AppHeader from './components/common/AppHeader.vue';
import ActiveStudyBar from './components/common/ActiveStudyBar.vue';
import { useTheme } from './composables/useTheme';
import { useGameState } from './composables/useGameState';
import { createInitialRoom, advanceGamePhase } from './game/engine';
import { useAuth } from './composables/useAuth';
import { useStudyContext } from './composables/useStudyContext';

const route = useRoute();
const router = useRouter();
const { themeMode, toggleTheme } = useTheme();
const { storySubtitle, roomState } = useGameState();
const { openLogin, verifySession, isAuthenticated, currentUser } = useAuth();
const { bindUser, ensureCatalog, resetStudyContext } = useStudyContext();

// 答题研读沉浸模式下隐藏顶栏，独占全屏物理书本视野
const isFocusMode = computed(() => route.path === '/game' || route.path === '/study');

// 在子工作区展示全局「当前在读」上下文条（大厅本身已有「继续研读」主横条）
const showActiveStudyBar = computed(
  () => !isFocusMode.value && isAuthenticated.value && route.path !== '/'
);

// 实体书本工作台模式 (包含资料解析工坊、研习答题、强化练习)
const isBookWorkspace = computed(() => {
  return ['/studio', '/extract', '/practice', '/study', '/game'].includes(route.path);
});

// 随登录态与账号切换同步全局研习上下文
watch(
  [isAuthenticated, () => currentUser.value?.id],
  ([authed, uid]) => {
    if (authed && uid) {
      bindUser(uid);
      void ensureCatalog().catch(() => {});
    } else {
      resetStudyContext();
    }
  },
  { immediate: true }
);

onMounted(() => {
  const params = new URLSearchParams(window.location.search);
  const themeParam = params.get('theme');
  if (themeParam === 'light' || themeParam === 'dark') {
    themeMode.value = themeParam;
  }
  if (params.get('autostart') === '1') {
    const room = createInitialRoom('room_autostart', '研习学长', true);
    const adv = advanceGamePhase(room);
    roomState.value = adv;
    router.replace('/game');
  }
  if (params.get('login') === '1') {
    openLogin();
  } else {
    void verifySession();
  }
});
</script>

<template>
  <div
    class="flex flex-col font-serif selection:bg-theme-accent/30 selection:text-theme-ink text-theme-ink bg-theme-desk transition-colors duration-500 relative"
    :class="isBookWorkspace ? 'h-screen h-dvh overflow-hidden w-full' : 'min-h-screen w-full'"
  >
    <!-- 全局沉浸式书案与牛皮纸手稿底衬 -->
    <DossierBackground :fixed="true" variant="dual" />

    <!-- Universal Floating Story Subtitle Banner -->
    <StorySubtitleBar
      :message="storySubtitle"
      @dismiss="storySubtitle = null"
    />

    <!-- Global Persistent App Header with Navigation Tabs (沉浸研学答题模式下隐藏) -->
    <AppHeader v-if="!isFocusMode" class="shrink-0" />

    <!-- Global Active Study Book Context Bar (子工作区常驻当前在读书目与一键换书) -->
    <ActiveStudyBar v-if="showActiveStudyBar" />

    <!-- Routed Views -->
    <main class="relative z-10 flex-1 flex flex-col min-h-0 overflow-hidden">
      <router-view />
    </main>

    <!-- Global Detective Auth & 401 Credential Verification Modal -->
    <DetectiveLoginModal
      :themeMode="themeMode"
      @toggleTheme="toggleTheme"
    />
  </div>
</template>
