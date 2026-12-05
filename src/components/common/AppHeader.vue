<script setup lang="ts">
import { ref, computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  Sun,
  Moon,
  Volume2,
  VolumeX,
  ShieldAlert,
  BookOpen,
  Home,
  Search,
  ChevronDown,
} from 'lucide-vue-next';
import { useTheme } from '../../composables/useTheme';
import { useAuth } from '../../composables/useAuth';
import { sound } from '../../utils/audio';

const route = useRoute();
const router = useRouter();

const { themeMode, toggleTheme } = useTheme();
const { currentUser, isAuthenticated, trigger401, openLogin } = useAuth();

const isDark = computed(() => themeMode.value === 'dark');
const isMuted = ref(sound.getIsMuted());
// 严格放置于 dev 参数开关之后，避免日常浏览与评审误出
const isDev = computed(() => Boolean(import.meta.env.DEV && route.query.dev === '1'));

interface NavTab {
  name: string;
  path: string;
  aliases?: string[];
  exact?: boolean;
}

const NAV_TABS: NavTab[] = [
  { name: '资料库大厅', path: '/', aliases: ['/game', '/study'], exact: true },
  { name: '资料解析工坊', path: '/studio', aliases: ['/extract'] },
  { name: '掌握度分析', path: '/analytics' },
  { name: '强化练习', path: '/practice' },
  { name: '关于研习', path: '/lobby' },
];

const isTabActive = (tab: NavTab): boolean => {
  if (route.path === tab.path) return true;
  if (tab.aliases && tab.aliases.includes(route.path)) return true;
  if (!tab.exact && tab.path !== '/' && route.path.startsWith(tab.path)) return true;
  return false;
};

const handleNavClick = (tab: NavTab) => {
  if (route.path === tab.path) return;
  sound.playPaperRustle();
  router.push(tab.path);
};

const handleGoHome = () => {
  if (route.path === '/') return;
  sound.playPaperRustle();
  router.push('/');
};

const handleToggleAudio = () => {
  const muted = sound.toggleMute();
  isMuted.value = muted;
  if (!muted) {
    sound.startAmbientMystery();
  }
};
</script>

