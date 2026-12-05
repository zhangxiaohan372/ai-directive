<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue';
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
  Flame,
  Layers,
  Sparkles,
  Clock,
  PenLine,
  ChevronRight,
  Target,
  Trophy,
  Lightbulb,
  Calendar,
  Plus,
  RefreshCw,
  AlertCircle,
  Lock,
} from 'lucide-vue-next';
import { useAuth } from '../../composables/useAuth';
import { useStudyContext } from '../../composables/useStudyContext';
import { createCourse } from '../../api/courses';
import { getMasteryOverview, type MasteryOverview, type MasteryDetailItem } from '../../api/mastery';

export type AcademicTheme = 'math' | 'cs' | 'network' | 'econ' | 'linear-algebra';

export interface StudyMaterialItem {
  id: number;
  courseId: number;
  title: string;
  category: string;
  knowledgeCount: number;
  wordCount: number;
  masteryRate: number;
  academicTheme: AcademicTheme;
  serialCode: string;
  tags: string[];
  description: string;
  isReady: boolean;
  status: string;
  statusText: string;
}

export type CaseCardItem = StudyMaterialItem;

interface HomePortalProps {
  themeMode?: 'dark' | 'light';
}

const props = withDefaults(defineProps<HomePortalProps>(), {
  themeMode: 'dark',
});

const router = useRouter();

const emit = defineEmits<{
  (e: 'startSinglePlayer', materialId?: number): void;
  (e: 'openLobby'): void;
  (e: 'openStudio', materialId?: number): void;
  (e: 'toggleTheme'): void;
}>();

const { isAuthenticated, currentUser, openLogin } = useAuth();
const {
  courses,
  materials: rawMaterials,
  activeMaterialId,
  ensureCatalog,
  setActiveMaterial,
  upsertCourse,
} = useStudyContext();
const isDark = computed(() => props.themeMode === 'dark');

// ── 真实后端数据状态（课程与讲义共享全局上下文缓存） ──
const masteryOverview = ref<MasteryOverview>({
  totalKnowledgeCount: 0,
  masteredCount: 0,
  weakCount: 0,
  averageMasteryScore: 0,
  passRate: 0,
  items: [],
  weakPoints: [],
});

const isLoadingData = ref(false);
const loadError = ref<string | null>(null);

// 筛选与分页状态
const heroSearchText = ref('');
const searchQuery = ref('');
const selectedCourseId = ref<number | null>(null);
const showAllMaterials = ref(false);

const selectedMaterialModal = ref<StudyMaterialItem | null>(null);
const showProductClosedLoopModal = ref(false);

// 新建课程弹窗状态
const showCreateCourseModal = ref(false);
const newCourseName = ref('');
const newCourseDesc = ref('');
const isCreatingCourse = ref(false);
const createCourseError = ref('');

function inferAcademicTheme(title: string, courseName: string, id: number): AcademicTheme {
  const combined = `${title} ${courseName}`.toLowerCase();
  if (combined.includes('线性代数') || combined.includes('矩阵')) return 'linear-algebra';
  if (combined.includes('高数') || combined.includes('数学') || combined.includes('微积分')) return 'math';
  if (combined.includes('网络') || combined.includes('tcp') || combined.includes('协议')) return 'network';
  if (combined.includes('经济') || combined.includes('博弈')) return 'econ';
  if (
    combined.includes('设计模式') ||
    combined.includes('架构') ||
    combined.includes('软件') ||
    combined.includes('操作系统') ||
    combined.includes('java') ||
    combined.includes('类图')
  ) {
    return 'cs';
  }
  const themes: AcademicTheme[] = ['cs', 'math', 'network', 'linear-algebra', 'econ'];
  return themes[Math.abs(id) % themes.length];
}

function formatStatusLabel(status: string, masteryRate: number): string {
  switch (status) {
    case 'READY':
      if (masteryRate >= 80) return '已掌握 · 可复查';
      if (masteryRate > 0) return '研习中 · 建议巩固';
      return '解析就绪 · 待研读';
    case 'EXTRACTING':
      return '考点解构中';
    case 'UPLOADED':
      return '已上传 · 待解析';
    case 'FAILED':
      return '解析异常';
    default:
      return status || '解析就绪';
  }
}

function formatWordCount(count: number): string {
  if (!count || count <= 0) return '0 字';
  if (count >= 10000) return `${(count / 10000).toFixed(1)} 万字`;
  return `${count} 字`;
}

const courseNameMap = computed(() => {
  const map = new Map<number, string>();
  for (const c of courses.value) {
    map.set(c.id, c.name);
  }
  return map;
});

// 将后端 MaterialSummary 映射为卡片展示结构
const materialCards = computed<StudyMaterialItem[]>(() => {
  return rawMaterials.value.map((m) => {
    const courseName = courseNameMap.value.get(m.courseId) || `课程 #${m.courseId}`;
    const rate = Math.round(Number(m.masteryRate ?? 0));
    const wordCount = Number(m.wordCount ?? 0);
    const kpCount = Number(m.knowledgeCount ?? 0);
    const status = m.status || 'READY';
    const tags: string[] = [
      courseName.length > 12 ? `${courseName.slice(0, 12)}…` : courseName,
      `${kpCount} 个考点`,
      formatWordCount(wordCount),
    ];

    return {
      id: m.id,
      courseId: m.courseId,
      title: m.title,
      category: courseName,
      knowledgeCount: kpCount,
      wordCount,
      masteryRate: rate,
      academicTheme: inferAcademicTheme(m.title, courseName, m.id),
      serialCode: `DOC-${String(m.id).padStart(3, '0')}`,
      tags,
      description: `归属课程「${courseName}」，共收录 ${formatWordCount(wordCount)} 原文段落与 ${kpCount} 个可溯源核心知识点，当前综合掌握度 ${rate}%。`,
      isReady: status === 'READY',
      status,
      statusText: formatStatusLabel(status, rate),
    };
  });
});

// 推荐 3D 书架：优先展示考点最丰富的前 4 份真实讲义
const featuredBooks = computed<StudyMaterialItem[]>(() => {
  return [...materialCards.value]
    .sort((a, b) => b.knowledgeCount - a.knowledgeCount || b.wordCount - a.wordCount)
    .slice(0, 4);
});

