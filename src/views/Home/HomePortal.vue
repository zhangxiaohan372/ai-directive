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
  Plus,
  RefreshCw,
  AlertCircle,
  Lock,
  ListOrdered,
} from 'lucide-vue-next';
import { useAuth } from '../../composables/useAuth';
import {
  useStudyContext,
  formatChapterTitle,
  formatChapterNo,
  type StudyBookSummary,
} from '../../composables/useStudyContext';
import { createCourse } from '../../api/courses';
import { type MaterialSummary } from '../../api/materials';
import { getMasteryOverview, type MasteryOverview, type MasteryDetailItem } from '../../api/mastery';

export type AcademicTheme = 'math' | 'cs' | 'network' | 'econ' | 'linear-algebra';

export interface BookCardItem extends StudyBookSummary {
  academicTheme: AcademicTheme;
  serialCode: string;
  tags: string[];
  statusText: string;
  summaryText: string;
}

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
  books,
  materials: rawMaterials,
  activeBook,
  activeBookId,
  activeChapter,
  activeChapterId,
  activeChapterIndex,
  recentMaterials,
  ensureCatalog,
  setActiveBook,
  setActiveChapter,
  upsertCourse,
} = useStudyContext();
const isDark = computed(() => props.themeMode === 'dark');

// ── 真实后端数据状态 ──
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

// 检索与目录弹层状态
const heroSearchText = ref('');
const searchQuery = ref('');
const selectedBookIdForModal = ref<number | null>(null);
const tocSearchQuery = ref('');
const showProductClosedLoopModal = ref(false);

// 新建书籍（课程）弹窗状态
const showCreateCourseModal = ref(false);
const newCourseName = ref('');
const newCourseDesc = ref('');
const isCreatingCourse = ref(false);
const createCourseError = ref('');

function inferAcademicTheme(title: string, id: number): AcademicTheme {
  const lower = title.toLowerCase();
  if (lower.includes('线性代数') || lower.includes('矩阵')) return 'linear-algebra';
  if (lower.includes('高数') || lower.includes('数学') || lower.includes('微积分')) return 'math';
  if (lower.includes('网络') || lower.includes('tcp') || lower.includes('协议')) return 'network';
  if (lower.includes('经济') || lower.includes('博弈')) return 'econ';
  if (
    lower.includes('设计模式') ||
    lower.includes('架构') ||
    lower.includes('软件') ||
    lower.includes('操作系统') ||
    lower.includes('java') ||
    lower.includes('数据结构')
  ) {
    return 'cs';
  }
  const themes: AcademicTheme[] = ['cs', 'network', 'math', 'linear-algebra', 'econ'];
  return themes[Math.abs(id) % themes.length];
}

function formatWordCount(count: number): string {
  if (!count || count <= 0) return '0 字';
  if (count >= 10000) return `${(count / 10000).toFixed(1)} 万字`;
  return `${count} 字`;
}

function formatBookStatus(chapterCount: number, masteryRate: number): string {
  if (chapterCount === 0) return '空书待编撰 · 待导入首章';
  if (masteryRate >= 80) return '整书已达标 · 可随时复查';
  if (masteryRate > 0) return '研习进行中 · 建议持续巩固';
  return '章节已就绪 · 待开启研读';
}

// 将每门课程聚合为一本精装实体大书卡片
const bookCards = computed<BookCardItem[]>(() => {
  return books.value.map((book) => {
    const tags = [
      `共 ${book.chapterCount} 章`,
      `${book.totalKnowledgeCount} 个考点`,
      formatWordCount(book.totalWordCount),
    ];
    const summaryText =
      book.chapterCount > 0
        ? `本书共汇编 ${book.chapterCount} 个有序讲义章节、${formatWordCount(book.totalWordCount)} 原文与 ${book.totalKnowledgeCount} 个可溯源考点，整书综合掌握度 ${book.masteryRate}%。`
        : book.description || '本书尚未录入章节内容，点击卡片或前往章节解析工坊即可上传首份讲义。';

    return {
      ...book,
      academicTheme: inferAcademicTheme(book.title, book.id),
      serialCode: `BOOK-${String(book.id).padStart(3, '0')}`,
      tags,
      statusText: formatBookStatus(book.chapterCount, book.masteryRate),
      summaryText,
    };
  });
});

// 顶部 3D 书架展示全部实体书（最多 4 本）
const featuredBooks = computed<BookCardItem[]>(() => bookCards.value.slice(0, 4));

// 按关键词检索书籍（匹配书名、简介、或书内任意章节标题）
const filteredBooks = computed<BookCardItem[]>(() => {
  const q = searchQuery.value.trim().toLowerCase();
  if (!q) return bookCards.value;
  return bookCards.value.filter(
    (b) =>
      b.title.toLowerCase().includes(q) ||
      b.serialCode.toLowerCase().includes(q) ||
      b.description.toLowerCase().includes(q) ||
      b.chapters.some((ch) => ch.title.toLowerCase().includes(q))
  );
});

// 搜索词命中具体章节时，给出直达章节快捷结果（方便搜“单例模式”一步跳入对应章）
const matchedChaptersFromSearch = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  if (!q) return [];
  const hits: { book: BookCardItem; chapter: MaterialSummary; chapterIdx: number }[] = [];
  for (const book of bookCards.value) {
    book.chapters.forEach((chapter, idx) => {
      if (chapter.title.toLowerCase().includes(q)) {
        hits.push({ book, chapter, chapterIdx: idx });
      }
    });
  }
  return hits.slice(0, 8);
});

// 当前弹窗中选中的书（实时响应该书最新数据）
const selectedBookModal = computed<BookCardItem | null>(() => {
  if (selectedBookIdForModal.value === null) return null;
  return bookCards.value.find((b) => b.id === selectedBookIdForModal.value) || null;
});