<template>
  <header
    class="h-16 px-4 sm:px-6 lg:px-8 gap-2 lg:gap-4 border-b border-theme-border bg-theme-card/95 flex items-center justify-between shrink-0 sticky top-0 z-40 backdrop-blur-md transition-colors duration-300 font-serif select-none"
  >
    <!-- Left: Brand Logo & Title -->
    <div class="flex items-center gap-2.5 sm:gap-3 shrink-0">
      <button
        type="button"
        @click="handleGoHome"
        class="flex items-center gap-2.5 text-left group cursor-pointer"
        title="墨简研习 · 返回资料库大厅"
      >
        <div
          class="w-8 h-8 sm:w-9 sm:h-9 rounded-none border border-theme-accent/30 bg-theme-accent/10 text-theme-accent flex items-center justify-center shadow-xs shrink-0 font-serif font-black text-sm group-hover:bg-theme-accent group-hover:text-theme-on-accent transition-colors"
        >
          <BookOpen class="w-4 h-4" />
        </div>
        <div>
          <div class="flex items-center gap-1.5">
            <span class="font-serif font-black text-sm sm:text-base text-theme-ink tracking-wide leading-none block">
              墨简研习
            </span>
            <span class="hidden xl:inline font-serif font-bold text-xs text-theme-accent">
              · DocuLearn
            </span>
          </div>
          <span class="text-[11px] font-serif tracking-widest text-theme-muted mt-0.5 block">
            研读 · 逐解 · 掌握 · 追溯
          </span>
        </div>
      </button>
    </div>

    <!-- Center: Global Nav Tabs (Warm Pill Style) -->
    <nav class="nav-no-scrollbar flex items-center gap-1 lg:gap-1.5 overflow-x-auto py-1 px-1 text-xs sm:text-sm font-serif min-w-0">
      <button
        v-for="tab in NAV_TABS"
        :key="tab.path"
        type="button"
        @click="handleNavClick(tab)"
        class="flex items-center gap-1 px-2 lg:px-3 py-1.5 rounded-none transition-all cursor-pointer shrink-0 whitespace-nowrap"
        :class="[
          isTabActive(tab)
            ? 'font-bold bg-theme-card-subtle text-theme-accent shadow-xs'
            : 'text-theme-muted hover:text-theme-ink hover:bg-theme-surface/50'
        ]"
      >
        <Home v-if="tab.path === '/'" class="w-3.5 h-3.5" />
        <span>{{ tab.name }}</span>
      </button>
    </nav>

    <!-- Right: Search, Theme, Sound, Simulated 401 & User Avatar -->
    <div class="flex items-center gap-2 sm:gap-3 shrink-0">
      <!-- Search Shortcut Icon -->
      <button
        type="button"
        @click="sound.playPaperRustle(); router.push('/#study-materials-section');"
        class="p-2 rounded-none border border-theme-border bg-theme-surface hover:bg-theme-card-subtle text-theme-muted hover:text-theme-accent transition cursor-pointer flex items-center justify-center"
        title="全库检索"
      >
        <Search class="w-3.5 h-3.5" />
      </button>

      <!-- Theme Switcher Pill -->
      <div
        class="p-1 rounded-none border border-theme-border bg-theme-surface flex items-center gap-1 transition-all shadow-xs shrink-0"
        title="全局主题切换：暗夜书房 / 白昼手稿"
      >
        <button
          type="button"
          @click="if (isDark) toggleTheme();"
          class="portal-theme-switch-btn"
          :class="{ 'is-active': !isDark }"
          title="切换为白昼手稿羊皮纸风格（全平台同步）"
        >
          <Sun class="w-3.5 h-3.5" />
          <span class="hidden sm:inline">白昼</span>
        </button>
        <button
          type="button"
          @click="if (!isDark) toggleTheme();"
          class="portal-theme-switch-btn"
          :class="{ 'is-active': isDark }"
          title="切换为暗夜夜读台灯风格（全平台同步）"
        >
          <Moon class="w-3.5 h-3.5" />
          <span class="hidden sm:inline">暗夜</span>
        </button>
      </div>

      <!-- Soundscape Ambient Toggle -->
      <button
        type="button"
        @click="handleToggleAudio"
        class="p-2 rounded-none border border-theme-border bg-theme-surface hover:bg-theme-card-subtle text-theme-muted hover:text-theme-accent transition cursor-pointer hidden sm:flex items-center justify-center"
        :title="isMuted ? '开启书房专注声景' : '静音'"
      >
        <VolumeX v-if="isMuted" class="w-4 h-4 opacity-50" />
        <Volume2 v-else class="w-4 h-4 text-theme-accent animate-pulse" />
      </button>

      <!-- Simulated 401 Unauthorized Trigger Button (Visible only in dev mode) -->
      <button
        v-if="isDev"
        type="button"
        @click="trigger401('用户在全局顶栏主动触发 401 模拟：研学认证凭证过期，请重新登录学案手札。')"
        class="portal-sim-btn hidden xl:flex"
        title="[DEV调试] 模拟凭证过期"
      >
        <ShieldAlert class="w-3.5 h-3.5 shrink-0" />
        <span class="hidden xl:inline font-serif font-bold text-[11px]">模拟凭证过期</span>
      </button>

      <!-- User Profile Avatar Stamp (Unified Brand Seal) -->
      <button
        type="button"
        @click="openLogin"
        class="flex items-center gap-1.5 pl-1 pr-2 py-0.5 rounded-none border border-theme-border/60 bg-theme-surface hover:border-theme-accent transition cursor-pointer active:scale-95 shadow-xs"
        :title="isAuthenticated ? `当前研学身份：${currentUser?.name} (${currentUser?.badgeNo}) - 点击管理会话` : '点击登录以同步后端真实讲义库'"
      >
        <div
          class="w-6 h-6 rounded-none bg-theme-accent text-theme-on-accent flex items-center justify-center text-xs shrink-0 font-serif font-bold shadow-xs"
        >
          {{ isAuthenticated ? (currentUser?.initials || '学') : '登' }}
        </div>
        <span class="hidden md:inline text-xs font-serif font-bold text-theme-ink max-w-20 truncate">
          {{ isAuthenticated ? (currentUser?.name || currentUser?.badgeNo) : '请登录' }}
        </span>
        <ChevronDown class="w-3 h-3 text-theme-muted" />
      </button>
    </div>
  </header>
</template>

<style scoped>
@reference "../../index.css";

.portal-theme-switch-btn {
  @apply px-2.5 sm:px-3 py-1 rounded-none flex items-center gap-1.5 transition text-xs font-serif font-bold cursor-pointer text-theme-muted hover:text-theme-ink;
}

.portal-theme-switch-btn.is-active {
  @apply bg-theme-accent text-theme-on-accent shadow-xs;
}

.portal-sim-btn {
  @apply flex items-center gap-1.5 px-2.5 py-1 rounded-none border border-theme-accent/30 bg-theme-accent/15 text-theme-accent hover:bg-theme-accent/25 text-xs font-mono transition cursor-pointer active:scale-95 shadow-xs;
}

.portal-profile-btn {
  @apply flex items-center gap-2 px-2 py-1 rounded-none border border-theme-border bg-theme-surface text-theme-ink hover:border-theme-accent transition cursor-pointer active:scale-95 shadow-xs;
}

.nav-no-scrollbar {
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.nav-no-scrollbar::-webkit-scrollbar {
  display: none;
}
</style>
