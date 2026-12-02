<script setup lang="ts">
import { ref, computed } from 'vue';
import scholarDeskDarkBg from '../../assets/images/scholar_desk_dark_bg.jpg';
import scholarDeskLightBg from '../../assets/images/scholar_desk_light_bg.jpg';
import { useAuth, type DetectiveUser } from '../../composables/useAuth';
import { sound } from '../../utils/audio';
import {
  Eye,
  EyeOff,
  Sun,
  Moon,
  Volume2,
  VolumeX,
  X,
  ShieldAlert,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  BookOpen,
  FileCheck2,
  Sparkles,
} from 'lucide-vue-next';

interface Props {
  themeMode?: 'dark' | 'light';
}

const props = withDefaults(defineProps<Props>(), {
  themeMode: 'dark',
});

const emit = defineEmits<{
  (e: 'toggleTheme'): void;
  (e: 'success', user: DetectiveUser): void;
}>();

const {
  currentUser,
  is401Expired,
  expiredReason,
  isLoginModalOpen,
  loginWithCredentials,
  registerUser,
  closeLogin,
} = useAuth();

// 表单模式：登录 (login) | 注册 (register)
const authMode = ref<'login' | 'register'>('login');

const badgeInput = ref('admin');
const passcodeInput = ref('');
const nicknameInput = ref('');
const showPassword = ref(false);
const rememberMe = ref(true);
const isLoading = ref(false);
const errorMessage = ref('');
const successMessage = ref('');
const isMuted = ref(sound.getIsMuted());

const fillDemoAccount = () => {
  sound.playPaperRustle();
  badgeInput.value = 'demo_student';
  passcodeInput.value = '123456';
  nicknameInput.value = '研习生 · 墨白';
  errorMessage.value = '';
  successMessage.value = '已填入演示学员凭证，点击下方按钮即可登录！';
};

const isDark = computed(() => props.themeMode === 'dark');

// ─────────────────────────────────────────────────
// 计算样式：严格遵循 SKILL.md 双主题与纸面 Token 规范
// ─────────────────────────────────────────────────

/** 全屏学者书桌背景：白昼为暖浅实木案台，暗夜为台灯书斋 */
const deskBgStyle = computed(() => ({
  backgroundImage: `url(${isDark.value ? scholarDeskDarkBg : scholarDeskLightBg})`,
  backgroundSize: 'cover',
  backgroundPosition: 'center',
}));

// ── 纸面墨水字迹色彩（严格对应 SKILL.md 纸面 Token，对比度 ≥ 4.5:1，暗夜超高对比度清晰化） ──

const inkText = computed(() => (isDark.value ? '#FAF4EC' : '#2B2016'));
const inkMuted = computed(() => (isDark.value ? '#DDD0BD' : '#4A3822'));
const inkFaint = computed(() => (isDark.value ? '#C2AF94' : '#6B5539'));
const inkLine = computed(() => (isDark.value ? 'rgba(212, 162, 68, 0.45)' : 'rgba(60, 36, 16, 0.38)'));

const dashedBorderStyle = computed(() => ({
  borderTopStyle: 'dashed' as const,
  borderTopColor: inkLine.value,
  borderTopWidth: '1px',
}));

const placeholderColor = computed(() => (
  isDark.value ? 'rgba(225, 210, 190, 0.55)' : 'rgba(74, 56, 34, 0.55)'
));

// ── 交互方法 ──

const handleToggleAudio = () => {
  isMuted.value = sound.toggleMute();
};

const switchMode = (mode: 'login' | 'register') => {
  sound.playPaperRustle();
  authMode.value = mode;
  errorMessage.value = '';
  successMessage.value = '';
};

const handleSubmit = async () => {
  if (!badgeInput.value.trim()) {
    sound.playHeartbeatTick();
    errorMessage.value = authMode.value === 'login' ? '请输入学号 / 研习账号。' : '请设置学号 / 研习账号。';
    return;
  }
  if (!passcodeInput.value.trim()) {
    sound.playHeartbeatTick();
    errorMessage.value = '请输入研习密码。';
    return;
  }

  isLoading.value = true;
  errorMessage.value = '';
  successMessage.value = '';

  try {
    if (authMode.value === 'login') {
      const result = await loginWithCredentials(badgeInput.value, passcodeInput.value);
      if (result.success) {
        successMessage.value = result.message;
        if (currentUser.value) emit('success', currentUser.value);
      } else {
        sound.playHeartbeatTick();
        errorMessage.value = result.message;
      }
    } else {
      const result = await registerUser(badgeInput.value, passcodeInput.value, nicknameInput.value);
      if (result.success) {
        successMessage.value = result.message;
        if (currentUser.value) emit('success', currentUser.value);
      } else {
        sound.playHeartbeatTick();
        errorMessage.value = result.message;
      }
    }
  } catch (err: any) {
    errorMessage.value = err?.message || '通行认证响应异常，请重试。';
  } finally {
    isLoading.value = false;
  }
};
</script>