const modalFilteredChapters = computed(() => {
  const book = selectedBookModal.value;
  if (!book) return [];
  const q = tocSearchQuery.value.trim().toLowerCase();
  return book.chapters
    .map((ch, idx) => ({ chapter: ch, index: idx }))
    .filter(({ chapter }) => !q || chapter.title.toLowerCase().includes(q));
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

// 最近学习足迹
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

  const practiced = [...(masteryOverview.value.items || [])]
    .filter((i) => Number(i.masteryScore ?? 0) > 0 && i.updateTime)
    .sort((a, b) => String(b.updateTime || '').localeCompare(String(a.updateTime || '')))
    .slice(0, 2);

  for (const item of practiced) {
    acts.push({
      id: `mastery-${item.knowledgeId}`,
      icon: PenLine,
      title: `核验考点「${item.knowledgeName}」(${Math.round(Number(item.masteryScore))}%)`,
      subText: formatChapterTitle(item.materialTitle),
      timeText: formatShortTime(item.updateTime),
      onClick: () => {
        sound.playStampThud();
        setActiveChapter(item.materialId, { knowledgeId: item.knowledgeId });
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

  for (const mat of recentMaterials.value) {
    if (acts.length >= 3) break;
    acts.push({
      id: `recent-${mat.id}`,
      icon: BookOpen,
      title: `章节「${formatChapterTitle(mat.title)}」`,
      subText: `${mat.knowledgeCount} 个溯源考点 · 掌握度 ${Math.round(Number(mat.masteryRate ?? 0))}%`,
      timeText: mat.id === activeChapterId.value ? '当前章' : '最近研读',
      onClick: () => handleOpenChapterStudy(mat),
    });
  }

  return acts;
});

// 4 大核心动作直达枢纽卡
const ACTION_HUBS = [
  {
    id: 'shelf',
    title: '进入藏书阁',
    desc: '按书浏览与展开目录',
    icon: BookOpen,
    action: () => handleScrollToBooks(),
  },
  {
    id: 'studio',
    title: '章节解析工坊',
    desc: '为当前书新增/管理章节',
    icon: FileText,
    action: () => {
      sound.playPaperRustle();
      router.push('/studio');
    },
  },
  {
    id: 'quiz',
    title: '继续开卷研读',
    desc: '翻章精读与原文溯源',
    icon: PenLine,
    action: () => handleResumeActiveBook(),
  },
  {
    id: 'analytics',
    title: '整书掌握度',
    desc: '按章聚合与下钻诊断',
    icon: BarChart3,
    action: () => {
      sound.playPaperRustle();
      router.push('/analytics');
    },
  },
];

const CLOSED_LOOP_STEPS = [
  { id: 'step1', title: '选书入卷', desc: '整书分章精读', icon: BookOpen },
  { id: 'step2', title: '针对强化', desc: '攻克薄弱章节', icon: Target },
  { id: 'step3', title: '整书复盘', desc: '按章聚合诊断', icon: BarChart3 },
  { id: 'step4', title: '持续进阶', desc: '见证学术成长', icon: Trophy },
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
    loadError.value = err?.message || '无法从后端加载藏书数据，请检查服务状态或重新登录。';
  } finally {
    isLoadingData.value = false;
  }
}

async function handleCreateBookSubmit() {
  const name = newCourseName.value.trim();
  if (!name) {
    createCourseError.value = '请输入书籍（课程）名称';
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
    setActiveBook(created.id);
    newCourseName.value = '';
    newCourseDesc.value = '';
    showCreateCourseModal.value = false;
  } catch (err: any) {
    createCourseError.value = err?.message || '新建书籍失败';
  } finally {
    isCreatingCourse.value = false;
  }
}

const handleSearchSubmit = () => {
  sound.playPaperRustle();
  searchQuery.value = heroSearchText.value.trim();
  handleScrollToBooks();
};

const handleOpenBookModal = (book: BookCardItem) => {
  sound.playPaperRustle();
  tocSearchQuery.value = '';
  selectedBookIdForModal.value = book.id;
};

const handleOpenChapterStudy = (chapter: MaterialSummary) => {
  sound.playStampThud();
  selectedBookIdForModal.value = null;
  setActiveChapter(chapter.id, { courseId: chapter.courseId });
  emit('startSinglePlayer', chapter.id);
};

const handleStartBookStudy = (book: BookCardItem | StudyBookSummary | null) => {
  if (!book) {
    router.push('/studio');
    return;
  }
  selectedBookIdForModal.value = null;
  setActiveBook(book.id);
  if (book.chapters.length === 0) {
    sound.playPaperRustle();
    router.push({ path: '/studio', query: { courseId: String(book.id) } });
    return;
  }
  sound.playStampThud();
  const targetChapter =
    (activeChapterId.value && book.chapters.find((c) => c.id === activeChapterId.value)) ||
    book.chapters[0];
  setActiveChapter(targetChapter.id, { courseId: book.id });
  emit('startSinglePlayer', targetChapter.id);
};

const handleResumeActiveBook = () => {
  if (activeBook.value) {
    handleStartBookStudy(activeBook.value);
  } else if (bookCards.value.length > 0) {
    handleStartBookStudy(bookCards.value[0]);
  } else {
    router.push('/studio');
  }
};

const handleBookNavigate = (book: BookCardItem, path: '/analytics' | '/practice' | '/studio') => {
  sound.playPaperRustle();
  selectedBookIdForModal.value = null;
  setActiveBook(book.id);
  router.push(path);
};

const handleStartWeakAdvice = () => {
  sound.playPaperRustle();
  if (topWeakPoint.value) {
    setActiveChapter(topWeakPoint.value.materialId, {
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

const handleScrollToBooks = () => {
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
                尚未登录学籍档案 · 登录后立即同步你的实体书架与章节掌握度
              </h3>
              <p class="text-xs font-sans text-theme-secondary mt-0.5">
                支持默认演示账号（<span class="font-mono font-bold text-theme-ink">admin / 123456</span>）一键登录，或直接注册新账号。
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

      <!-- 加载错误提示 -->
      <section v-if="loadError" class="w-full">
        <div class="w-full rounded-none border border-bad/40 bg-bad-bg/40 p-3 flex items-center justify-between gap-3 text-xs text-bad">
          <div class="flex items-center gap-2">
            <AlertCircle class="w-4 h-4 shrink-0" />
            <span>{{ loadError }}</span>
          </div>
          <button
            type="button"
            @click="loadDashboardData(true)"
            class="px-3 py-1 border border-bad/40 bg-theme-card text-theme-ink hover:border-bad cursor-pointer"
          >
            重试同步
          </button>
        </div>
      </section>

      <!-- 1. 书房 Hero Banner -->
      <section class="w-full">
        <div class="relative w-full min-h-[176px] sm:min-h-[192px] rounded-none border border-theme-border bg-theme-card p-5 sm:p-7 flex flex-col lg:flex-row items-center justify-between gap-6 overflow-hidden shadow-xs">
          <div class="relative z-10 flex-1 space-y-3 text-left max-w-2xl w-full">
            <h1 class="text-xl sm:text-2xl lg:text-3xl font-serif font-black text-theme-ink tracking-tight leading-snug">
              一门学科即一本典籍，<br class="hidden sm:inline" />
              每一道考题都能精准溯源。
            </h1>
            <p class="text-xs sm:text-sm font-sans text-theme-secondary max-w-xl leading-relaxed">
              <template v-if="isAuthenticated">
                欢迎回来，{{ currentUser?.name }}。藏书阁共收录 {{ books.length }} 本研习书籍、{{ rawMaterials.length }} 个有序章节与 {{ masteryOverview.totalKnowledgeCount }} 个溯源考点。
              </template>
              <template v-else>
                自动将多份课件章节汇编成书，支持书内翻章研读、原文段落定位高亮、整书按章掌握度复盘与薄弱项专项攻坚。
              </template>
            </p>

            <div class="pt-1 max-w-lg w-full">
              <form
                @submit.prevent="handleSearchSubmit"
                class="flex items-center rounded-none border border-theme-border bg-theme-surface p-1 shadow-xs focus-within:border-theme-accent transition-all"
              >
                <div class="flex items-center gap-2 pl-2.5 flex-1">
                  <Search class="w-4 h-4 text-theme-muted shrink-0" />
                  <input
                    type="text"
                    v-model="heroSearchText"
                    placeholder="搜索书名或书内章节（如：单例模式、计算机网络）..."
                    class="w-full text-xs font-sans bg-transparent text-theme-ink placeholder:text-theme-muted/70 focus:outline-hidden"
                  />
                </div>
                <button type="submit" class="btn-dossier-primary px-4 py-2 shrink-0">
                  <span>检索藏书</span>
                  <ArrowRight class="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          </div>

          <div class="relative w-full lg:w-auto flex items-center justify-end z-10">
            <div class="flex items-center gap-4 sm:gap-6">
              <div class="hidden sm:flex flex-col items-center select-none opacity-85">
                <span class="font-serif text-xs sm:text-sm text-theme-ink tracking-widest writing-vertical-rl font-bold leading-loose">
                  以书为舟
                </span>
                <span class="font-serif text-xs sm:text-sm text-theme-ink tracking-widest writing-vertical-rl font-bold leading-loose mt-2">
                  以学为帆
                </span>
                <div class="mt-2.5 w-6 h-6 rounded-none border border-theme-accent/80 bg-theme-accent/15 text-theme-accent flex items-center justify-center font-serif text-[11px] font-black shadow-xs">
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

      <!-- 2. 当前在读书籍横条 -->
      <section class="w-full">
        <div class="w-full sm:min-h-[72px] rounded-none border border-theme-border/80 bg-theme-card p-3.5 sm:px-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
          <div class="flex items-center gap-3.5 min-w-0">
            <div class="w-10 h-10 rounded-none bg-theme-accent/12 border border-theme-accent/25 flex items-center justify-center shrink-0 text-theme-accent">
              <BookOpen class="w-5 h-5" />
            </div>
            <div class="min-w-0 text-left">
              <div class="flex items-center gap-2 mb-0.5 flex-wrap">
                <span class="px-1.5 py-0.5 rounded-none text-xs font-sans font-bold bg-theme-accent text-theme-on-accent shrink-0">
                  当前在读
                </span>
                <span class="text-xs sm:text-sm font-serif font-bold text-text-1 truncate">
                  {{ activeBook ? `《${activeBook.title}》` : '等待创建或选定研习书籍' }}
                </span>
              </div>
              <p class="text-xs text-text-2 font-sans truncate">
                <template v-if="activeBook && activeChapter">
                  当前章：第 {{ activeChapterIndex + 1 }} / {{ activeBook.chapterCount }} 章 · {{ formatChapterTitle(activeChapter.title) }} · 整书共 {{ activeBook.totalKnowledgeCount }} 考点 · 综合掌握度 {{ activeBook.masteryRate }}%
                </template>
                <template v-else-if="activeBook">
                  《{{ activeBook.title }}》尚未录入章节，点击右侧前往章节解析工坊导入首份讲义。
                </template>
                <template v-else-if="isAuthenticated">
                  当前藏书阁尚空，点击右侧新建第一本书并导入讲义章节。
                </template>
                <template v-else>
                  登录后自动续接你上次的在读书籍与章节研读进度。
                </template>
              </p>
            </div>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <button
              v-if="activeBook && activeChapter"
              type="button"
              @click="handleResumeActiveBook"
              class="btn-dossier-primary px-5 py-2.5 shrink-0"
            >
              <span>继续研读</span>
              <ArrowRight class="w-3.5 h-3.5" />
            </button>
            <button
              v-else-if="isAuthenticated"
              type="button"
              @click="router.push('/studio')"
              class="btn-dossier-primary px-5 py-2.5 shrink-0"
            >
              <span>导入首章</span>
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
        </div>
      </section>

      <!-- 3. 核心行动枢纽 4 联卡 -->
      <section class="w-full grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div
          v-for="hub in ACTION_HUBS"
          :key="hub.id"
          @click="hub.action()"
          class="action-hub-card h-[80px] sm:h-[84px] p-4 rounded-none border border-theme-border/80 bg-theme-card hover:border-brand/50 transition-all cursor-pointer flex items-center gap-3.5 group shadow-xs"
        >
          <div class="w-11 h-11 rounded-none bg-theme-surface border border-theme-border/60 flex items-center justify-center shrink-0 group-hover:scale-105 group-hover:border-brand/40 transition-all shadow-xs">
            <component :is="hub.icon" class="w-5 h-5 text-brand" />
          </div>
          <div class="text-left min-w-0">
            <h3 class="font-serif font-bold text-sm text-text-1 group-hover:text-brand transition-colors truncate">
              {{ hub.title }}
            </h3>
            <p class="text-xs font-sans text-text-2 truncate mt-0.5">
              {{ hub.desc }}
            </p>
          </div>
        </div>
      </section>

      <!-- 4. 中部信息网格：3D 藏书陈列 + 进度总览 + 最近足迹 -->
      <section class="w-full">
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
          <!-- Row 1 Left (8 列) -->
          <div class="lg:col-span-8 grid grid-cols-1 md:grid-cols-12 gap-5 sm:gap-6 items-stretch">
            <!-- 3D 藏书展台 (7 列，直接陈列真实书籍而非零散课件) -->
            <div class="md:col-span-7 p-4 sm:p-5 rounded-none border border-theme-border/80 bg-theme-card shadow-xs flex flex-col justify-between">
              <div>
                <div class="flex items-center justify-between pb-3 border-b border-theme-border/50 mb-4">
                  <div class="flex items-center gap-2 text-text-1 min-w-0">
                    <Flame class="w-4 h-4 text-brand fill-current shrink-0" />
                    <span class="font-serif font-bold text-sm tracking-wide shrink-0">案头藏书架</span>
                    <span class="text-xs font-sans text-text-3 hidden sm:inline truncate">每门学科汇编为一册实体书</span>
                  </div>
                  <button
                    type="button"
                    @click="handleScrollToBooks"
                    class="text-xs font-serif text-brand hover:brightness-110 font-bold flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <span>全部 ({{ books.length }} 本)</span>
                    <ArrowRight class="w-3.5 h-3.5" />
                  </button>
                </div>

                <!-- 实体书 3D 展台 -->
                <div v-if="featuredBooks.length > 0" class="flex flex-col">
                  <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 items-end pb-1">
                    <div
                      v-for="book in featuredBooks"
                      :key="book.id"
                      @click="handleOpenBookModal(book)"
                      class="group cursor-pointer flex flex-col"
                    >
                      <div class="relative w-full transition-all duration-300 group-hover:-translate-y-2 group-hover:drop-shadow-md">
                        <span
                          v-if="book.id === activeBookId"
                          class="absolute -top-1.5 -left-1 px-1.5 py-0.5 rounded-none bg-theme-accent text-theme-on-accent text-[11px] font-sans font-bold shadow-xs z-20 pointer-events-none"
                        >
                          在读
                        </span>
                        <StudyMaterialCover
                          :title="book.title"
                          :category="`${book.chapterCount} 章`"
                          :academicTheme="book.academicTheme"
                          :masteryRate="book.masteryRate"
                          :isDark="isDark"
                          variant="book3d"
                        />
                      </div>
                    </div>

                    <!-- 新建书籍展位 -->
                    <button
                      v-if="isAuthenticated && featuredBooks.length < 3"
                      type="button"
                      @click="showCreateCourseModal = true; createCourseError = ''; sound.playPaperRustle();"
                      class="h-[142px] border border-dashed border-theme-border-strong bg-theme-surface/50 hover:border-theme-accent hover:bg-theme-accent/5 transition-colors flex flex-col items-center justify-center gap-1.5 text-theme-muted hover:text-theme-accent cursor-pointer p-2"
                    >
                      <Plus class="w-5 h-5" />
                      <span class="text-xs font-serif font-bold">新建书籍</span>
                    </button>
                  </div>

                  <div class="dossier-shelf-plank w-full h-2.5 rounded-none relative mb-3">
                    <div class="absolute inset-x-0 bottom-0 h-[1.5px] bg-black/15 dark:bg-black/50" />
                  </div>

                  <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div
                      v-for="book in featuredBooks"
                      :key="book.id"
                      @click="handleOpenBookModal(book)"
                      class="cursor-pointer group text-left space-y-1"
                    >
                      <h4 class="font-serif font-bold text-xs text-text-1 group-hover:text-brand transition-colors line-clamp-2 leading-snug h-8 flex items-start">
                        《{{ book.title }}》
                      </h4>
                      <div class="flex items-center justify-between text-[11px] text-text-2 font-mono pt-0.5">
                        <span>{{ book.chapterCount }} 章 · {{ book.totalKnowledgeCount }} 考点</span>
                        <span class="font-bold" :class="book.masteryRate >= 80 ? 'text-ok' : 'text-warn'">
                          {{ book.masteryRate }}%
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div v-else class="py-10 text-center space-y-2.5 text-xs text-theme-muted">
                  <p v-if="isLoadingData">正在同步后端藏书目录...</p>
                  <p v-else-if="isAuthenticated">藏书阁尚空，点击下方新建你的第一本学科书籍。</p>
                  <p v-else>登录后展示已落库的实体研习书架。</p>
                </div>
              </div>
            </div>

            <!-- 学习进度总览 (5 列) -->
            <div class="md:col-span-5 p-4 sm:p-5 rounded-none border border-theme-border/80 bg-theme-card shadow-xs flex flex-col justify-between">
              <div>
                <div class="flex items-center justify-between pb-3 border-b border-theme-border/50 mb-3.5">
                  <div class="flex items-center gap-1.5 text-text-1 font-serif font-bold text-sm">
                    <Layers class="w-4 h-4 text-brand" />
                    <span>学习进度总览</span>
                  </div>
                  <span class="text-xs font-mono text-text-3">实时统计</span>
                </div>

                <div class="flex items-center gap-4 my-2">
                  <div class="relative w-18 h-18 flex items-center justify-center shrink-0">
                    <svg class="w-full h-full -rotate-90" viewBox="0 0 72 72">
                      <circle cx="36" cy="36" r="30" fill="none" stroke="currentColor" stroke-width="5.5" class="text-theme-border/35" />
                      <circle
                        cx="36"
                        cy="36"
                        r="30"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="5.5"
                        stroke-dasharray="188.5"
                        :stroke-dashoffset="ringDashOffset"
                        stroke-linecap="round"
                        class="text-brand transition-all duration-700"
                      />
                    </svg>
                    <div class="absolute inset-0 flex flex-col items-center justify-center">
                      <span class="text-sm font-serif font-black text-text-1 leading-none">
                        {{ avgMasteryScore.toFixed(1) }}%
                      </span>
                      <span class="text-[11px] font-sans text-text-3 mt-0.5">平均掌握</span>
                    </div>
                  </div>

                  <div class="flex-1 space-y-2 text-xs font-sans text-left">
                    <div class="flex items-center justify-between">
                      <span class="text-text-2">已掌握考点</span>
                      <span class="font-bold text-text-1 font-mono">
                        {{ masteryOverview.masteredCount }} / {{ masteryOverview.totalKnowledgeCount }}
                      </span>
                    </div>
                    <div class="flex items-center justify-between">
                      <span class="text-text-2">达标通过率</span>
                      <span class="font-bold text-ok font-mono">
                        {{ Number(masteryOverview.passRate ?? 0).toFixed(1) }}%
                      </span>
                    </div>
                    <div class="flex items-center justify-between">
                      <span class="text-text-2">待攻克薄弱</span>
                      <span class="font-bold text-warn font-mono">
                        {{ masteryOverview.weakCount }} 项
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div
                @click="handleStartWeakAdvice"
                class="mt-3 p-2.5 rounded-none border border-theme-border/70 bg-theme-surface/80 hover:border-brand/50 cursor-pointer flex items-start gap-2 text-left transition-colors"
              >
                <Lightbulb class="w-3.5 h-3.5 text-brand shrink-0 mt-0.5" />
                <div class="text-xs font-sans text-text-2 leading-relaxed">
                  <span class="font-serif font-bold text-text-1 block mb-0.5">靶向复习建议</span>
                  <template v-if="topWeakPoint">
                    「{{ topWeakPoint.knowledgeName }}」（{{ formatChapterTitle(topWeakPoint.materialTitle) }}）掌握度 {{ Math.round(Number(topWeakPoint.masteryScore)) }}%，点击立即强化。
                  </template>
                  <template v-else-if="isAuthenticated">
                    所有已录入知识点均已达标，点击进入强化练习自由复查。
                  </template>
                  <template v-else>
                    登录后将自动诊断全库薄弱知识点并生成靶向练习。
                  </template>
                </div>
              </div>
            </div>
          </div>

          <!-- Row 1 Right (4 列): 最近研习足迹 -->
          <div class="lg:col-span-4 p-4 sm:p-5 rounded-none border border-theme-border/80 bg-theme-card shadow-xs flex flex-col justify-between">
            <div>
              <div class="flex items-center justify-between pb-3 border-b border-theme-border/50 mb-2">
                <div class="flex items-center gap-1.5 text-text-1 font-serif font-bold text-sm">
                  <Clock class="w-4 h-4 text-brand" />
                  <span>最近研习足迹</span>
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

          <!-- Row 2 Left (8 列): 学习闭环 -->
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
                    <h4 class="font-serif font-bold text-xs text-text-1">{{ step.title }}</h4>
                    <p class="text-[11px] font-sans text-text-3 leading-tight mt-0.5">{{ step.desc }}</p>
                  </div>
                </div>
                <span v-if="idx < CLOSED_LOOP_STEPS.length - 1" class="hidden sm:inline text-theme-border text-xs mx-auto">→</span>
              </div>
            </div>

            <button
              type="button"
              @click="sound.playPaperRustle(); showProductClosedLoopModal = true;"
              class="text-xs font-serif text-text-2 hover:text-brand flex items-center gap-0.5 shrink-0 cursor-pointer transition-colors"
            >
              <span>说明</span>
              <ChevronRight class="w-3 h-3" />
            </button>
          </div>

          <!-- Row 2 Right (4 列): 薄弱项强化卡片 -->
          <div
            @click="sound.playPaperRustle(); router.push('/practice');"
            class="lg:col-span-4 rounded-none border border-promo-border bg-linear-to-br from-promo-bg-start via-promo-bg-mid to-promo-bg-end p-4 sm:p-5 flex items-center justify-between gap-3 cursor-pointer group shadow-xs relative overflow-hidden"
          >
            <div class="text-left space-y-1.5 relative z-10">
              <div class="flex items-center gap-1.5">
                <Sparkles class="w-4 h-4 promo-accent" />
                <h4 class="font-serif font-bold text-sm promo-title">薄弱考点专项强化</h4>
              </div>
              <p class="text-xs font-sans promo-muted">
                当前共有 {{ masteryOverview.weakCount }} 个考点低于 80% 达标线
              </p>
              <div class="pt-1">
                <span class="inline-flex items-center gap-1 text-xs font-serif font-bold promo-accent group-hover:translate-x-1 transition-transform">
                  <span>进入整书攻坚</span>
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

      <!-- 5. 我的研读书架 · 藏书阁（干净按「书」展示，不再铺 32 张零散课件卡） -->
      <section id="study-materials-section" class="w-full pt-2 space-y-4">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div class="text-left">
            <div class="flex items-center gap-2 flex-wrap">
              <h2 class="text-base sm:text-lg font-bold text-text-1 tracking-wide">
                我的研读书架 · 藏书阁
              </h2>
              <span class="text-xs text-text-2 font-sans">
                | 一门学科即一本书，点击书籍展开完整有序章节目录或直接开卷
              </span>
            </div>
          </div>

          <div class="flex items-center gap-2 shrink-0 flex-wrap">
            <div class="relative w-52">
              <Search class="w-3.5 h-3.5 text-text-3 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                v-model="searchQuery"
                type="text"
                placeholder="筛选书名或书内章节..."
                class="w-full pl-8 pr-3 py-1.5 rounded-none border border-theme-border/80 bg-theme-surface text-xs font-sans text-text-1 focus:border-brand outline-none"
              />
            </div>

            <button
              v-if="isAuthenticated"
              type="button"
              @click="loadDashboardData(true)"
              :disabled="isLoadingData"
              class="p-1.5 rounded-none border border-theme-border/80 bg-theme-surface text-text-2 hover:text-brand hover:border-brand cursor-pointer transition-colors disabled:opacity-50"
              title="刷新藏书目录"
            >
              <RefreshCw class="w-3.5 h-3.5" :class="{ 'animate-spin': isLoadingData }" />
            </button>

            <button
              v-if="isAuthenticated"
              type="button"
              @click="showCreateCourseModal = true; createCourseError = ''; sound.playPaperRustle();"
              class="text-xs font-serif text-brand hover:brightness-110 font-bold flex items-center gap-1 shrink-0 px-2.5 py-1.5 rounded-none border border-brand/30 bg-brand/10 cursor-pointer transition-colors"
            >
              <Plus class="w-3.5 h-3.5" />
              <span>新建书籍</span>
            </button>
          </div>
        </div>

        <!-- 若搜索命中具体章节，提供直达章节快捷列表 -->
        <div
          v-if="matchedChaptersFromSearch.length > 0"
          class="p-3.5 border border-theme-accent/40 bg-theme-card space-y-2 text-left"
        >
          <div class="flex items-center justify-between text-xs">
            <span class="font-bold text-theme-accent">
              命中书内章节（共 {{ matchedChaptersFromSearch.length }} 处，点击直接翻至该章）
            </span>
            <button
              type="button"
              @click="searchQuery = ''; heroSearchText = '';"
              class="text-theme-muted hover:text-theme-ink cursor-pointer"
            >
              清空检索
            </button>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <button
              v-for="hit in matchedChaptersFromSearch"
              :key="hit.chapter.id"
              type="button"
              @click="handleOpenChapterStudy(hit.chapter)"
              class="p-2 border border-theme-border/70 bg-theme-surface hover:border-theme-accent text-left cursor-pointer transition-colors"
            >
              <div class="text-[11px] font-mono text-theme-accent">
                第 {{ formatChapterNo(hit.chapterIdx) }} 章 · {{ hit.book.title }}
              </div>
              <div class="text-xs font-serif font-bold text-theme-ink truncate mt-0.5">
                {{ formatChapterTitle(hit.chapter.title) }}
              </div>
            </button>
          </div>
        </div>

        <!-- 实体藏书卡片网格（只展示书，不散铺 32 张课件） -->
        <div v-if="filteredBooks.length > 0" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          <div
            v-for="book in filteredBooks"
            :key="book.id"
            @click="handleOpenBookModal(book)"
            class="case-card group cursor-pointer text-left relative"
            :class="{ 'ring-1 ring-theme-accent border-theme-accent': book.id === activeBookId }"
          >
            <span
              v-if="book.id === activeBookId"
              class="absolute top-2 left-2 z-20 px-2 py-0.5 rounded-none bg-theme-accent text-theme-on-accent text-[11px] font-serif font-bold shadow-xs pointer-events-none"
            >
              当前在读
            </span>

            <StudyMaterialCover
              :title="book.title"
              :category="`共 ${book.chapterCount} 章典籍`"
              :serialCode="book.serialCode"
              :academicTheme="book.academicTheme"
              :masteryRate="book.masteryRate"
              :pageMeta="formatWordCount(book.totalWordCount)"
              :isDark="isDark"
              variant="standard"
            />

            <div class="p-4 flex flex-col justify-between flex-1 bg-theme-surface space-y-3">
              <div>
                <h3 class="font-serif font-bold text-sm sm:text-base text-text-1 group-hover:text-brand transition-colors mb-2 leading-snug">
                  《{{ book.title }}》
                </h3>

                <div class="flex flex-wrap items-center gap-1.5 mb-2.5">
                  <span
                    v-for="tag in book.tags"
                    :key="tag"
                    class="px-2 py-0.5 text-xs border border-theme-border/60 text-text-2 rounded-none font-sans bg-theme-card/50"
                  >
                    {{ tag }}
                  </span>
                </div>

                <p class="text-xs text-text-2 font-sans leading-relaxed line-clamp-2">
                  {{ book.statusText }} · {{ book.summaryText }}
                </p>
              </div>

              <div class="pt-3 border-t border-theme-border/50 flex items-center justify-between text-xs font-serif">
                <span class="text-text-2 font-mono">
                  整书掌握 {{ book.masteryRate }}%
                </span>

                <span class="font-bold flex items-center gap-1 text-brand">
                  <ListOrdered class="w-3.5 h-3.5" />
                  <span>{{ book.chapterCount > 0 ? `查看 ${book.chapterCount} 章目录` : '导入首章' }}</span>
                  <ArrowRight class="w-3 h-3" />
                </span>
              </div>
            </div>
          </div>

          <!-- 快捷新建书籍卡 -->
          <button
            v-if="isAuthenticated && !searchQuery.trim()"
            type="button"
            @click="showCreateCourseModal = true; createCourseError = ''; sound.playPaperRustle();"
            class="min-h-[260px] border border-dashed border-theme-border-strong bg-theme-card/50 hover:border-theme-accent hover:bg-theme-card transition-all flex flex-col items-center justify-center gap-3 p-6 text-theme-muted hover:text-theme-accent cursor-pointer"
          >
            <div class="w-12 h-12 border border-dashed border-current flex items-center justify-center">
              <Plus class="w-6 h-6" />
            </div>
            <div class="text-center space-y-1">
              <div class="text-sm font-serif font-bold text-theme-ink">新建一本书籍</div>
              <p class="text-xs font-sans text-theme-muted max-w-xs">
                为一门新学科建立专属典籍，后续上传的多份课件将自动归入本书目录作为独立章节。
              </p>
            </div>
          </button>
        </div>

        <!-- 空态提示 -->
        <div
          v-else
          class="p-10 rounded-none border border-dashed border-theme-border-strong bg-theme-card/70 text-center space-y-3"
        >
          <p class="text-sm font-serif font-bold text-theme-ink">
            {{ isLoadingData ? '正在从后端加载藏书目录...' : !isAuthenticated ? '请先登录以加载个人藏书阁' : '当前筛选条件下暂无匹配书籍' }}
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
              v-else-if="searchQuery.trim()"
              type="button"
              @click="searchQuery = ''; heroSearchText = '';"
              class="btn-dossier-secondary px-4 py-2"
            >
              清空检索词
            </button>
            <button
              v-else
              type="button"
              @click="showCreateCourseModal = true; createCourseError = '';"
              class="btn-dossier-primary px-4 py-2"
            >
              新建第一本书籍
            </button>
          </div>
        </div>
      </section>
    </main>

    <!-- 6. 新建书籍（课程）弹窗 -->
    <div
      v-if="showCreateCourseModal"
      class="dossier-modal-backdrop"
      @click.self="showCreateCourseModal = false"
    >
      <div class="dossier-modal-dialog max-w-md p-6 space-y-4">
        <div class="flex items-center justify-between pb-2.5 border-b border-theme-border/60">
          <div class="flex items-center gap-2 text-brand font-bold text-sm">
            <Plus class="w-4 h-4" />
            <span>新建研习书籍（学科课程）</span>
          </div>
          <button
            type="button"
            @click="showCreateCourseModal = false"
            class="p-1 text-theme-muted hover:text-theme-ink cursor-pointer"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <form @submit.prevent="handleCreateBookSubmit" class="space-y-3 text-left text-xs">
          <div class="space-y-1">
            <label class="font-bold text-theme-ink block">书籍名称 *</label>
            <input
              v-model="newCourseName"
              type="text"
              placeholder="例如：操作系统核心原理、数据库系统概论..."
              class="w-full px-3 py-2 rounded-none border border-theme-border bg-theme-surface text-theme-ink outline-none focus:border-brand"
            />
          </div>

          <div class="space-y-1">
            <label class="font-bold text-theme-ink block">书籍简介（可选）</label>
            <textarea
              v-model="newCourseDesc"
              rows="3"
              placeholder="简要说明本书涵盖的教材章节或期末考核目标..."
              class="w-full px-3 py-2 rounded-none border border-theme-border bg-theme-surface text-theme-ink outline-none focus:border-brand resize-none"
            />
          </div>

          <p v-if="createCourseError" class="text-bad text-xs">{{ createCourseError }}</p>

          <div class="pt-2 flex justify-end gap-2">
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
              class="btn-dossier-primary px-5 py-1.5 disabled:opacity-50"
            >
              {{ isCreatingCourse ? '创建中...' : '确认新建' }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- 7. 学习闭环说明弹窗 -->
    <div
      v-if="showProductClosedLoopModal"
      class="dossier-modal-backdrop"
      @click.self="showProductClosedLoopModal = false"
    >
      <div class="dossier-modal-dialog max-w-lg p-6 space-y-4">
        <div class="flex items-center justify-between pb-3 border-b border-theme-border/60">
          <div class="flex items-center gap-2 text-brand font-bold text-sm">
            <Sparkles class="w-4 h-4" />
            <span>墨简研习 · 一书通贯学习闭环</span>
          </div>
          <button
            type="button"
            @click="showProductClosedLoopModal = false"
            class="p-1 text-theme-muted hover:text-theme-ink cursor-pointer"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <p class="text-xs text-theme-secondary font-sans leading-relaxed text-left">
          一门学科在平台上汇编为一本实体书籍，多份 PPT 课件自动成为书内有序章节；选定当前在读书籍后，研读、解析、分析与强化四大工作区全部围绕同一本书协同流转。
        </p>

        <div class="pt-2 flex justify-end">
          <button
            type="button"
            @click="showProductClosedLoopModal = false; handleResumeActiveBook();"
            class="btn-dossier-primary px-5 py-2"
          >
            立即开卷研读
          </button>
        </div>
      </div>
    </div>

    <!-- 8. 书籍详情与书内有序章节目录弹窗 -->
    <div
      v-if="selectedBookModal"
      class="dossier-modal-backdrop"
      @click.self="selectedBookIdForModal = null"
    >
      <div class="dossier-modal-dialog max-w-2xl w-full max-h-[85vh] flex flex-col p-5 sm:p-6 space-y-4 overflow-hidden">
        <!-- 顶部书名与关闭 -->
        <div class="flex items-start justify-between gap-3 pb-3 border-b border-theme-border/60 shrink-0 text-left">
          <div class="min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="px-1.5 py-0.5 text-[11px] font-mono border border-theme-accent/40 bg-theme-accent/10 text-theme-accent">
                {{ selectedBookModal.serialCode }}
              </span>
              <span
                v-if="selectedBookModal.id === activeBookId"
                class="px-1.5 py-0.5 text-[11px] font-bold bg-theme-accent text-theme-on-accent"
              >
                当前在读
              </span>
            </div>
            <h3 class="font-serif font-black text-base sm:text-lg text-theme-ink mt-1">
              《{{ selectedBookModal.title }}》
            </h3>
            <p class="text-xs font-sans text-theme-secondary mt-0.5">
              共 {{ selectedBookModal.chapterCount }} 章 · {{ formatWordCount(selectedBookModal.totalWordCount) }} · {{ selectedBookModal.totalKnowledgeCount }} 个溯源考点 · 整书掌握度 {{ selectedBookModal.masteryRate }}%
            </p>
          </div>
          <button
            type="button"
            @click="selectedBookIdForModal = null"
            class="p-1 text-theme-muted hover:text-theme-ink cursor-pointer shrink-0"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <!-- 整书 4 项快捷操作栏 -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 shrink-0 text-xs">
          <button
            type="button"
            @click="handleStartBookStudy(selectedBookModal)"
            class="btn-dossier-primary py-2 justify-center"
          >
            <BookOpen class="w-3.5 h-3.5" />
            <span>{{ selectedBookModal.chapterCount > 0 ? '开卷研读' : '导入首章' }}</span>
          </button>
          <button
            type="button"
            @click="handleBookNavigate(selectedBookModal, '/analytics')"
            class="btn-dossier-secondary py-2 justify-center"
          >
            <BarChart3 class="w-3.5 h-3.5" />
            <span>整书掌握度</span>
          </button>
          <button
            type="button"
            @click="handleBookNavigate(selectedBookModal, '/practice')"
            class="btn-dossier-secondary py-2 justify-center"
          >
            <Target class="w-3.5 h-3.5" />
            <span>整书薄弱强化</span>
          </button>
          <button
            type="button"
            @click="handleBookNavigate(selectedBookModal, '/studio')"
            class="btn-dossier-secondary py-2 justify-center"
          >
            <FileText class="w-3.5 h-3.5" />
            <span>管理/加章节</span>
          </button>
        </div>

        <!-- 书内有序章节目录 -->
        <div class="flex-1 min-h-0 flex flex-col border border-theme-border/70 bg-theme-surface/50 overflow-hidden">
          <div class="px-3.5 py-2.5 border-b border-theme-border/60 bg-theme-card/70 flex items-center justify-between gap-2 shrink-0">
            <span class="text-xs font-serif font-bold text-theme-ink flex items-center gap-1.5">
              <ListOrdered class="w-3.5 h-3.5 text-brand" />
              <span>本书章节目录（共 {{ selectedBookModal.chapterCount }} 章）</span>
            </span>
            <input
              v-if="selectedBookModal.chapterCount > 6"
              v-model="tocSearchQuery"
              type="text"
              placeholder="定位章节..."
              class="w-36 sm:w-44 px-2 py-1 text-[11px] font-sans border border-theme-border bg-theme-surface text-theme-ink outline-none focus:border-brand"
            />
          </div>

          <div v-if="modalFilteredChapters.length > 0" class="flex-1 overflow-y-auto divide-y divide-theme-border/40 scrollbar-kraft">
            <button
              v-for="row in modalFilteredChapters"
              :key="row.chapter.id"
              type="button"
              @click="handleOpenChapterStudy(row.chapter)"
              class="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-theme-card transition-colors cursor-pointer group"
            >
              <div class="flex items-center gap-2.5 min-w-0">
                <span class="w-6 text-center font-mono text-[11px] font-bold text-theme-accent shrink-0">
                  {{ formatChapterNo(row.index) }}
                </span>
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5">
                    <span class="text-xs font-serif font-bold text-theme-ink group-hover:text-brand truncate">
                      {{ formatChapterTitle(row.chapter.title) }}
                    </span>
                    <span
                      v-if="row.chapter.id === activeChapterId"
                      class="px-1 py-0.2 text-[10px] bg-theme-accent/15 border border-theme-accent/40 text-theme-accent shrink-0"
                    >
                      当前章
                    </span>
                  </div>
                  <div class="text-[11px] font-sans text-theme-muted mt-0.5">
                    {{ formatWordCount(row.chapter.wordCount) }} · {{ row.chapter.knowledgeCount }} 个考点
                  </div>
                </div>
              </div>

              <div class="flex items-center gap-2.5 shrink-0">
                <span
                  class="px-1.5 py-0.5 text-[11px] font-mono border"
                  :class="Math.round(Number(row.chapter.masteryRate ?? 0)) >= 80 ? 'border-ok/40 bg-ok-bg text-ok' : 'border-warn/40 bg-warn-bg text-warn'"
                >
                  {{ Math.round(Number(row.chapter.masteryRate ?? 0)) }}%
                </span>
                <ArrowRight class="w-3.5 h-3.5 text-theme-muted group-hover:text-brand group-hover:translate-x-0.5 transition-all" />
              </div>
            </button>
          </div>

          <div v-else class="py-10 px-4 text-center text-xs text-theme-muted space-y-2">
            <template v-if="selectedBookModal.chapterCount === 0">
              <p class="font-bold text-theme-ink">《{{ selectedBookModal.title }}》尚未收录任何章节</p>
              <p class="font-sans">点击上方「导入首章」或「管理/加章节」，即可上传 Markdown / PDF / Word 讲义自动切分考点。</p>
            </template>
            <template v-else>
              <p>未找到包含「{{ tocSearchQuery }}」的章节。</p>
            </template>
          </div>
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