// 继续研读主推荐资料：严格优先全局「当前在读」讲义，无记录时再回退至进行中或考点最全的资料
const resumeMaterial = computed<StudyMaterialItem | null>(() => {
  if (activeMaterialId.value !== null) {
    const activeCard = materialCards.value.find((m) => m.id === activeMaterialId.value);
    if (activeCard) return activeCard;
  }
  const inProgress = materialCards.value.find(
    (m) => m.knowledgeCount > 0 && m.masteryRate > 0 && m.masteryRate < 100
  );
  if (inProgress) return inProgress;
  return featuredBooks.value[0] || materialCards.value[0] || null;
});

// 按课程筛选 + 搜索关键词过滤
const filteredMaterials = computed<StudyMaterialItem[]>(() => {
  let list = materialCards.value;
  if (selectedCourseId.value !== null) {
    list = list.filter((m) => m.courseId === selectedCourseId.value);
  }
  const q = searchQuery.value.trim().toLowerCase();
  if (!q) return list;
  return list.filter(
    (item) =>
      item.title.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      item.serialCode.toLowerCase().includes(q) ||
      item.tags.some((t) => t.toLowerCase().includes(q))
  );
});

const visibleMaterials = computed<StudyMaterialItem[]>(() => {
  if (showAllMaterials.value || filteredMaterials.value.length <= 12) {
    return filteredMaterials.value;
  }
  return filteredMaterials.value.slice(0, 12);
});

const courseMaterialCounts = computed(() => {
  const counts = new Map<number, number>();
  for (const m of rawMaterials.value) {
    counts.set(m.courseId, (counts.get(m.courseId) || 0) + 1);
  }
  return counts;
});

const showEmptyCourses = ref(false);
const sortedCourses = computed(() => {
  return [...courses.value].sort((a, b) => {
    const diff = (courseMaterialCounts.value.get(b.id) || 0) - (courseMaterialCounts.value.get(a.id) || 0);
    return diff !== 0 ? diff : b.id - a.id;
  });
});
const emptyCourseCount = computed(() =>
  courses.value.filter((c) => (courseMaterialCounts.value.get(c.id) || 0) === 0).length
);
const visibleCourseTabs = computed(() => {
  if (showEmptyCourses.value) return sortedCourses.value;
  const nonEmpty = sortedCourses.value.filter(
    (c) => (courseMaterialCounts.value.get(c.id) || 0) > 0 || c.id === selectedCourseId.value
  );
  return nonEmpty.length > 0 ? nonEmpty : sortedCourses.value.slice(0, 6);
});

// 进度环动态计算（圆周长 = 2 * π * 30 ≈ 188.5）
const RING_CIRCUMFERENCE = 188.5;
const avgMasteryScore = computed(() => Number(masteryOverview.value.averageMasteryScore ?? 0));
const ringDashOffset = computed(() => {
  const clamped = Math.max(0, Math.min(100, avgMasteryScore.value));
  return Number((RING_CIRCUMFERENCE * (1 - clamped / 100)).toFixed(1));
});

const topWeakPoint = computed<MasteryDetailItem | null>(() => {
  return masteryOverview.value.weakPoints?.[0] || null;
});

// 最近学习足迹（从掌握度更新记录与资料列表动态生成）
interface RecentActivityItem {
  id: string;
  icon: any;
  title: string;
  subText: string;
  timeText: string;
  onClick: () => void;
}

function formatShortTime(iso?: string | null): string {
  if (!iso) return '待开启';
  const normalized = iso.replace('T', ' ');
  return normalized.length >= 16 ? normalized.slice(5, 16) : normalized;
}

const recentActivities = computed<RecentActivityItem[]>(() => {
  const acts: RecentActivityItem[] = [];

  // 1. 优先展示有真实得分变动记录的知识点
  const practiced = [...(masteryOverview.value.items || [])]
    .filter((i) => Number(i.masteryScore ?? 0) > 0 && i.updateTime)
    .sort((a, b) => String(b.updateTime || '').localeCompare(String(a.updateTime || '')))
    .slice(0, 2);

  for (const item of practiced) {
    acts.push({
      id: `mastery-${item.knowledgeId}`,
      icon: PenLine,
      title: `核验考点「${item.knowledgeName}」(${Math.round(Number(item.masteryScore))}%)`,
      subText: item.materialTitle,
      timeText: formatShortTime(item.updateTime),
      onClick: () => {
        sound.playStampThud();
        setActiveMaterial(item.materialId, { knowledgeId: item.knowledgeId });
        router.push({
          path: '/study',
          query: {
            materialId: String(item.materialId),
            knowledgeId: String(item.knowledgeId),
          },
        });
      },
    });
  }

  // 2. 用核心讲义补足至 3 条
  for (const mat of featuredBooks.value) {
    if (acts.length >= 3) break;
    acts.push({
      id: `mat-${mat.id}`,
      icon: BookOpen,
      title: mat.title,
      subText: `${mat.knowledgeCount} 个溯源考点 · 掌握度 ${mat.masteryRate}%`,
      timeText: mat.status === 'READY' ? '已就绪' : mat.status,
      onClick: () => handleStartStudy(mat),
    });
  }

  return acts;
});

// 4 大核心动作直达枢纽卡
const ACTION_HUBS = [
  {
    id: 'shelf',
    title: '进入书架',
    desc: '浏览全部真实讲义',
    icon: BookOpen,
    action: () => handleScrollToMaterials(),
  },
  {
    id: 'studio',
    title: '解析讲义',
    desc: '录入并提取知识点',
    icon: FileText,
    action: () => {
      sound.playPaperRustle();
      emit('openStudio');
    },
  },
  {
    id: 'quiz',
    title: '开始研习',
    desc: '原文溯源与答题记分',
    icon: PenLine,
    action: () => {
      sound.playStampThud();
      emit('startSinglePlayer', resumeMaterial.value?.id);
    },
  },
  {
    id: 'analytics',
    title: '掌握度分析',
    desc: '查看课程与考点报告',
    icon: BarChart3,
    action: () => {
      sound.playPaperRustle();
      router.push('/analytics');
    },
  },
];

// 4 步学习闭环数据
const CLOSED_LOOP_STEPS = [
  { id: 'step1', title: '研读讲义', desc: '深度理解知识', icon: BookOpen },
  { id: 'step2', title: '针对练习', desc: '巩固薄弱环节', icon: Target },
  { id: 'step3', title: '查看分析', desc: '精准定位问题', icon: BarChart3 },
  { id: 'step4', title: '持续进步', desc: '见证学术成长', icon: Trophy },
];