<template>
  <div
    v-if="isLoginModalOpen"
    class="fixed inset-0 z-50 flex flex-col font-serif overflow-hidden animate-fade-in"
  >
    <!-- ── 全屏背景：研学书桌 + 柔和暗角 ── -->
    <div class="fixed inset-0 bg-cover bg-center pointer-events-none transition-all duration-500" :style="deskBgStyle">
      <div
        class="absolute inset-0 bg-theme-desk/85 backdrop-blur-xs transition-colors duration-500"
      />
    </div>

    <!-- ── 全站统一品牌顶栏 ── -->
    <header
      class="relative z-30 h-14 px-6 sm:px-10 border-b border-theme-border bg-theme-card/95 flex items-center justify-between shrink-0 backdrop-blur-md transition-colors duration-300"
    >
      <div class="flex items-center gap-3">
        <div
          class="w-8 h-8 rounded-lg border border-theme-border bg-theme-surface text-theme-accent flex items-center justify-center shrink-0 shadow-xs transition-colors"
        >
          <BookOpen class="w-4 h-4" />
        </div>
        <div>
          <span class="font-serif font-black text-sm tracking-wide text-theme-ink">墨简研习 · DocuLearn</span>
          <span class="ml-2 text-xs font-serif text-theme-muted">· 智能学案与溯源研习</span>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <div class="p-0.5 rounded-full border border-theme-border bg-theme-surface flex items-center gap-0.5 shadow-xs">
          <button
            @click="isDark && emit('toggleTheme')"
            class="px-2.5 py-1 rounded-full flex items-center gap-1 text-xs font-serif font-bold cursor-pointer transition"
            :class="!isDark ? 'bg-theme-accent text-white shadow-xs' : 'text-theme-muted hover:text-theme-ink'"
          >
            <Sun class="w-3 h-3" /><span>白昼</span>
          </button>
          <button
            @click="!isDark && emit('toggleTheme')"
            class="px-2.5 py-1 rounded-full flex items-center gap-1 text-xs font-serif font-bold cursor-pointer transition"
            :class="isDark ? 'bg-theme-accent text-white shadow-xs' : 'text-theme-muted hover:text-theme-ink'"
          >
            <Moon class="w-3 h-3" /><span>暗夜</span>
          </button>
        </div>

        <button @click="handleToggleAudio"
          class="p-1.5 rounded-lg border border-theme-border bg-theme-surface text-theme-muted hover:text-theme-ink hover:border-theme-accent transition cursor-pointer shadow-xs"
          :title="isMuted ? '开启音效' : '静音'">
          <VolumeX v-if="isMuted" class="w-3.5 h-3.5 opacity-60" />
          <Volume2 v-else class="w-3.5 h-3.5 text-theme-accent" />
        </button>

        <button v-if="!is401Expired" @click="closeLogin"
          class="p-2 rounded-xl border border-theme-border/90 bg-theme-surface/90 text-theme-ink hover:text-theme-accent hover:border-theme-accent transition cursor-pointer shadow-xs flex items-center justify-center"
          title="关闭">
          <X class="w-4 h-4" />
        </button>
      </div>
    </header>

    <!-- ── 主体舞台 ── -->
    <main class="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-8 overflow-y-auto">

      <!--
        ══════════════════════════════════════════
        对开学术研习卡片 (.sheet)
        左页：开放平台封面
        右页：学员通行证（登录 / 注册）
        两页内容在垂直方向严格对齐同一基线
        ══════════════════════════════════════════
      -->
      <div
        class="relative w-full max-w-[960px] rounded-[3px] border border-theme-border/80 bg-theme-card/95 backdrop-blur-md shadow-2xl transition-all overflow-hidden"
      >
        <!-- 对开版心内容区 -->
        <div class="relative z-10 w-full flex flex-col lg:flex-row px-8 sm:px-14 py-8 sm:py-12">

          <!-- ══════════════════════════════════════════════
               左页：开放平台封面（讲义研读 + 知识解析）
               ══════════════════════════════════════════════ -->
          <div class="lg:w-[46%] flex flex-col justify-between pr-4 lg:pr-8 pb-8 lg:pb-0">

            <div>
              <!-- 【顶栏基线行】：与右页 Tab 严格对齐 -->
              <div class="h-7 flex items-center justify-between mb-4">
                <div class="text-xs font-serif text-theme-muted tracking-wider">
                  墨简研习 · 身份核验
                </div>
                <div class="text-xs font-serif tracking-widest opacity-80" :style="{ color: inkFaint }">
                  DOCULEARN
                </div>
              </div>

              <!-- 【标题基线行】：与右页大标题垂直高度与基线严格对齐 -->
              <div class="min-h-[76px] flex flex-col justify-end mb-6">
                <h1
                  class="text-2xl sm:text-3xl font-serif font-black leading-tight tracking-wide"
                  :style="{ color: inkText }"
                >
                  智能学案平台
                </h1>
                <p class="mt-1 text-xs sm:text-sm font-sans" :style="{ color: inkMuted }">
                  基于讲义文献智能解析、考点出处溯源与长效掌握度追踪。
                </p>
              </div>

              <!-- 【中部核心介绍】：致研学者与学习者（充实饱满，贴合开放平台） -->
              <div class="space-y-4 my-5 pt-1">
                <!-- 研读支柱 -->
                <div class="p-3 rounded border transition-colors border-theme-border bg-theme-surface/30">
                  <div class="flex items-center gap-2 mb-1">
                    <BookOpen class="w-4 h-4 shrink-0 text-theme-accent" />
                    <span class="text-xs font-serif font-bold" :style="{ color: inkText }">对开精读研习</span>
                  </div>
                  <p class="text-xs font-sans leading-relaxed" :style="{ color: inkMuted }">
                    讲义文献左页精读，考点题目右页即时研答，支持高亮溯源与考点定位。
                  </p>
                </div>

                <!-- 解析工坊支柱 -->
                <div class="p-3 rounded border transition-colors border-theme-border bg-theme-surface/30">
                  <div class="flex items-center gap-2 mb-1">
                    <FileCheck2 class="w-4 h-4 shrink-0 text-theme-accent" />
                    <span class="text-xs font-serif font-bold" :style="{ color: inkText }">资料解析工坊</span>
                  </div>
                  <p class="text-xs font-sans leading-relaxed" :style="{ color: inkMuted }">
                    一键导入各类讲义与学术文献，智能提取结构化知识点树，严格校验出题依据。
                  </p>
                </div>
              </div>

              <!-- 手稿按语 -->
              <div
                class="text-xs font-serif italic leading-relaxed pt-1 opacity-85"
                :style="{ color: inkMuted }"
              >
                「学问之功，贵在溯源；研墨立案，笃行致远。」
              </div>
            </div>

            <!-- 【底栏基线行】：与右页“体验账号”水平对齐 -->
            <div class="pt-5 mt-4 flex items-center justify-between" :style="dashedBorderStyle">
              <div class="text-xs font-serif" :style="{ color: inkMuted }">
                精读 · 溯源 · 答题 · 掌握
              </div>
              <div class="text-[11px] font-mono text-theme-muted tracking-wider">
                讲义研习与出处溯源平台
              </div>
            </div>

          </div>

          <!-- 中央书脊折痕缓冲区域 -->
          <div class="hidden lg:block lg:w-[8%]" />

          <!-- ══════════════════════════════════════════════
               右页：开放平台通行证（支持 登录 / 注册）
               ══════════════════════════════════════════════ -->
          <div class="lg:w-[46%] flex flex-col justify-between pl-4 lg:pl-4 pt-6 lg:pt-0">

            <div>
              <!-- 【顶栏基线行】：登录 / 注册 Tab 切换，与左页标签严格对齐 -->
              <div class="h-7 flex items-center justify-between mb-4">
                <div class="flex items-center gap-4 text-xs font-serif">
                  <button
                    type="button"
                    @click="switchMode('login')"
                    class="cursor-pointer pb-0.5 transition font-bold"
                    :class="authMode === 'login' ? 'border-b-2 border-theme-accent' : 'opacity-60 hover:opacity-100'"
                    :style="{
                      color: authMode === 'login' ? inkText : inkMuted,
                    }"
                  >
                    学员登录
                  </button>
                  <button
                    type="button"
                    @click="switchMode('register')"
                    class="cursor-pointer pb-0.5 transition font-bold"
                    :class="authMode === 'register' ? 'border-b-2 border-theme-accent' : 'opacity-60 hover:opacity-100'"
                    :style="{
                      color: authMode === 'register' ? inkText : inkMuted,
                    }"
                  >
                    注册新学籍
                  </button>
                </div>
                <div class="text-xs font-serif text-theme-muted tracking-wider">
                  {{ authMode === 'login' ? '通行核验' : '学籍登记' }}
                </div>
              </div>

              <!-- 【标题基线行】：视觉重心放大，与左页大标题对齐 -->
              <div class="min-h-[76px] flex flex-col justify-end mb-6">
                <h2
                  class="text-2xl sm:text-3xl font-serif font-black leading-tight tracking-wide"
                  :style="{ color: inkText }"
                >
                  {{ is401Expired ? '重新核验学籍凭证' : authMode === 'login' ? '学员身份登录核验' : '登记新学员身份' }}
                </h2>
                <p class="mt-1 text-xs sm:text-sm font-sans" :style="{ color: inkMuted }">
                  {{ authMode === 'login'
                    ? '核验学号与研习密码，进入讲义库与解析工坊。'
                    : '登记你的专属学号，开启讲义精读与溯源研习之旅。' }}
                </p>
              </div>

              <!-- 401 会话失效提示 -->
              <div
                v-if="is401Expired"
                class="mb-3 p-2.5 rounded-lg border border-theme-warning/40 bg-theme-warning/10 text-theme-warning text-xs flex items-center gap-2"
              >
                <ShieldAlert class="w-4 h-4 shrink-0" />
                <span class="truncate">{{ expiredReason || '研学身份认证凭证已过期（401），请重新验证登录。' }}</span>
              </div>

              <!-- 表单输入区：填写线形式 -->
              <form @submit.prevent="handleSubmit" class="space-y-3.5">
                <!-- 学号 / 研习账号 -->
                <div>
                  <label class="block text-xs font-serif font-bold mb-1" :style="{ color: inkText }">
                    {{ authMode === 'login' ? '学号 / 研习账号' : '设置学号 / 研习账号' }}
                  </label>
                  <div class="relative pb-1 border-b" :style="{ borderColor: inkLine }">
                    <input
                      v-model="badgeInput"
                      type="text"
                      autocomplete="username"
                      :placeholder="authMode === 'login' ? '请输入学号或研习账号' : '设置学号或研习账号'"
                      class="w-full bg-transparent outline-none font-mono text-sm tracking-wider"
                      :style="{ color: inkText }"
                    />
                  </div>
                </div>

                <!-- 昵称/姓名（仅注册时显示） -->
                <div v-if="authMode === 'register'">
                  <label class="block text-xs font-serif font-bold mb-1" :style="{ color: inkText }">
                    研习姓名 / 称谓 (可选)
                  </label>
                  <div class="relative pb-1 border-b" :style="{ borderColor: inkLine }">
                    <input
                      v-model="nicknameInput"
                      type="text"
                      placeholder="例如 研习生 · 墨白"
                      class="w-full bg-transparent outline-none font-sans text-sm"
                      :style="{ color: inkText }"
                    />
                  </div>
                </div>

                <!-- 研习密码 -->
                <div>
                  <label class="block text-xs font-serif font-bold mb-1" :style="{ color: inkText }">
                    {{ authMode === 'login' ? '研习密码' : '设置研习密码 (至少 4 位)' }}
                  </label>
                  <div class="relative pb-1 border-b" :style="{ borderColor: inkLine }">
                    <input
                      v-model="passcodeInput"
                      :type="showPassword ? 'text' : 'password'"
                      autocomplete="current-password"
                      placeholder="请输入研习密码"
                      class="w-full bg-transparent outline-none font-mono text-sm tracking-wider pr-8"
                      :style="{ color: inkText }"
                    />
                    <button
                      type="button"
                      @click="showPassword = !showPassword"
                      class="absolute right-0 top-0 p-1 cursor-pointer transition-opacity hover:opacity-100 opacity-60"
                      :style="{ color: inkText }"
                    >
                      <EyeOff v-if="showPassword" class="w-4 h-4" />
                      <Eye v-else class="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <!-- 保持登录 / 模式快速切换链接 -->
                <div class="flex items-center justify-between text-xs font-serif pt-1">
                  <label class="flex items-center gap-1.5 cursor-pointer">
                    <input
                      v-model="rememberMe"
                      type="checkbox"
                      class="rounded cursor-pointer accent-theme-accent"
                    />
                    <span :style="{ color: inkMuted }">30 天内保持登录</span>
                  </label>

                  <button
                    type="button"
                    @click="switchMode(authMode === 'login' ? 'register' : 'login')"
                    class="cursor-pointer hover:underline font-bold text-theme-accent"
                  >
                    {{ authMode === 'login' ? '初次研学？登记新学籍' : '已有学籍？直接登录' }}
                  </button>
                </div>

                <!-- 状态单行提示 -->
                <div class="h-5 flex items-center">
                  <div
                    v-if="errorMessage"
                    class="text-xs flex items-center gap-1.5 animate-shake text-theme-warning"
                  >
                    <AlertCircle class="w-3.5 h-3.5 shrink-0" />
                    <span>{{ errorMessage }}</span>
                  </div>
                  <div
                    v-else-if="successMessage"
                    class="text-xs flex items-center gap-1.5 text-theme-success"
                  >
                    <CheckCircle2 class="w-3.5 h-3.5 shrink-0" />
                    <span>{{ successMessage }}</span>
                  </div>
                </div>

                <!-- 48px 实体案卷封印/古董铭牌按压按钮 (白昼朱红印泥，暗夜古董金牌) -->
                <button
                  type="submit"
                  :disabled="isLoading"
                  class="dossier-submit-btn group"
                  :class="isDark ? 'dossier-btn-brass' : 'dossier-btn-cinnabar'"
                >
                  <span v-if="isLoading" class="flex items-center gap-2">
                    <span class="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                    <span>{{ authMode === 'login' ? '核验中...' : '登记中...' }}</span>
                  </span>
                  <span v-else class="flex items-center gap-2">
                    <span>{{ authMode === 'login' ? '核验并登录学案' : '注册并激活学籍' }}</span>
                    <ArrowRight class="w-4 h-4 transition-transform duration-150 group-hover:translate-x-1" />
                  </span>
                </button>
              </form>
            </div>

            <!-- 【底栏提示】：与左页同一水平基线对齐 -->
            <div class="pt-5 mt-4" :style="dashedBorderStyle">
              <div
                class="flex items-center justify-between text-xs font-serif flex-wrap gap-2 min-h-12"
                :style="{ color: inkMuted }"
              >
                <span>演示体验：可直接使用预设学者账号快速进入</span>
                <button
                  type="button"
                  @click="fillDemoAccount"
                  class="inline-flex items-center gap-1.5 px-3 py-1 rounded border border-theme-accent/50 bg-theme-accent/10 text-theme-accent transition-all cursor-pointer font-bold shadow-2xs hover:bg-theme-accent/20 active:scale-98"
                  title="点击一键填入演示学员账号信息"
                >
                  <Sparkles class="w-3.5 h-3.5" />
                  <span>演示学员：一键填入</span>
                </button>
              </div>
            </div>

          </div>

        </div>
      </div>
    </main>
  </div>
