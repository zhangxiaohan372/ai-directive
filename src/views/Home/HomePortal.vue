<script setup lang="ts">
import { ref, computed } from 'vue';
import { useRouter } from 'vue-router';
import StudyMaterialCover from '../../components/study/StudyMaterialCover.vue';
import scholarCornerVignette from '../../assets/images/scholar_desk_corner_vignette.jpg';
import { sound } from '../../utils/audio';
import {
  Search,
  BookOpen,
  FileText,
  X,
  BarChart3,
  ArrowRight,
  Play,
  Flame,
  Eye,
  Star,
  Layers,
  Sparkles,
  Clock,
  PenLine,
  ChevronRight,
  Target,
  Trophy,
  Lightbulb,
  CheckCircle2,
  Calendar,
} from 'lucide-vue-next';
import { useAuth } from '../../composables/useAuth';

export interface StudyMaterialItem {
  id: string;
  title: string;
  category: string;
  knowledgeCount: number;
  masteryRate: number;
  reviewCount: number;
  academicTheme: 'math' | 'cs' | 'network' | 'econ' | 'linear-algebra';
  serialCode: string;
  tags: string[];
  description: string;
  isReady: boolean;
  statusText: string;
}

export type CaseCardItem = StudyMaterialItem;

export interface FeaturedBook {
  id: string;
  title: string;
  fullTitle: string;
  category: string;
  academicTheme: 'math' | 'cs' | 'network' | 'linear-algebra';
  views: string;
  rating: string;
  tags: string[];
}

// 首页推荐 4 本横向 3D 实体书（严格对齐高保真原型）
const FEATURED_BOOKS: FeaturedBook[] = [
  {
    id: 'math_calculus',
    title: '高等数学',
    fullTitle: '高等数学 · 极限理论与连续性',
    category: '数学基础',
    academicTheme: 'math',
    views: '12.8w',
    rating: '4.9',
    tags: ['微积分', '极限准则', '实数完备性'],
  },
  {
    id: 'network_tcp',
    title: '计算机网络',
    fullTitle: '计算机网络 · 传输层协议与流量控制',
    category: '网络工程',
    academicTheme: 'network',
    views: '9.3w',
    rating: '4.8',
    tags: ['TCP/IP', '滑动窗口', '快速重传'],
  },
  {
    id: 'math_linalg',
    title: '线性代数',
    fullTitle: '线性代数 · 矩阵与变换',
    category: '数学基础',
    academicTheme: 'linear-algebra',
    views: '7.1w',
    rating: '4.8',
    tags: ['特征向量', '矩阵秩', '线性空间'],
  },
  {
    id: 'os_concurrency',
    title: '操作系统',
    fullTitle: '现代操作系统 · 进程同步与死锁避免',
    category: '计算机科学',
    academicTheme: 'cs',
    views: '5.6w',
    rating: '4.7',
    tags: ['信号量', '银行家算法', '临界区'],
  },
];

const STUDY_MATERIALS_DATA: StudyMaterialItem[] = [
  {
    id: 'math_calculus',
    title: '《高等数学 · 极限理论与连续性精解》',
    category: '数学基础',
    knowledgeCount: 24,
    masteryRate: 88,
    reviewCount: 46,
    academicTheme: 'math',
    serialCode: 'MATH-CALC-01',
    tags: ['微积分', '极限准则', '实数完备性'],
    description: '深入柯西收敛原理、单调有界定理与一致连续性。收录核心真题拆解，每道考题均附带讲义原文推导索引。',
    isReady: true,
    statusText: '已研读 · 随时复习',
  },
  {
    id: 'os_concurrency',
    title: '《现代操作系统 · 进程同步与死锁避免》',
    category: '计算机科学',
    knowledgeCount: 19,
    masteryRate: 65,
    reviewCount: 32,
    academicTheme: 'cs',
    serialCode: 'CS-OS-02',
    tags: ['操作系统', '信号量', '银行家算法'],
    description: '涵盖临界区互斥、管程结构与哲学家进餐模型。题目严格溯源自经典内核教材，支持逐段对照研读。',
    isReady: true,
    statusText: '研习中 · 建议巩固',
  },
  {
    id: 'network_tcp',
    title: '《计算机网络 · 传输层协议与流量控制》',
    category: '网络工程',
    knowledgeCount: 22,
    masteryRate: 92,
    reviewCount: 58,
    academicTheme: 'network',
    serialCode: 'NET-TCP-03',
    tags: ['计算机网络', 'TCP/IP', '滑动窗口'],
    description: '详尽解析三次握手状态机、滑动窗口与快速重传算法。每道题目皆有 RFC 文献段落精确锚定。',
    isReady: true,
    statusText: '已掌握',
  },
  {
    id: 'math_linalg',
    title: '《线性代数 · 矩阵理论与几何变换》',
    category: '数学基础',
    knowledgeCount: 20,
    masteryRate: 75,
    reviewCount: 38,
    academicTheme: 'linear-algebra',
    serialCode: 'MATH-LINALG-04',
    tags: ['线性代数', '矩阵分解', '特征值'],
    description: '从几何直观深入齐次方程组解空间与奇异值分解。考题溯源自经典高代考纲文献。',
    isReady: true,
    statusText: '研习中',
  },
  {
    id: 'macro_econ',
    title: '《微观经济学 · 市场结构与博弈均衡》',
    category: '经济学',
    knowledgeCount: 16,
    masteryRate: 42,
    reviewCount: 18,
    academicTheme: 'econ',
    serialCode: 'ECON-MIC-05',
    tags: ['经济学', '纳什均衡', '寡头博弈'],
    description: '收录古诺模型、伯特兰竞争与收益矩阵分析。讲义正进行第二轮核心考点解构。',
    isReady: false,
    statusText: '考点解构中',
  },
];