async function loadDashboardData(forceRefresh = false) {
  if (!isAuthenticated.value) {
    masteryOverview.value = {
      totalKnowledgeCount: 0,
      masteredCount: 0,
      weakCount: 0,
      averageMasteryScore: 0,
      passRate: 0,
      items: [],
      weakPoints: [],
    };
    loadError.value = null;
    return;
  }

  isLoadingData.value = true;
  loadError.value = null;
  try {
    const [, overview] = await Promise.all([
      ensureCatalog(forceRefresh),
      getMasteryOverview(),
    ]);
    masteryOverview.value = overview;
  } catch (err: any) {
    loadError.value = err?.message || '无法从后端加载学习资料，请检查服务状态或重新登录。';
  } finally {
    isLoadingData.value = false;
  }
}

async function handleCreateCourseSubmit() {
  const name = newCourseName.value.trim();
  if (!name) {
    createCourseError.value = '请输入课程名称';
    return;
  }
  isCreatingCourse.value = true;
  createCourseError.value = '';
  try {
    const created = await createCourse({
      name,
      description: newCourseDesc.value.trim() || undefined,
    });
    sound.playClueFound();
    upsertCourse(created);
    selectedCourseId.value = created.id;
    newCourseName.value = '';
    newCourseDesc.value = '';
    showCreateCourseModal.value = false;
  } catch (err: any) {
    createCourseError.value = err?.message || '创建课程失败';
  } finally {
    isCreatingCourse.value = false;
  }
}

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

const handleStartStudy = (item?: StudyMaterialItem | null) => {
  sound.playStampThud();
  selectedMaterialModal.value = null;
  if (item?.id) {
    setActiveMaterial(item.id, { courseId: item.courseId });
  }
  emit('startSinglePlayer', item?.id);
};

const handleExploreInStudio = (item?: StudyMaterialItem | null) => {
  sound.playPaperRustle();
  selectedMaterialModal.value = null;
  if (item?.id) {
    setActiveMaterial(item.id, { courseId: item.courseId });
  }
  emit('openStudio', item?.id);
};

const handleStartWeakAdvice = () => {
  sound.playPaperRustle();
  if (topWeakPoint.value) {
    setActiveMaterial(topWeakPoint.value.materialId, {
      knowledgeId: topWeakPoint.value.knowledgeId,
    });
    router.push({
      path: '/practice',
      query: {
        materialId: String(topWeakPoint.value.materialId),
        knowledgeId: String(topWeakPoint.value.knowledgeId),
      },
    });
  } else {
    router.push('/practice');
  }
};

const handleScrollToMaterials = () => {
  sound.playPaperRustle();
  const el = document.getElementById('study-materials-section');
  if (el) {
    el.scrollIntoView({ behavior: 'smooth' });
  }
};

onMounted(() => {
  void loadDashboardData();
});

watch(isAuthenticated, (authed) => {
  if (authed) {
    void loadDashboardData(true);
  }
});
</script>