</template>

<style scoped>
@reference "../../index.css";

input::placeholder {
  color: v-bind('placeholderColor');
}

@keyframes shake {
  0%, 100% { transform: translateX(0); }
  20%, 60%  { transform: translateX(-4px); }
  40%, 80%  { transform: translateX(4px); }
}
.animate-shake { animation: shake 0.4s ease-in-out; }

@keyframes fadeIn {
  from { opacity: 0; transform: scale(0.98) translateY(8px); }
  to   { opacity: 1; transform: scale(1) translateY(0); }
}
.animate-fade-in { animation: fadeIn 0.35s cubic-bezier(0.16, 1, 0.3, 1); }

/* ── 案卷封印/古董铭牌主提交按钮 (Tactile Dossier Stamped Seal Button) ── */
.dossier-submit-btn {
  @apply relative w-full h-12 flex items-center justify-center gap-2 font-serif font-bold text-sm tracking-[0.2em] cursor-pointer select-none transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed;
  background-size: 100% 100%;
  background-position: center;
  background-repeat: no-repeat;
  filter: drop-shadow(0 4px 6px rgba(45, 16, 10, 0.35));
}

.dossier-btn-cinnabar {
  background-image: url('../../assets/images/btn_cinnabar_seal_wide.png') !important;
  color: #FFF5EA !important;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.65);
}

.dossier-btn-brass {
  background-image: url('../../assets/images/btn_brass_seal_wide.png') !important;
  color: #1A1208 !important;
  text-shadow: 0 1px 1px rgba(255, 240, 200, 0.55);
}

.dossier-submit-btn:hover:not(:disabled) {
  transform: translateY(-1px);
  filter: drop-shadow(0 6px 14px rgba(45, 16, 10, 0.48)) brightness(1.08);
}

.dossier-submit-btn:active:not(:disabled) {
  transform: translateY(2px);
  filter: drop-shadow(0 1px 2px rgba(45, 16, 10, 0.4)) brightness(0.96);
}
</style>