interface HomePortalProps {
  themeMode?: 'dark' | 'light';
}

const props = withDefaults(defineProps<HomePortalProps>(), {
  themeMode: 'dark',
});

const router = useRouter();

const emit = defineEmits<{
  (e: 'startSinglePlayer'): void;
  (e: 'openLobby'): void;
  (e: 'openStudio'): void;
  (e: 'toggleTheme'): void;
}>();

const heroSearchText = ref('');
const searchQuery = ref('');
const selectedCategory = ref('全部');
const CATEGORIES = ['全部', '数学基础', '计算机科学', '网络工程', '经济学'];

const selectedMaterialModal = ref<StudyMaterialItem | null>(null);
const showProductClosedLoopModal = ref(false);

const { openLogin } = useAuth();
const isDark = computed(() => props.themeMode === 'dark');

// 4 大核心动作直达枢纽卡 (Action Hub)
const ACTION_HUBS = [
  {
    id: 'shelf',
    title: '进入书架',
    desc: '浏览全部讲义',
    icon: BookOpen,
    action: () => handleScrollToMaterials(),
  },
  {
    id: 'studio',
    title: '解析讲义',
    desc: '提取知识要点',
    icon: FileText,
    action: () => {
      sound.playPaperRustle();
      emit('openStudio');
    },
  },
  {
    id: 'quiz',
    title: '开始研习',
    desc: '检验学习成果',
    icon: PenLine,
    action: () => {
      sound.playStampThud();
      emit('startSinglePlayer');
    },
  },
  {
    id: 'analytics',
    title: '掌握度分析',
    desc: '查看学习报告',
    icon: BarChart3,
    action: () => {
      sound.playPaperRustle();
      router.push('/analytics');
    },
  },
];

// 最近学习足迹
const RECENT_ACTIVITIES = [
  {
    id: 'act1',
    icon: BookOpen,
    title: '高等数学 · 极限理论与连续性',
    timeText: '刚刚研读',
    onClick: () => handleStartStudy(STUDY_MATERIALS_DATA[0]),
  },
  {
    id: 'act2',
    icon: PenLine,
    title: '完成了 5 道考题核验 (正确率 80%)',
    timeText: '2 小时前',
    onClick: () => {
      sound.playStampThud();
      emit('startSinglePlayer');
    },
  },
  {
    id: 'act3',
    icon: BarChart3,
    title: '查看了掌握度分析报告',
    timeText: '1 天前',
    onClick: () => {
      sound.playPaperRustle();
      router.push('/analytics');
    },
  },
];

// 4 步学习闭环数据
const CLOSED_LOOP_STEPS = [
  {
    id: 'step1',
    title: '研读讲义',
    desc: '深度理解知识',
    icon: BookOpen,
  },
  {
    id: 'step2',
    title: '针对练习',
    desc: '巩固薄弱环节',
    icon: Target,
  },
  {
    id: 'step3',
    title: '查看分析',
    desc: '精准定位问题',
    icon: BarChart3,
  },
  {
    id: 'step4',
    title: '持续进步',
    desc: '见证学术成长',
    icon: Trophy,
  },
];

const filteredMaterials = computed(() => {
  let list = STUDY_MATERIALS_DATA;
  if (selectedCategory.value !== '全部') {
    list = list.filter((m) => m.category === selectedCategory.value);
  }
  if (!searchQuery.value.trim()) return list;
  const q = searchQuery.value.trim().toLowerCase();
  return list.filter(
    (item) =>
      item.title.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      item.serialCode.toLowerCase().includes(q) ||
      item.tags.some((t) => t.toLowerCase().includes(q))
  );
});

const handleSearchSubmit = () => {
  sound.playPaperRustle();
  if (heroSearchText.value.trim()) {
    searchQuery.value = heroSearchText.value.trim();
  }
  handleScrollToMaterials();
};

const handleMaterialCardClick = (item: StudyMaterialItem) => {
  sound.playPaperRustle();
  selectedMaterialModal.value = item;
};

const handleFeaturedBookClick = (book: FeaturedBook) => {
  sound.playPaperRustle();
  const match = STUDY_MATERIALS_DATA.find((m) => m.id === book.id) || STUDY_MATERIALS_DATA[0];
  selectedMaterialModal.value = match;
};

const handleStartStudy = (_item: StudyMaterialItem) => {
  sound.playStampThud();
  selectedMaterialModal.value = null;
  emit('startSinglePlayer');
};

const handleExploreInStudio = (_item: StudyMaterialItem) => {
  sound.playPaperRustle();
  selectedMaterialModal.value = null;
  emit('openStudio');
};

const handleScrollToMaterials = () => {
  sound.playPaperRustle();
  const el = document.getElementById('study-materials-section');
  if (el) {
    el.scrollIntoView({ behavior: 'smooth' });
  }
};
</script>