<template>
  <div class="w-full min-h-screen font-serif flex flex-col text-theme-ink selection:bg-theme-accent/20 overflow-x-hidden transition-colors duration-200">
    <main class="w-full max-w-7xl mx-auto px-4 sm:px-8 py-5 space-y-4 sm:space-y-5 flex-1">
      <!-- 未登录同步引导横条 -->
      <section v-if="!isAuthenticated" class="w-full">
        <div class="w-full rounded-none border border-theme-accent/50 bg-theme-card p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
          <div class="flex items-center gap-3 text-left">
            <div class="w-9 h-9 rounded-none border border-theme-accent/40 bg-theme-accent/12 text-theme-accent flex items-center justify-center shrink-0">
              <Lock class="w-4 h-4" />
            </div>
            <div>
              <h3 class="text-xs sm:text-sm font-serif font-bold text-theme-ink">
                尚未登录学籍档案 · 登录后立即同步后端 MySQL 真实课程与讲义库
              </h3>
              <p class="text-xs font-sans text-theme-secondary mt-0.5">
                可使用预置账号 <span class="font-mono font-bold text-theme-ink">admin / 123456</span> 查看已落库的《设计模式》全套讲义，或注册新账号开启个人书架。
              </p>
            </div>
          </div>
          <button
            type="button"
            @click="openLogin()"
            class="btn-dossier-primary px-4 py-2 shrink-0"
          >
            <span>立即核验登录</span>
            <ArrowRight class="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      <!-- 加载异常提示条 -->
      <section v-if="loadError" class="w-full">
        <div class="w-full rounded-none border border-bad/40 bg-bad-bg/40 p-3.5 flex items-center justify-between gap-3 text-xs text-bad">
          <div class="flex items-center gap-2">
            <AlertCircle class="w-4 h-4 shrink-0" />
            <span>{{ loadError }}</span>
          </div>
          <button
            type="button"
            @click="loadDashboardData()"
            class="px-3 py-1 border border-bad/40 bg-theme-card text-theme-ink hover:border-theme-accent cursor-pointer flex items-center gap-1 shrink-0"
          >
            <RefreshCw class="w-3.5 h-3.5" />
            <span>重试</span>
          </button>
        </div>
      </section>

      <!-- ══════════════════════════════════════════════════════════════
           1. HERO 展台：左侧价值主标与融合检索框 + 右侧考究书案景片与竖排题字
           ══════════════════════════════════════════════════════════════ -->
      <section class="w-full">
        <div class="relative w-full rounded-none border border-theme-border/80 bg-theme-card p-6 sm:p-8 lg:p-10 shadow-xs overflow-hidden flex flex-col lg:flex-row items-center justify-between gap-6">
          <div class="w-full lg:max-w-xl space-y-4 sm:space-y-5 text-left relative z-10">
            <h1 class="text-2xl sm:text-3xl lg:text-[38px] font-serif font-black tracking-tight leading-[1.26] text-theme-ink">
              让每份讲义都能透彻研读，
              <br />
              每一道考题都能<span class="text-theme-accent">精准溯源</span>。
            </h1>

            <p class="text-xs sm:text-sm font-sans leading-relaxed text-theme-secondary max-w-lg">
              <template v-if="isAuthenticated">
                欢迎回来，{{ currentUser?.name || currentUser?.badgeNo }}。当前档案已收录 {{ courses.length }} 门课程、{{ rawMaterials.length }} 份讲义与 {{ masteryOverview.totalKnowledgeCount }} 个溯源考点。
              </template>
              <template v-else>
                收录专业课程讲义与核心复习笔记。支持考点逐段锚定原文、即时研答核验与掌握度长效追踪。
              </template>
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
                    placeholder="搜索讲义标题、课程名或档号..."
                    class="w-full text-xs font-sans bg-transparent text-theme-ink placeholder:text-theme-muted/70 focus:outline-hidden"
                  />
                </div>
                <button
                  type="submit"
                  class="btn-dossier-primary px-4 py-2 shrink-0"
                >
                  <span>检索文库</span>
                  <ArrowRight class="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          </div>

          <!-- 右侧：真实书案微景片与竖排题字印章 -->
          <div class="relative w-full lg:w-auto flex items-center justify-end z-10">
            <div class="flex items-center gap-4 sm:gap-6">
              <div class="hidden sm:flex flex-col items-center select-none opacity-85">
                <span class="font-serif text-xs sm:text-sm text-theme-ink tracking-widest writing-vertical-rl font-bold leading-loose">
                  以书为舟
                </span>
                <span class="font-serif text-xs sm:text-sm text-theme-ink tracking-widest writing-vertical-rl font-bold leading-loose mt-2">
                  以学为帆
                </span>
                <div
                  class="mt-2.5 w-6 h-6 rounded-none border border-theme-accent/80 bg-theme-accent/15 text-theme-accent flex items-center justify-center font-serif text-[11px] font-black shadow-xs"
                >
                  墨
                </div>
              </div>

              <div class="w-48 sm:w-64 h-36 sm:h-44 rounded-none overflow-hidden border border-theme-border/70 shadow-inner relative">
                <img
                  :src="scholarCornerVignette"
                  alt="研学书案"
                  class="w-full h-full object-cover object-center filter saturate-85 brightness-95 dark:brightness-80"
                />
                <div class="absolute inset-0 bg-linear-to-l from-transparent via-transparent to-theme-card/60 pointer-events-none" />
              </div>
            </div>
          </div>

          <div
            class="absolute right-0 top-0 bottom-0 w-80 sm:w-96 pointer-events-none opacity-15 dark:opacity-8 mix-blend-multiply dark:mix-blend-screen bg-no-repeat bg-right bg-cover"
            :style="{ backgroundImage: `url(${scholarCornerVignette})` }"
          />
        </div>
      </section>

      <!-- ══════════════════════════════════════════════════════════════
           2. 继续学习横条 (由真实数据库资料动态驱动)
           ══════════════════════════════════════════════════════════════ -->
      <section class="w-full">
        <div class="w-full sm:h-[72px] rounded-none border border-theme-border/80 bg-theme-card p-3.5 sm:px-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
          <div class="flex items-center gap-3.5 min-w-0">
            <div class="w-10 h-10 rounded-none bg-theme-accent/12 border border-theme-accent/25 flex items-center justify-center shrink-0 text-theme-accent">
              <BookOpen class="w-5 h-5" />
            </div>
            <div class="min-w-0 text-left">
              <div class="flex items-center gap-2 mb-0.5">
                <span class="px-1.5 py-0.5 rounded-none text-xs font-sans font-bold bg-theme-accent text-theme-on-accent shrink-0">
                  {{ resumeMaterial && resumeMaterial.id === activeMaterialId ? '当前在读' : '继续研读' }}
                </span>
                <span class="text-xs sm:text-sm font-serif font-bold text-text-1 truncate">
                  {{ resumeMaterial ? resumeMaterial.title : '等待导入或同步学习讲义' }}
                </span>
              </div>
              <p class="text-xs text-text-2 font-sans truncate">
                <template v-if="resumeMaterial">
                  归属：{{ resumeMaterial.category }} · 共 {{ resumeMaterial.knowledgeCount }} 个溯源考点 · 当前综合掌握度 {{ resumeMaterial.masteryRate }}% · {{ formatWordCount(resumeMaterial.wordCount) }}
                </template>
                <template v-else-if="isAuthenticated">
                  当前书架暂无已解析资料，点击右侧前往解析工坊导入第一份 Markdown / 文本讲义。
                </template>
                <template v-else>
                  登录后自动续接你上次的研读进度与掌握度记录。
                </template>
              </p>
            </div>
          </div>

          <button
            v-if="resumeMaterial"
            type="button"
            @click="handleStartStudy(resumeMaterial)"
            class="btn-dossier-primary px-5 py-2.5 shrink-0"
          >
            <span>继续研读</span>
            <ArrowRight class="w-3.5 h-3.5" />
          </button>
          <button
            v-else-if="isAuthenticated"
            type="button"
            @click="emit('openStudio')"
            class="btn-dossier-primary px-5 py-2.5 shrink-0"
          >
            <span>导入讲义</span>
            <ArrowRight class="w-3.5 h-3.5" />
          </button>
          <button
            v-else
            type="button"
            @click="openLogin()"
            class="btn-dossier-primary px-5 py-2.5 shrink-0"
          >
            <span>登录同步</span>
            <ArrowRight class="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      <!-- ══════════════════════════════════════════════════════════════
           3. 核心功能直达枢纽卡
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
           4. 主体核心研学区 (严格 2x2 笛卡尔对齐网格)
           ══════════════════════════════════════════════════════════════ -->
      <section class="w-full">
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-stretch">
          <!-- Row 1 Left (8 列): 重点讲义书架 (7 列) + 学习进度总览 (5 列) -->
          <div class="lg:col-span-8 grid grid-cols-1 md:grid-cols-12 gap-4 lg:gap-5 items-stretch">
            <!-- 重点讲义书架 (7 列) -->
            <div class="md:col-span-7 p-4 sm:p-5 rounded-none border border-theme-border/80 bg-theme-card shadow-xs flex flex-col justify-between">
              <div>
                <div class="flex items-center justify-between pb-3 border-b border-theme-border/50 mb-3.5">
                  <div class="flex items-center gap-2">
                    <span class="text-brand font-serif font-bold text-sm flex items-center gap-1.5">
                      <Flame class="w-4 h-4 fill-brand/20" />
                      <span>重点讲义书架</span>
                    </span>
                    <span class="hidden sm:inline text-xs text-text-2 font-sans">
                      按考点密度推荐的核心研读资料
                    </span>
                  </div>

                  <button
                    type="button"
                    @click="handleScrollToMaterials"
                    class="text-xs font-serif text-brand hover:brightness-110 font-bold flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <span>全部 ({{ rawMaterials.length }})</span>
                    <ArrowRight class="w-3.5 h-3.5" />
                  </button>
                </div>

                <!-- 真实 3D 实体书架展台 -->
                <div v-if="featuredBooks.length > 0" class="flex flex-col">
                  <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 items-end pb-1">
                    <div
                      v-for="(book, idx) in featuredBooks"
                      :key="book.id"
                      @click="handleMaterialCardClick(book)"
                      class="group cursor-pointer flex flex-col"
                    >
                      <div class="relative w-full transition-all duration-300 group-hover:-translate-y-2 group-hover:drop-shadow-md">
                        <span
                          v-if="idx === 0"
                          class="absolute -top-1.5 -left-1 px-1.5 py-0.5 rounded-none bg-theme-accent text-theme-on-accent text-[11px] font-sans font-bold shadow-xs z-20 pointer-events-none"
                        >
                          主卷
                        </span>
                        <StudyMaterialCover
                          :title="book.title"
                          :category="book.category"
                          :academicTheme="book.academicTheme"
                          :masteryRate="book.masteryRate"
                          :isDark="isDark"
                          variant="book3d"
                        />
                      </div>
                    </div>
                  </div>

                  <div class="dossier-shelf-plank w-full h-2.5 rounded-none relative mb-3">
                    <div class="absolute inset-x-0 bottom-0 h-[1.5px] bg-black/15 dark:bg-black/50" />
                  </div>

                  <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div
                      v-for="book in featuredBooks"
                      :key="book.id"
                      @click="handleMaterialCardClick(book)"
                      class="cursor-pointer group text-left space-y-1"
                    >
                      <h4 class="font-serif font-bold text-xs text-text-1 group-hover:text-brand transition-colors line-clamp-2 leading-snug h-8 flex items-start">
                        {{ book.title }}
                      </h4>

                      <div class="flex items-center justify-between text-[11px] text-text-2 font-mono pt-0.5">
                        <span>{{ book.knowledgeCount }} 考点</span>
                        <span
                          class="font-bold"
                          :class="book.masteryRate >= 80 ? 'text-ok' : 'text-warn'"
                        >
                          {{ book.masteryRate }}%
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <!-- 空状态 / 加载中 -->
                <div v-else class="py-10 text-center space-y-2.5 text-xs text-theme-muted">
                  <p v-if="isLoadingData">正在同步后端讲义文库...</p>
                  <p v-else-if="isAuthenticated">书架尚空，前往解析工坊导入第一份 Markdown 讲义。</p>
                  <p v-else>登录后展示已落库的核心课程讲义书架。</p>
                </div>
              </div>
            </div>

            <!-- 学习进度总览 (5 列，完全由 /api/mastery/overview 驱动) -->
            <div class="md:col-span-5 p-4 sm:p-5 rounded-none border border-theme-border/80 bg-theme-card shadow-xs flex flex-col justify-between">
              <div>
                <div class="flex items-center justify-between pb-3 border-b border-theme-border/50 mb-3.5">
                  <div class="flex items-center gap-1.5 text-text-1 font-serif font-bold text-sm">
                    <BarChart3 class="w-4 h-4 text-brand" />
                    <span>学习进度总览</span>
                  </div>
                  <span class="text-xs font-sans text-text-2 flex items-center gap-1">
                    <Calendar class="w-3 h-3 text-brand" />
                    <span>实时统计</span>
                  </span>
                </div>

                <!-- 核心数据行：动态环形图 + 右侧三项统计 -->
                <div class="grid grid-cols-12 gap-3 items-center py-1">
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
                          :stroke-dasharray="RING_CIRCUMFERENCE"
                          :stroke-dashoffset="ringDashOffset"
                          fill="transparent"
                        />
                      </svg>
                      <div class="absolute inset-0 flex flex-col items-center justify-center">
                        <span class="font-serif font-black text-sm sm:text-base text-text-1">
                          {{ avgMasteryScore.toFixed(1) }}%
                        </span>
                        <span class="text-[11px] font-sans text-text-2">
                          平均掌握
                        </span>
                      </div>
                    </div>
                  </div>

                  <div class="col-span-7 space-y-2 text-xs font-serif">
                    <div class="flex items-center justify-between">
                      <span class="flex items-center gap-1.5 text-text-2">
                        <BookOpen class="w-3 h-3 text-brand" />
                        <span>已掌握考点</span>
                      </span>
                      <span class="font-bold text-text-1 font-mono">
                        {{ masteryOverview.masteredCount }} / {{ masteryOverview.totalKnowledgeCount }}
                      </span>
                    </div>

                    <div class="flex items-center justify-between">
                      <span class="flex items-center gap-1.5 text-text-2">
                        <Target class="w-3 h-3 text-brand" />
                        <span>达标通过率</span>
                      </span>
                      <span class="font-bold text-text-1 font-mono">
                        {{ Number(masteryOverview.passRate ?? 0).toFixed(1) }}%
                      </span>
                    </div>

                    <div class="flex items-center justify-between">
                      <span class="flex items-center gap-1.5 text-text-2">
                        <AlertCircle class="w-3 h-3 text-warn" />
                        <span>待攻克薄弱</span>
                      </span>
                      <span class="font-bold text-warn font-mono">
                        {{ masteryOverview.weakCount }} 项
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <!-- 底部动态学习建议卡片 -->
              <div
                @click="handleStartWeakAdvice"
                class="mt-3 p-3 rounded-none border border-theme-border/60 bg-theme-surface/70 hover:border-brand/50 cursor-pointer transition-colors group text-left"
              >
                <div class="flex items-center gap-1 text-xs font-serif font-bold text-brand mb-0.5">
                  <Lightbulb class="w-3.5 h-3.5" />
                  <span>靶向复习建议</span>
                </div>
                <p class="text-xs font-sans text-text-2 line-clamp-2 leading-relaxed group-hover:text-text-1 transition-colors">
                  <template v-if="topWeakPoint">
                    「{{ topWeakPoint.knowledgeName }}」（{{ topWeakPoint.materialTitle }}）当前掌握度 {{ Math.round(Number(topWeakPoint.masteryScore)) }}%，点击立即开展薄弱点强化练习。
                  </template>
                  <template v-else-if="isAuthenticated && masteryOverview.totalKnowledgeCount > 0">
                    全部 {{ masteryOverview.totalKnowledgeCount }} 个知识点均已达到 80% 以上掌握度，可进入分析看板复核。
                  </template>
                  <template v-else>
                    登录后系统将自动扫描低于 80% 掌握度的薄弱知识点并生成强化路径。
                  </template>
                </p>
              </div>
            </div>
          </div>

          <!-- Row 1 Right (4 列): 最近学习记录 -->
          <div class="lg:col-span-4 p-4 sm:p-5 rounded-none border border-theme-border/80 bg-theme-card shadow-xs flex flex-col justify-between">
            <div>
              <div class="flex items-center justify-between pb-3 border-b border-theme-border/50 mb-3">
                <div class="flex items-center gap-1.5 text-text-1 font-serif font-bold text-sm">
                  <Clock class="w-4 h-4 text-brand" />
                  <span>最近学习与档案</span>
                </div>
                <button
                  type="button"
                  @click="sound.playPaperRustle(); router.push('/analytics');"
                  class="text-xs font-serif text-brand hover:brightness-110 font-bold flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <span>分析报告</span>
                  <ChevronRight class="w-3.5 h-3.5" />
                </button>
              </div>

              <div v-if="recentActivities.length > 0" class="divide-y divide-theme-border/40 text-left">
                <div
                  v-for="act in recentActivities"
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
                      <p class="text-[11px] font-sans text-text-3 truncate mt-0.5">
                        {{ act.subText }}
                      </p>
                    </div>
                  </div>
                  <span class="text-xs font-mono text-text-3 shrink-0 flex items-center gap-1 pl-1 text-right whitespace-nowrap pt-0.5">
                    <span>{{ act.timeText }}</span>
                    <ChevronRight class="w-3 h-3 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
                  </span>
                </div>
              </div>

              <div v-else class="py-8 text-center text-xs text-theme-muted">
                完成首次核验答题后，此处将实时记录你的最新研习足迹。
              </div>
            </div>
          </div>

          <!-- Row 2 Left (8 列): 学习闭环 · 步步提升 -->
          <div class="lg:col-span-8 rounded-none border border-theme-border/80 bg-theme-card p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3 relative overflow-hidden">
            <div class="flex items-center gap-2 self-start sm:self-center shrink-0">
              <span class="w-2 h-2 rounded-none bg-brand rotate-45" />
              <h3 class="font-serif font-bold text-xs sm:text-sm text-text-1 tracking-wide">
                学习闭环 · 步步提升
              </h3>
            </div>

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

                <span
                  v-if="idx < CLOSED_LOOP_STEPS.length - 1"
                  class="hidden sm:inline-block text-text-3/50 text-xs mx-auto"
                >
                  →
                </span>
              </div>
            </div>

            <button
              type="button"
              @click="showProductClosedLoopModal = true"
              class="text-xs font-serif text-brand hover:brightness-110 font-bold flex items-center gap-1 cursor-pointer transition-colors shrink-0"
            >
              <span>更多</span>
              <ChevronRight class="w-3.5 h-3.5" />
            </button>

            <div
              class="absolute right-0 top-0 bottom-0 w-64 pointer-events-none opacity-10 dark:opacity-5 mix-blend-multiply dark:mix-blend-screen bg-no-repeat bg-right bg-cover"
              :style="{ backgroundImage: `url(${scholarCornerVignette})` }"
            />
          </div>

          <!-- Row 2 Right (4 列): 强化练习入口卡 -->
          <div
            @click="handleStartWeakAdvice"
            class="lg:col-span-4 dossier-promo-card group p-4 sm:p-5 rounded-none border border-theme-border-strong/60 shadow-xs relative overflow-hidden cursor-pointer hover:shadow-md transition-all select-none text-left flex items-center justify-between"
          >
            <div class="relative z-10 space-y-1 max-w-[75%]">
              <h4 class="font-serif font-bold text-xs sm:text-sm promo-title flex items-center gap-1.5">
                <Sparkles class="w-4 h-4 promo-accent" />
                <span>薄弱考点专项强化</span>
              </h4>
              <p class="text-xs font-sans promo-muted leading-tight">
                {{ masteryOverview.weakCount > 0 ? `当前共有 ${masteryOverview.weakCount} 个考点低于 80% 达标线` : '智能诊断 · 精准溯源 · 考点速测' }}
              </p>
              <div class="pt-0.5">
                <span class="inline-flex items-center gap-1 text-xs font-serif font-bold promo-accent group-hover:translate-x-0.5 transition-all">
                  <span>进入专项攻坚</span>
                  <ArrowRight class="w-3 h-3" />
                </span>
              </div>
            </div>

            <div class="opacity-25 group-hover:opacity-40 transition-opacity pointer-events-none pr-1">
              <BookOpen class="w-14 h-14 promo-accent stroke-1" />
            </div>
          </div>
        </div>
      </section>

      <!-- ══════════════════════════════════════════════════════════════
           5. 研读书架 · 真实课程与讲义文库
           ══════════════════════════════════════════════════════════════ -->
      <section id="study-materials-section" class="w-full pt-2">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
          <div>
            <div class="flex items-center gap-2">
              <h2 class="text-base sm:text-lg font-bold text-text-1 tracking-wide">
                研读书架 · 讲义文库
              </h2>
              <span class="text-xs text-text-2 font-sans">
                | 实时关联后端数据库课程与讲义，开卷进入对开精读与考点研答
              </span>
            </div>

            <!-- 课程动态筛选标签 + 新建课程 -->
            <div class="flex items-center gap-1.5 mt-2.5 flex-wrap">
              <button
                type="button"
                @click="selectedCourseId = null"
                class="px-3 py-1 text-xs font-serif rounded-none transition-colors cursor-pointer border"
                :class="selectedCourseId === null ? 'bg-theme-accent text-theme-on-accent border-theme-accent font-bold' : 'bg-theme-surface/70 text-text-2 border-theme-border/60 hover:text-text-1'"
              >
                全部 ({{ rawMaterials.length }})
              </button>

              <button
                v-for="course in visibleCourseTabs"
                :key="course.id"
                type="button"
                @click="selectedCourseId = course.id"
                class="px-3 py-1 text-xs font-serif rounded-none transition-colors cursor-pointer border"
                :class="selectedCourseId === course.id ? 'bg-theme-accent text-theme-on-accent border-theme-accent font-bold' : 'bg-theme-surface/70 text-text-2 border-theme-border/60 hover:text-text-1'"
              >
                {{ course.name }} ({{ courseMaterialCounts.get(course.id) || 0 }})
              </button>

              <button
                v-if="emptyCourseCount > 0"
                type="button"
                @click="showEmptyCourses = !showEmptyCourses"
                class="px-2.5 py-1 text-xs font-sans rounded-none transition-colors cursor-pointer border border-theme-border/50 text-theme-muted hover:text-theme-ink bg-theme-surface/40"
              >
                {{ showEmptyCourses ? '收起空课程' : `更多空课程 (+${emptyCourseCount})` }}              </button>

              <button
                v-if="isAuthenticated"
                type="button"
                @click="showCreateCourseModal = true; createCourseError = ''; sound.playPaperRustle();"
                class="px-2.5 py-1 text-xs font-serif rounded-none transition-colors cursor-pointer border border-dashed border-theme-accent/60 text-theme-accent hover:bg-theme-accent/10 flex items-center gap-1"
              >
                <Plus class="w-3 h-3" />
                <span>新建课程</span>
              </button>
            </div>
          </div>

          <!-- 搜索栏、刷新与导入操作 -->
          <div class="flex items-center gap-2 self-start md:self-end">
            <div class="relative w-full sm:w-56">
              <Search class="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-text-3" />
              <input
                type="text"
                v-model="searchQuery"
                placeholder="搜索文献、课程、档号..."
                class="w-full pl-8 pr-3 py-1.5 text-xs font-sans rounded-none border border-theme-border/80 bg-theme-surface text-text-1 placeholder:text-text-3/60 focus:outline-hidden focus:border-brand transition-colors"
              />
            </div>

            <button
              v-if="isAuthenticated"
              type="button"
              @click="loadDashboardData(true)"
              :disabled="isLoadingData"
              class="p-1.5 rounded-none border border-theme-border/80 bg-theme-surface text-text-2 hover:text-brand hover:border-brand cursor-pointer transition-colors disabled:opacity-50"
              title="刷新书架数据"
            >
              <RefreshCw class="w-3.5 h-3.5" :class="{ 'animate-spin': isLoadingData }" />
            </button>

            <button
              type="button"
              @click="sound.playPaperRustle(); emit('openStudio');"
              class="text-xs font-serif text-brand hover:brightness-110 font-bold flex items-center gap-1 shrink-0 px-2.5 py-1.5 rounded-none border border-brand/30 bg-brand/10 cursor-pointer transition-colors"
            >
              <FileText class="w-3.5 h-3.5" />
              <span>导入讲义</span>
            </button>
          </div>
        </div>

        <!-- 讲义卡片网格 -->
        <div v-if="visibleMaterials.length > 0" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div
            v-for="mat in visibleMaterials"
            :key="mat.id"
            @click="handleMaterialCardClick(mat)"
            class="case-card group cursor-pointer text-left relative"
            :class="{ 'ring-1 ring-theme-accent border-theme-accent': mat.id === activeMaterialId }"
          >
            <span
              v-if="mat.id === activeMaterialId"
              class="absolute top-2 left-2 z-20 px-1.5 py-0.5 rounded-none bg-theme-accent text-theme-on-accent text-[11px] font-serif font-bold shadow-xs pointer-events-none"
            >
              当前在读
            </span>
            <StudyMaterialCover
              :title="mat.title"
              :category="mat.category"
              :serialCode="mat.serialCode"
              :academicTheme="mat.academicTheme"
              :masteryRate="mat.masteryRate"
              :pageMeta="formatWordCount(mat.wordCount)"
              :isDark="isDark"
              variant="standard"
            />

            <div class="p-3.5 flex flex-col justify-between flex-1 bg-theme-surface">
              <div>
                <h3 class="font-serif font-bold text-xs sm:text-sm text-text-1 group-hover:text-brand transition-colors mb-2 line-clamp-2 leading-snug min-w-0">
                  {{ mat.title }}
                </h3>

                <div class="flex flex-wrap items-center gap-1 mb-2.5">
                  <span
                    v-for="tag in mat.tags"
                    :key="tag"
                    class="px-1.5 py-0.5 text-xs border border-theme-border/60 text-text-2 rounded-none font-sans"
                  >
                    {{ tag }}
                  </span>
                </div>

                <p class="text-xs text-text-2 font-sans leading-relaxed line-clamp-2 mb-3">
                  {{ mat.statusText }} · {{ mat.description }}
                </p>
              </div>

              <div class="pt-2.5 border-t border-theme-border/50 flex items-center justify-between text-xs font-serif">
                <span class="text-text-2 font-mono text-xs">
                  {{ mat.knowledgeCount }} 考点 · {{ mat.masteryRate }}%
                </span>

                <span class="font-bold flex items-center gap-1 text-brand text-xs">
                  <span>进入研读</span>
                  <ArrowRight class="w-3 h-3" />
                </span>
              </div>
            </div>
          </div>
        </div>

        <!-- 空态提示 -->
        <div
          v-else
          class="p-10 rounded-none border border-dashed border-theme-border-strong bg-theme-card/70 text-center space-y-3"
        >
          <p class="text-sm font-serif font-bold text-theme-ink">
            {{ isLoadingData ? '正在从后端加载讲义数据...' : !isAuthenticated ? '请先登录以加载个人讲义库' : '当前筛选条件下暂无学习资料' }}
          </p>
          <p class="text-xs font-sans text-theme-secondary">
            {{ !isAuthenticated ? '点击右上角或下方按钮，使用 admin / 123456 体验完整数据联调。' : '你可以切换课程标签、清空搜索词，或前往解析工坊导入新讲义。' }}
          </p>
          <div class="pt-1 flex justify-center gap-3">
            <button
              v-if="!isAuthenticated"
              type="button"
              @click="openLogin()"
              class="btn-dossier-primary px-4 py-2"
            >
              立即登录
            </button>
            <button
              v-else
              type="button"
              @click="emit('openStudio')"
              class="btn-dossier-primary px-4 py-2"
            >
              前往解析工坊导入讲义
            </button>
          </div>
        </div>

        <!-- 展开全部 / 收起控制 -->
        <div
          v-if="filteredMaterials.length > 12"
          class="mt-5 flex justify-center"
        >
          <button
            type="button"
            @click="showAllMaterials = !showAllMaterials"
            class="btn-dossier-secondary px-5 py-2 text-xs"
          >
            {{ showAllMaterials ? '收起部分讲义' : `展开全部 ${filteredMaterials.length} 份讲义` }}
          </button>
        </div>
      </section>
    </main>

    <!-- 6. 新建课程弹窗 -->
    <div
      v-if="showCreateCourseModal"
      class="dossier-modal-backdrop"
      @click.self="showCreateCourseModal = false"
    >
      <div class="dossier-modal-dialog max-w-md p-6 space-y-4">
        <div class="flex items-center justify-between pb-2.5 border-b border-theme-border/60">
          <h3 class="font-bold text-sm text-theme-ink">创建新课程归档</h3>
          <button
            type="button"
            @click="showCreateCourseModal = false"
            class="p-1 text-theme-muted hover:text-theme-ink cursor-pointer"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <form @submit.prevent="handleCreateCourseSubmit" class="space-y-3 text-left">
          <div class="space-y-1">
            <label class="text-xs font-bold text-theme-ink block">课程名称 *</label>
            <input
              v-model="newCourseName"
              type="text"
              placeholder="例如：操作系统期末复习、数据结构与算法"
              class="w-full px-3 py-2 text-xs font-sans rounded-none border border-theme-border bg-theme-surface text-theme-ink outline-none focus:border-theme-accent"
            />
          </div>

          <div class="space-y-1">
            <label class="text-xs font-bold text-theme-ink block">课程简介（可选）</label>
            <textarea
              v-model="newCourseDesc"
              rows="3"
              placeholder="简要记录课程范围、考试重点或参考教材..."
              class="w-full px-3 py-2 text-xs font-sans rounded-none border border-theme-border bg-theme-surface text-theme-ink outline-none focus:border-theme-accent resize-none"
            />
          </div>

          <p v-if="createCourseError" class="text-xs text-bad">{{ createCourseError }}</p>

          <div class="flex items-center justify-end gap-2 pt-2 border-t border-theme-border/50">
            <button
              type="button"
              @click="showCreateCourseModal = false"
              class="btn-dossier-secondary px-3.5 py-1.5"
            >
              取消
            </button>
            <button
              type="submit"
              :disabled="isCreatingCourse"
              class="btn-dossier-primary px-4 py-1.5"
            >
              {{ isCreatingCourse ? '创建中...' : '确认创建' }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- 7. 产品核心闭环说明弹窗 -->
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

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 font-sans text-xs">
          <div class="p-3 rounded-none border border-theme-border/60 bg-theme-surface space-y-1">
            <div class="flex items-center gap-2 text-theme-accent font-bold font-serif">
              <span class="w-5 h-5 rounded-none bg-theme-accent/15 text-theme-accent flex items-center justify-center text-[11px] font-mono">1</span>
              <span>讲义原文 (Text)</span>
            </div>
            <p class="text-theme-secondary leading-relaxed text-[11px]">
              后端结构化切分段落并保留标题路径面包屑，兼容数学公式与代码讲义排版。
            </p>
          </div>

          <div class="p-3 rounded-none border border-theme-border/60 bg-theme-surface space-y-1">
            <div class="flex items-center gap-2 text-theme-accent font-bold font-serif">
              <span class="w-5 h-5 rounded-none bg-theme-accent/15 text-theme-accent flex items-center justify-center text-[11px] font-mono">2</span>
              <span>考点解构 (Deconstruct)</span>
            </div>
            <p class="text-theme-secondary leading-relaxed text-[11px]">
              自动提炼段落核心知识点并持久化至数据库，支持在工坊内二次增删改查。
            </p>
          </div>

          <div class="p-3 rounded-none border border-theme-border/60 bg-theme-surface space-y-1">
            <div class="flex items-center gap-2 text-theme-accent font-bold font-serif">
              <span class="w-5 h-5 rounded-none bg-theme-accent/15 text-theme-accent flex items-center justify-center text-[11px] font-mono">3</span>
              <span>研习答题 (Solve &amp; Prove)</span>
            </div>
            <p class="text-theme-secondary leading-relaxed text-[11px]">
              对开书卷边读边答，核验时实时调用后端出处校验内核与掌握度记分落库。
            </p>
          </div>

          <div class="p-3 rounded-none border border-theme-border/60 bg-theme-surface space-y-1">
            <div class="flex items-center gap-2 text-theme-accent font-bold font-serif">
              <span class="w-5 h-5 rounded-none bg-theme-accent/15 text-theme-accent flex items-center justify-center text-[11px] font-mono">4</span>
              <span>掌握度分析 (Analytics)</span>
            </div>
            <p class="text-theme-secondary leading-relaxed text-[11px]">
              按课程/资料多维透视薄弱考点，一键进入针对性强化练习闭环。
            </p>
          </div>
        </div>

        <div class="pt-2 flex justify-end">
          <button
            type="button"
            @click="showProductClosedLoopModal = false; handleStartStudy(resumeMaterial)"
            class="btn-dossier-primary px-5 py-2"
          >
            立即开卷体验闭环
          </button>
        </div>
      </div>
    </div>

    <!-- 8. 讲义研习详情弹窗 -->
    <div
      v-if="selectedMaterialModal"
      class="dossier-modal-backdrop"
      @click.self="selectedMaterialModal = null"
    >
      <div class="dossier-modal-dialog max-w-md p-6 space-y-4">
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
            :pageMeta="formatWordCount(selectedMaterialModal.wordCount)"
            :isDark="isDark"
            variant="standard"
          />
        </div>

        <div class="text-left">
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
            class="btn-dossier-secondary px-3.5 py-1.5"
          >
            <FileText class="w-3.5 h-3.5" />
            <span>考点解析管理</span>
          </button>

          <button
            type="button"
            @click="handleStartStudy(selectedMaterialModal)"
            class="btn-dossier-primary px-5 py-1.5"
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

.promo-title {
  color: var(--promo-ink);
}

.promo-muted {
  color: var(--promo-muted);
}

.promo-accent {
  color: var(--promo-accent);
}

.case-card {
  border-radius: 0;
  border: 1px solid var(--border-subtle);
  background-color: var(--bg-card);
  box-shadow: var(--shadow-1);
  transition: transform 0.25s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.25s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.25s ease;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.case-card:hover {
  transform: translateY(-3px);
  border-color: var(--color-accent);
  box-shadow: var(--shadow-2);
}

.writing-vertical-rl {
  writing-mode: vertical-rl;
}
</style>