<template>
  <div class="w-full min-h-screen font-serif flex flex-col text-theme-ink selection:bg-theme-accent/20 overflow-x-hidden transition-colors duration-200">
    <main class="w-full max-w-7xl mx-auto px-4 sm:px-8 py-5 space-y-4 sm:space-y-5 flex-1">
      <!-- ══════════════════════════════════════════════════════════════
           1. HERO 展台：左侧价值主标与融合检索框 + 右侧考究书案景片与竖排题字 (1:1 对齐设计图)
           ══════════════════════════════════════════════════════════════ -->
      <section class="w-full">
        <div class="relative w-full rounded-none border border-theme-border/80 bg-theme-card p-6 sm:p-8 lg:p-10 shadow-xs overflow-hidden flex flex-col lg:flex-row items-center justify-between gap-6">
          <!-- 左侧：产品定位大标题、副标与大检索框 -->
          <div class="w-full lg:max-w-xl space-y-4 sm:space-y-5 text-left relative z-10">
            <h1 class="text-2xl sm:text-3xl lg:text-[38px] font-serif font-black tracking-tight leading-[1.26] text-theme-ink">
              让每份讲义都能透彻研读，
              <br />
              每一道考题都能<span class="text-theme-accent">精准溯源</span>。
            </h1>

            <p class="text-xs sm:text-sm font-sans leading-relaxed text-theme-secondary max-w-lg">
              收录高等数学与计算机核心讲义。支持考点逐段锚定原文、即时研答核验与掌握度长效追踪。
            </p>

            <!-- 融合检索框与直达按钮 -->
            <div class="pt-1">
              <form
                @submit.prevent="handleSearchSubmit"
                class="flex items-center w-full max-w-md sm:max-w-lg rounded-none border border-theme-border/90 bg-theme-surface/90 shadow-xs p-1.5 focus-within:border-theme-accent focus-within:ring-1 focus-within:ring-theme-accent/20 transition-all"
              >
                <div class="flex items-center gap-2 flex-1 px-2.5">
                  <Search class="w-4 h-4 text-theme-muted shrink-0" />
                  <input
                    type="text"
                    v-model="heroSearchText"
                    placeholder="搜索讲义、考点或知识点..."
                    class="w-full text-xs font-sans bg-transparent text-theme-ink placeholder:text-theme-muted/70 focus:outline-hidden"
                  />
                </div>
                <button
                  type="submit"
                  class="px-4 py-2 rounded-none bg-theme-accent hover:bg-theme-accent-hover text-white text-xs font-serif font-bold flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs shrink-0"
                >
                  <span>开始研读</span>
                  <ArrowRight class="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          </div>

          <!-- 右侧：真实书案微景片与竖排题字印章 -->
          <div class="relative w-full lg:w-auto flex items-center justify-end z-10">
            <div class="flex items-center gap-4 sm:gap-6">
              <!-- 竖排题字与朱砂印章 (纯学术意境，无 AI 坐人假图) -->
              <div class="hidden sm:flex flex-col items-center select-none opacity-85">
                <span class="font-serif text-xs sm:text-sm text-theme-ink tracking-widest writing-vertical-rl font-bold leading-loose">
                  以书为舟
                </span>
                <span class="font-serif text-xs sm:text-sm text-theme-ink tracking-widest writing-vertical-rl font-bold leading-loose mt-2">
                  以学为帆
                </span>
                <!-- 墨简小方印 -->
                <div
                  class="mt-2.5 w-6 h-6 rounded-none border flex items-center justify-center font-serif text-[11px] font-black shadow-xs"
                  :class="isDark ? 'border-[#D4A244]/80 bg-[#D4A244]/15 text-[#D4A244]' : 'border-[#8F2414]/80 bg-[#8F2414]/10 text-[#8F2414]'"
                >
                  墨
                </div>
              </div>

              <!-- 书案静物微景片容器 -->
              <div class="w-48 sm:w-64 h-36 sm:h-44 rounded-none overflow-hidden border border-theme-border/70 shadow-inner relative">
                <img
                  :src="scholarCornerVignette"
                  alt="研学书案"
                  class="w-full h-full object-cover object-center filter saturate-85 brightness-95 dark:brightness-80"
                />
                <div class="absolute inset-0 bg-gradient-to-l from-transparent via-transparent to-theme-card/60 pointer-events-none" />
              </div>
            </div>
          </div>

          <!-- 背景柔和景片水印 (融入卡片边缘) -->
          <div
            class="absolute right-0 top-0 bottom-0 w-80 sm:w-96 pointer-events-none opacity-15 dark:opacity-8 mix-blend-multiply dark:mix-blend-screen bg-no-repeat bg-right bg-cover"
            :style="{ backgroundImage: `url(${scholarCornerVignette})` }"
          />
        </div>
      </section>

      <!-- ══════════════════════════════════════════════════════════════
           2. 继续学习横条 (高约 72px，突出回访研读与长效进度)
           ══════════════════════════════════════════════════════════════ -->
      <section class="w-full">
        <div class="w-full sm:h-[72px] rounded-none border border-theme-border/80 bg-theme-card p-3.5 sm:px-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
          <div class="flex items-center gap-3.5 min-w-0">
            <div class="w-10 h-10 rounded-none bg-brand/10 border border-brand/20 flex items-center justify-center shrink-0 text-brand">
              <BookOpen class="w-5 h-5" />
            </div>
            <div class="min-w-0 text-left">
              <div class="flex items-center gap-2 mb-0.5">
                <span class="px-1.5 py-0.5 rounded-none text-xs font-sans font-bold bg-brand text-white">继续研读</span>
                <span class="text-xs sm:text-sm font-serif font-bold text-text-1 truncate">《高等数学 · 极限理论与连续性精解》</span>
              </div>
              <p class="text-xs text-text-2 font-sans truncate">
                进度：第 1/6 题 · 上次正确率 80% · 距掌握仅剩 2 个考点
              </p>
            </div>
          </div>

          <button
            type="button"
            @click="sound.playStampThud(); emit('startSinglePlayer');"
            class="px-5 py-2.5 rounded-none bg-brand hover:brightness-110 text-white text-xs font-serif font-bold flex items-center gap-1.5 cursor-pointer transition-all shadow-xs shrink-0 active:scale-98"
          >
            <span>继续研读</span>
            <ArrowRight class="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      <!-- ══════════════════════════════════════════════════════════════
           3. 核心功能直达枢纽卡 (4 等分卡片，高约 72px，完美匹配高保真设计图)
           ══════════════════════════════════════════════════════════════ -->
      <section class="w-full">
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div
            v-for="hub in ACTION_HUBS"
            :key="hub.id"
            @click="hub.action()"
            class="group p-3.5 sm:p-4 rounded-none border border-theme-border/80 bg-theme-card hover:bg-theme-card-subtle shadow-xs cursor-pointer transition-all duration-200 flex items-center justify-between gap-3 select-none"
          >
            <div class="flex items-center gap-3 min-w-0">
              <div class="w-9 h-9 rounded-none bg-theme-surface border border-theme-border/70 flex items-center justify-center shrink-0 group-hover:border-brand/40 transition-colors">
                <component :is="hub.icon" class="w-4 h-4 text-brand" />
              </div>
              <div class="min-w-0 text-left">
                <h3 class="font-serif font-bold text-xs sm:text-sm text-text-1 group-hover:text-brand transition-colors truncate">
                  {{ hub.title }}
                </h3>
                <p class="text-[11px] font-sans text-text-2 truncate">
                  {{ hub.desc }}
                </p>
              </div>
            </div>
            <div class="w-6 h-6 rounded-none bg-theme-surface/80 border border-theme-border/50 flex items-center justify-center shrink-0 text-text-3 group-hover:text-brand group-hover:border-brand/40 group-hover:translate-x-0.5 transition-all">
              <ArrowRight class="w-3 h-3" />
            </div>
          </div>
        </div>
      </section>

      <!-- ══════════════════════════════════════════════════════════════
           4. 主体核心研学区 (严格 2x2 笛卡尔对齐网格，彻底消除高低脚参差)
           左侧 8 列 (推荐讲义 + 学习进度总览 // 学习闭环 · 步步提升)
           右侧 4 列 (最近学习 // 开启专属 AI 学习助手)
           ══════════════════════════════════════════════════════════════ -->
      <section class="w-full">
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-stretch">
          <!-- ══════════════════════════════════════════════════════════
               Row 1 Left (8 列): 推荐讲义 (7 列) + 学习进度总览 (5 列)
               ══════════════════════════════════════════════════════════ -->
          <div class="lg:col-span-8 grid grid-cols-1 md:grid-cols-12 gap-4 lg:gap-5 items-stretch">
            <!-- 推荐讲义 (7 列) -->
            <div class="md:col-span-7 p-4 sm:p-5 rounded-none border border-theme-border/80 bg-theme-card shadow-xs flex flex-col justify-between">
              <div>
                <!-- 栏目标题与查看更多 -->
                <div class="flex items-center justify-between pb-3 border-b border-theme-border/50 mb-3.5">
                  <div class="flex items-center gap-2">
                    <span class="text-brand font-serif font-bold text-sm flex items-center gap-1.5">
                      <Flame class="w-4 h-4 fill-brand/20" />
                      <span>推荐讲义</span>
                    </span>
                    <span class="hidden sm:inline text-xs text-text-2 font-sans">
                      精选优质讲义，助力高效学习
                    </span>
                  </div>

                  <button
                    type="button"
                    @click="handleScrollToMaterials"
                    class="text-xs font-serif text-brand hover:brightness-110 font-bold flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <span>查看更多</span>
                    <ArrowRight class="w-3.5 h-3.5" />
                  </button>
                </div>

                <!-- 4 本立式 3D 实体书架展台 -->
                <div class="flex flex-col">
                  <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 items-end pb-1">
                    <div
                      v-for="book in FEATURED_BOOKS"
                      :key="book.id"
                      @click="handleFeaturedBookClick(book)"
                      class="group cursor-pointer flex flex-col"
                    >
                      <div class="relative w-full transition-all duration-300 group-hover:-translate-y-2 group-hover:drop-shadow-md">
                        <span
                          v-if="book.id === 'math_calculus'"
                          class="absolute -top-1.5 -left-1 px-1.5 py-0.5 rounded-none bg-brand text-white text-[10px] font-sans font-bold shadow-xs z-20 pointer-events-none"
                        >
                          热门
                        </span>
                        <StudyMaterialCover
                          :title="book.title"
                          category="核心讲义"
                          :academicTheme="book.academicTheme"
                          :isDark="isDark"
                          variant="book3d"
                        />
                      </div>
                    </div>
                  </div>

                  <!-- 实木书架层板 (Physical Wood Shelf Plank) -->
                  <div class="w-full h-2.5 rounded-none bg-gradient-to-b from-[#E7D7C1] via-[#D9C4A8] to-[#C3AA8C] dark:from-[#35251A] dark:via-[#2A1D14] dark:to-[#1D140D] border-t border-[#FFF8EE]/90 dark:border-[#523C2B]/80 shadow-[0_4px_8px_rgba(40,20,10,0.12)] dark:shadow-[0_4px_12px_rgba(0,0,0,0.7)] relative mb-3">
                    <div class="absolute inset-x-0 bottom-0 h-[1.5px] bg-black/15 dark:bg-black/50" />
                  </div>

                  <!-- 讲义书名与评价信息 (字号提权至 12px) -->
                  <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div
                      v-for="book in FEATURED_BOOKS"
                      :key="book.id"
                      @click="handleFeaturedBookClick(book)"
                      class="cursor-pointer group text-left space-y-1"
                    >
                      <h4 class="font-serif font-bold text-xs text-text-1 group-hover:text-brand transition-colors line-clamp-2 leading-snug h-8 flex items-start">
                        {{ book.fullTitle }}
                      </h4>

                      <div class="flex items-center justify-between text-[11px] text-text-2 font-mono pt-0.5">
                        <span class="flex items-center gap-1">
                          <Eye class="w-3 h-3 opacity-70" />
                          <span>{{ book.views }}</span>
                        </span>

                        <span class="flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-bold">
                          <Star class="w-3 h-3 fill-amber-500/30" />
                          <span>{{ book.rating }}</span>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- 学习进度总览 (5 列) -->
            <div class="md:col-span-5 p-4 sm:p-5 rounded-none border border-theme-border/80 bg-theme-card shadow-xs flex flex-col justify-between">
              <div>
                <div class="flex items-center justify-between pb-3 border-b border-theme-border/50 mb-3.5">
                  <div class="flex items-center gap-1.5 text-text-1 font-serif font-bold text-sm">
                    <BarChart3 class="w-4 h-4 text-brand" />
                    <span>学习进度总览</span>
                  </div>
                  <span class="text-xs font-sans text-text-2 flex items-center gap-1">
                    <Calendar class="w-3 h-3 text-brand" />
                    <span>近30天</span>
                  </span>
                </div>

                <!-- 核心数据行：左侧环形图 + 右侧三项统计 -->
                <div class="grid grid-cols-12 gap-3 items-center py-1">
                  <!-- 环形掌握度进度 -->
                  <div class="col-span-5 flex flex-col items-center justify-center">
                    <div class="relative w-18 h-18 sm:w-20 sm:h-20 flex items-center justify-center">
                      <svg class="w-full h-full -rotate-90" viewBox="0 0 72 72">
                        <circle
                          cx="36"
                          cy="36"
                          r="30"
                          class="stroke-theme-border/40"
                          stroke-width="5"
                          fill="transparent"
                        />
                        <circle
                          cx="36"
                          cy="36"
                          r="30"
                          class="stroke-brand transition-all duration-700"
                          stroke-width="5"
                          stroke-linecap="round"
                          stroke-dasharray="188.5"
                          stroke-dashoffset="41.1"
                          fill="transparent"
                        />
                      </svg>
                      <div class="absolute inset-0 flex flex-col items-center justify-center">
                        <span class="font-serif font-black text-sm sm:text-base text-text-1">
                          78.2%
                        </span>
                        <span class="text-[10px] font-sans text-text-2">
                          总体掌握率
                        </span>
                      </div>
                    </div>
                  </div>

                  <!-- 右侧三项核心数据 -->
                  <div class="col-span-7 space-y-2 text-xs font-serif">
                    <div class="flex items-center justify-between">
                      <span class="flex items-center gap-1.5 text-text-2">
                        <BookOpen class="w-3 h-3 text-brand" />
                        <span>已掌握考点</span>
                      </span>
                      <span class="font-bold text-text-1 font-mono">3 / 6</span>
                    </div>

                    <div class="flex items-center justify-between">
                      <span class="flex items-center gap-1.5 text-text-2">
                        <Clock class="w-3 h-3 text-brand" />
                        <span>累计学习时长</span>
                      </span>
                      <span class="font-bold text-text-1 font-mono">12.5 h</span>
                    </div>

                    <div class="flex items-center justify-between">
                      <span class="flex items-center gap-1.5 text-text-2">
                        <Star class="w-3 h-3 text-brand" />
                        <span>平均正确率</span>
                      </span>
                      <span class="font-bold text-text-1 font-mono">76.8%</span>
                    </div>
                  </div>
                </div>
              </div>

              <!-- 底部专属建议卡片 (点击进入针对练习或分析) -->
              <div
                @click="sound.playPaperRustle(); router.push('/practice');"
                class="mt-3 p-3 rounded-none border border-theme-border/60 bg-theme-surface/70 hover:border-brand/50 cursor-pointer transition-colors group text-left"
              >
                <div class="flex items-center gap-1 text-xs font-serif font-bold text-brand mb-0.5">
                  <Lightbulb class="w-3.5 h-3.5" />
                  <span>学习建议</span>
                </div>
                <p class="text-xs font-sans text-text-2 line-clamp-2 leading-relaxed group-hover:text-text-1 transition-colors">
                  你在「线性代数」方面仍有提升空间，建议针对矩阵与变换进行专项强化。
                </p>
              </div>
            </div>
          </div>

          <!-- ══════════════════════════════════════════════════════════
               Row 1 Right (4 列): 最近学习记录 (高度与 Row 1 Left 严格相等)
               ══════════════════════════════════════════════════════════ -->
          <div class="lg:col-span-4 p-4 sm:p-5 rounded-none border border-theme-border/80 bg-theme-card shadow-xs flex flex-col justify-between">
            <div>
              <div class="flex items-center justify-between pb-3 border-b border-theme-border/50 mb-3">
                <div class="flex items-center gap-1.5 text-text-1 font-serif font-bold text-sm">
                  <Clock class="w-4 h-4 text-brand" />
                  <span>最近学习</span>
                </div>
                <button
                  type="button"
                  @click="sound.playPaperRustle(); router.push('/study');"
                  class="text-xs font-serif text-brand hover:brightness-110 font-bold flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <span>更多</span>
                  <ChevronRight class="w-3.5 h-3.5" />
                </button>
              </div>

              <!-- 学习历史列表 -->
              <div class="divide-y divide-theme-border/40 text-left">
                <div
                  v-for="act in RECENT_ACTIVITIES"
                  :key="act.id"
                  @click="act.onClick()"
                  class="py-3 flex items-start justify-between gap-2.5 group cursor-pointer"
                >
                  <div class="flex items-start gap-2.5 min-w-0 flex-1">
                    <div class="w-7 h-7 rounded-none bg-theme-surface border border-theme-border/60 flex items-center justify-center shrink-0 mt-0.5 group-hover:border-brand/40 transition-colors">
                      <component :is="act.icon" class="w-3.5 h-3.5 text-brand" />
                    </div>
                    <div class="min-w-0">
                      <h4 class="text-xs font-serif font-bold text-text-1 group-hover:text-brand transition-colors leading-snug line-clamp-2">
                        {{ act.title }}
                      </h4>
                    </div>
                  </div>
                  <span class="text-xs font-mono text-text-3 shrink-0 flex items-center gap-1 pl-1 text-right whitespace-nowrap pt-0.5">
                    <span>{{ act.timeText }}</span>
                    <ChevronRight class="w-3 h-3 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
                  </span>
                </div>
              </div>
            </div>
          </div>

          <!-- ══════════════════════════════════════════════════════════
               Row 2 Left (8 列): 学习闭环 · 步步提升 (横跨左 8 列)
               ══════════════════════════════════════════════════════════ -->
          <div class="lg:col-span-8 rounded-none border border-theme-border/80 bg-theme-card p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3 relative overflow-hidden">
            <!-- 标题 -->
            <div class="flex items-center gap-2 self-start sm:self-center shrink-0">
              <span class="w-2 h-2 rounded-none bg-brand rotate-45" />
              <h3 class="font-serif font-bold text-xs sm:text-sm text-text-1 tracking-wide">
                学习闭环 · 步步提升
              </h3>
            </div>

            <!-- 4 步流转 -->
            <div class="flex-1 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-4 w-full px-1">
              <div
                v-for="(step, idx) in CLOSED_LOOP_STEPS"
                :key="step.id"
                class="flex items-center gap-2 sm:gap-3 flex-1 min-w-[110px]"
              >
                <div class="flex items-center gap-2">
                  <div class="w-7 h-7 rounded-none bg-theme-surface border border-theme-border/70 flex items-center justify-center shrink-0">
                    <component :is="step.icon" class="w-3.5 h-3.5 text-brand" />
                  </div>
                  <div class="text-left">
                    <h4 class="font-serif font-bold text-xs text-text-1">
                      {{ step.title }}
                    </h4>
                    <p class="text-[11px] font-sans text-text-3">
                      {{ step.desc }}
                    </p>
                  </div>
                </div>

                <!-- 步骤箭头 (最后一项不显) -->
                <span
                  v-if="idx < CLOSED_LOOP_STEPS.length - 1"
                  class="hidden sm:inline-block text-text-3/50 text-xs mx-auto"
                >
                  →
                </span>
              </div>
            </div>

            <!-- 了解更多按钮 -->
            <button
              type="button"
              @click="showProductClosedLoopModal = true"
              class="text-xs font-serif text-brand hover:brightness-110 font-bold flex items-center gap-1 cursor-pointer transition-colors shrink-0"
            >
              <span>更多</span>
              <ChevronRight class="w-3.5 h-3.5" />
            </button>

            <!-- 背景景片水印 -->
            <div
              class="absolute right-0 top-0 bottom-0 w-64 pointer-events-none opacity-10 dark:opacity-5 mix-blend-multiply dark:mix-blend-screen bg-no-repeat bg-right bg-cover"
              :style="{ backgroundImage: `url(${scholarCornerVignette})` }"
            />
          </div>

          <!-- ══════════════════════════════════════════════════════════
               Row 2 Right (4 列): 开启专属 AI 学习助手 (高度与 Row 2 Left 严格相等)
               ══════════════════════════════════════════════════════════ -->
          <div
            @click="showProductClosedLoopModal = true; sound.playPaperRustle();"
            class="lg:col-span-4 group p-4 sm:p-5 rounded-none border border-theme-border/80 bg-gradient-to-br from-[#3D2316] via-[#2D1A10] to-[#1C1009] text-[#F3EADA] shadow-xs relative overflow-hidden cursor-pointer hover:shadow-md transition-all select-none text-left flex items-center justify-between"
          >
            <div class="relative z-10 space-y-1 max-w-[70%]">
              <h4 class="font-serif font-bold text-xs sm:text-sm text-white flex items-center gap-1.5">
                <Sparkles class="w-4 h-4 text-amber-300" />
                <span>开启专属 AI 学习助手</span>
              </h4>
              <p class="text-xs font-sans text-[#E0D2C2] leading-tight">
                智能诊断 · 精准推荐 · 考点速测
              </p>
              <div class="pt-0.5">
                <span class="inline-flex items-center gap-1 text-xs font-serif font-bold text-amber-200 group-hover:text-amber-100 group-hover:translate-x-0.5 transition-all">
                  <span>立即体验</span>
                  <ArrowRight class="w-3 h-3" />
                </span>
              </div>
            </div>

            <!-- 背景书本线框微缩装饰 -->
            <div class="opacity-25 group-hover:opacity-40 transition-opacity pointer-events-none pr-1">
              <BookOpen class="w-14 h-14 text-amber-200 stroke-1" />
            </div>
          </div>
        </div>
      </section>

      <!-- ══════════════════════════════════════════════════════════════
           5. 研读书架 · 讲义文库 (核心学术抽印本卡片流)
           ══════════════════════════════════════════════════════════════ -->
      <section id="study-materials-section" class="w-full pt-2">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
          <div>
            <div class="flex items-center gap-2">
              <h2 class="text-base sm:text-lg font-bold text-text-1 tracking-wide">
                研读书架 · 讲义文库
              </h2>
              <span class="text-xs text-text-2 font-sans">
                | 精选收录讲义，开卷进入对开精读与考点研答
              </span>
            </div>

            <!-- 学科分类筛选切角小标签 -->
            <div class="flex items-center gap-1.5 mt-2.5 flex-wrap">
              <button
                v-for="cat in CATEGORIES"
                :key="cat"
                type="button"
                @click="selectedCategory = cat"
                class="px-3 py-1 text-xs font-serif rounded-none transition-colors cursor-pointer border"
                :class="selectedCategory === cat ? 'bg-brand text-white border-brand font-bold' : 'bg-theme-surface/70 text-text-2 border-theme-border/60 hover:text-text-1'"
              >
                {{ cat }}
              </button>
            </div>
          </div>

          <!-- 搜索栏与导入操作 -->
          <div class="flex items-center gap-2 self-start md:self-end">
            <div class="relative w-full sm:w-64">
              <Search class="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-text-3" />
              <input
                type="text"
                v-model="searchQuery"
                placeholder="搜索文献、考点、编号..."
                class="w-full pl-8 pr-3 py-1.5 text-xs font-sans rounded-none border border-theme-border/80 bg-theme-surface text-text-1 placeholder:text-text-3/60 focus:outline-hidden focus:border-brand transition-colors"
              />
            </div>

            <button
              type="button"
              @click="sound.playPaperRustle(); emit('openStudio');"
              class="text-xs font-serif text-brand hover:brightness-110 font-bold flex items-center gap-1 shrink-0 px-2.5 py-1.5 rounded-none border border-brand/30 bg-brand/10 cursor-pointer transition-colors"
            >
              <FileText class="w-3.5 h-3.5" />
              <span>导入文献</span>
            </button>
          </div>
        </div>

      <!-- 讲义卡片网格 (4 列抽印本卡片) -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div
          v-for="mat in filteredMaterials"
          :key="mat.id"
          @click="handleMaterialCardClick(mat)"
          class="case-card group cursor-pointer text-left"
        >
          <!-- 典雅抽印本封面 -->
          <StudyMaterialCover
            :title="mat.title"
            :category="mat.category"
            :serialCode="mat.serialCode"
            :academicTheme="mat.academicTheme"
            :masteryRate="mat.masteryRate"
            :isDark="isDark"
            variant="standard"
          />

          <!-- 卡片下半部 -->
          <div class="p-3.5 flex flex-col justify-between flex-1 bg-theme-surface">
            <div>
              <h3 class="font-serif font-bold text-xs sm:text-sm text-text-1 group-hover:text-brand transition-colors mb-2 line-clamp-2 leading-snug min-w-0">
                {{ mat.title }}
              </h3>

              <!-- 考点标签 (克制小方块) -->
              <div class="flex flex-wrap items-center gap-1 mb-2.5">
                <span
                  v-for="tag in mat.tags"
                  :key="tag"
                  class="px-1.5 py-0.5 text-xs border border-theme-border/60 text-text-2 rounded-none font-sans"
                >
                  {{ tag }}
                </span>
              </div>

              <!-- 梗概描述 (易读无衬线) -->
              <p class="text-xs text-text-2 font-sans leading-relaxed line-clamp-2 mb-3">
                {{ mat.description }}
              </p>
            </div>

            <!-- 底栏：闭环指标与行动 -->
            <div class="pt-2.5 border-t border-theme-border/50 flex items-center justify-between text-xs font-serif">
              <span class="text-text-2 font-mono text-xs">
                {{ mat.knowledgeCount }} 考点 · {{ mat.reviewCount }} 次研读
              </span>

              <span class="font-bold flex items-center gap-1 text-brand text-xs">
                <span>进入研读</span>
                <ArrowRight class="w-3 h-3" />
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
    </main>

    <!-- 6. 产品核心闭环说明弹窗 (学习闭环而非 AI 解说) -->
    <div
      v-if="showProductClosedLoopModal"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      @click.self="showProductClosedLoopModal = false"
    >
      <div
        class="w-full max-w-xl rounded-none border border-theme-border/80 bg-theme-card p-6 sm:p-7 shadow-xl relative space-y-5 text-theme-ink font-serif"
      >
        <div class="flex items-center justify-between pb-3 border-b border-theme-border/60">
          <div class="flex items-center gap-2">
            <span class="w-7 h-7 rounded-none bg-theme-accent/15 text-theme-accent flex items-center justify-center">
              <Layers class="w-4 h-4" />
            </span>
            <div>
              <h3 class="font-bold text-base text-theme-ink">
                墨简研习 · 核心学习闭环
              </h3>
              <p class="text-[11px] font-sans text-theme-muted">
                四位一体学术研学工程：从文献精读至长效掌握决策
              </p>
            </div>
          </div>
          <button
            type="button"
            @click="showProductClosedLoopModal = false"
            class="p-1 text-theme-muted hover:text-theme-ink cursor-pointer"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <!-- 4 步闭环卡片流 -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 font-sans text-xs">
          <div class="p-3 rounded-none border border-theme-border/60 bg-theme-surface space-y-1">
            <div class="flex items-center gap-2 text-theme-accent font-bold font-serif">
              <span class="w-5 h-5 rounded-none bg-theme-accent/15 text-theme-accent flex items-center justify-center text-[11px] font-mono">1</span>
              <span>讲义原文 (Text)</span>
            </div>
            <p class="text-theme-secondary leading-relaxed text-[11px]">
              以真实书本装帧承载讲义原貌，保留章节结构与 LaTeX 数学公式严密排版。
            </p>
          </div>

          <div class="p-3 rounded-none border border-theme-border/60 bg-theme-surface space-y-1">
            <div class="flex items-center gap-2 text-theme-accent font-bold font-serif">
              <span class="w-5 h-5 rounded-none bg-theme-accent/15 text-theme-accent flex items-center justify-center text-[11px] font-mono">2</span>
              <span>考点解构 (Deconstruct)</span>
            </div>
            <p class="text-theme-secondary leading-relaxed text-[11px]">
              智能提炼段落核心定理与定义，逐条生成具备原文锚定关系的知识点树。
            </p>
          </div>

          <div class="p-3 rounded-none border border-theme-border/60 bg-theme-surface space-y-1">
            <div class="flex items-center gap-2 text-theme-accent font-bold font-serif">
              <span class="w-5 h-5 rounded-none bg-theme-accent/15 text-theme-accent flex items-center justify-center text-[11px] font-mono">3</span>
              <span>研习答题 (Solve & Prove)</span>
            </div>
            <p class="text-theme-secondary leading-relaxed text-[11px]">
              对开书卷边读边答，每道考题均能一键回跳原文出处，由真实后端校验溯源。
            </p>
          </div>

          <div class="p-3 rounded-none border border-theme-border/60 bg-theme-surface space-y-1">
            <div class="flex items-center gap-2 text-theme-accent font-bold font-serif">
              <span class="w-5 h-5 rounded-none bg-theme-accent/15 text-theme-accent flex items-center justify-center text-[11px] font-mono">4</span>
              <span>掌握度分析 (Analytics)</span>
            </div>
            <p class="text-theme-secondary leading-relaxed text-[11px]">
              六维雷达与单色深浅柱状图定位薄弱项，直接推导针对性强化复习决策。
            </p>
          </div>
        </div>

        <div class="pt-2 flex justify-end">
          <button
            type="button"
            @click="showProductClosedLoopModal = false; handleStartStudy(STUDY_MATERIALS_DATA[0])"
            class="px-5 py-2 text-xs font-bold bg-theme-accent hover:bg-theme-accent-hover text-white rounded-none cursor-pointer transition-colors"
          >
            立即开卷体验闭环
          </button>
        </div>
      </div>
    </div>

    <!-- 7. 讲义研习弹窗 (克制微角) -->
    <div
      v-if="selectedMaterialModal"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      @click.self="selectedMaterialModal = null"
    >
      <div
        class="w-full max-w-md rounded-none border border-theme-border/80 bg-theme-card p-6 shadow-xl relative space-y-4 text-theme-ink"
      >
        <div class="flex items-center justify-between pb-2.5 border-b border-theme-border/60">
          <h3 class="font-bold text-sm text-theme-ink">
            开启文献研读
          </h3>
          <button
            type="button"
            @click="selectedMaterialModal = null"
            class="p-1 text-theme-muted hover:text-theme-ink cursor-pointer"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <div class="w-full rounded-none overflow-hidden border border-theme-border/80">
          <StudyMaterialCover
            :title="selectedMaterialModal.title"
            :category="selectedMaterialModal.category"
            :serialCode="selectedMaterialModal.serialCode"
            :academicTheme="selectedMaterialModal.academicTheme"
            :masteryRate="selectedMaterialModal.masteryRate"
            :isDark="isDark"
            variant="standard"
          />
        </div>

        <div>
          <h4 class="font-bold text-sm mb-1 text-theme-ink">
            {{ selectedMaterialModal.title }}
          </h4>
          <p class="text-xs text-theme-secondary font-sans leading-relaxed">
            {{ selectedMaterialModal.description }}
          </p>
        </div>

        <div class="flex items-center justify-between pt-3 border-t border-theme-border/60 text-xs">
          <button
            type="button"
            @click="handleExploreInStudio(selectedMaterialModal)"
            class="px-3.5 py-1.5 rounded-none border border-theme-border hover:border-theme-accent bg-theme-surface text-theme-secondary hover:text-theme-accent flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <FileText class="w-3.5 h-3.5" />
            <span>考点解析工坊</span>
          </button>

          <button
            type="button"
            @click="handleStartStudy(selectedMaterialModal)"
            class="px-5 py-1.5 rounded-none font-bold bg-theme-accent hover:bg-theme-accent-hover text-white flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs"
          >
            <BookOpen class="w-3.5 h-3.5" />
            <span>进入研读答题</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
@reference "../../index.css";

/* 抽印本卡片基础 */
.case-card {
  border-radius: 0;
  border: 1px solid var(--border-subtle);
  background-color: var(--bg-card);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
  transition: transform 0.25s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.25s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.25s ease;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.case-card:hover {
  transform: translateY(-3px);
  border-color: var(--color-primary);
  box-shadow: 0 10px 20px -5px rgba(0, 0, 0, 0.1);
}

:global([data-theme="dark"]) .case-card:hover,
:global(.dark) .case-card:hover {
  box-shadow: 0 12px 24px -5px rgba(0, 0, 0, 0.6);
}

/* 竖排文字 */
.writing-vertical-rl {
  writing-mode: vertical-rl;
}
</style>
