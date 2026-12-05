<script setup lang="ts">
import { ref, computed, nextTick, onMounted, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Send,
  X,
  Star,
  Flame,
  ArrowRight,
  AlertCircle,
  Lock,
  RefreshCw,
  BookOpen,
} from 'lucide-vue-next';
import AnswerSheetCard, { type AnswerItemStatus } from './AnswerSheetCard.vue';
import KnowledgeTree, { type KnowledgeNode } from './KnowledgeTree.vue';
import SourceQuoteBlock from './SourceQuoteBlock.vue';
import VerifyStatusRow from './VerifyStatusRow.vue';
import StudyBookChassis from '../common/StudyBookChassis.vue';
import KaTeXFormula from '../common/KaTeXFormula.vue';
import { buildQuestionsFromMaterial, type StudyQuestionItem } from './questionBuilder';
import { sound } from '../../utils/audio';
import { useAuth } from '../../composables/useAuth';
import {
  useStudyContext,
  formatChapterTitle,
  formatChapterNo,
} from '../../composables/useStudyContext';
import { verifyGrounding, type VerifyGroundingResponse } from '../../api/academic';
import {
  getMaterialDetail,
  type MaterialDetail,
  type MaterialParagraphItem,
} from '../../api/materials';
import { recordQuizMastery, deleteMastery } from '../../api/mastery';

const props = withDefaults(
  defineProps<{
    themeMode?: 'dark' | 'light';
    weakOnly?: boolean;
    materialId?: number | null;
    initialKnowledgeId?: number | null;
  }>(),
  {
    themeMode: 'dark',
    weakOnly: false,
    materialId: null,
    initialKnowledgeId: null,
  }
);

const emit = defineEmits<{
  (e: 'backToLibrary'): void;
  (e: 'masteryUpdated', payload: { knowledgeId: number; masteryScore: number }): void;
}>();

const route = useRoute();
const router = useRouter();
const { isAuthenticated, openLogin } = useAuth();
const {
  materials: availableMaterials,
  activeBook,
  activeMaterialId: globalActiveMaterialId,
  chaptersInActiveBook,
  prevChapter,
  nextChapter,
  ensureCatalog,
  setActiveMaterial,
  upsertMaterial,
} = useStudyContext();
const isDark = computed(() => props.themeMode === 'dark');

// ── 真实后端资料状态 ──
const activeMaterialId = ref<number | null>(null);
const materialDetail = ref<MaterialDetail | null>(null);
const isLoading = ref(false);
const loadError = ref<string | null>(null);

const paragraphs = computed<MaterialParagraphItem[]>(() => materialDetail.value?.paragraphs || []);
const questions = ref<StudyQuestionItem[]>([]);

// ── 当前答题与交互状态 ──
const currentQuestionIndex = ref(0);
/** 0-based 高亮段落序号；-1 表示未高亮 */
const highlightedParagraph = ref<number>(-1);
const activeHighlightQuote = ref<string>('');
const userAnswers = ref<Record<number, number>>({});
const questionSubmitted = ref<Record<number, boolean>>({});
const answerCorrectMap = ref<Record<number, boolean>>({});
const isBookmarked = ref<Record<number, boolean>>({});

// 后端真实出处校验 & 掌握度落库状态
const groundingMap = ref<Record<number, VerifyGroundingResponse>>({});
const latestScoreMap = ref<Record<number, number>>({});
const isSubmitting = ref(false);
const masteryFeedbackMsg = ref<string>('');

const isDrawerOpen = ref(false);
const activeDrawerTab = ref<'sheet' | 'tree'>('sheet');

const materialTitle = computed(() => materialDetail.value?.title || '墨简研习讲义');
const currentQuestion = computed<StudyQuestionItem | null>(
  () => questions.value[currentQuestionIndex.value] || questions.value[0] || null
);

const knowledgeNodes = computed<KnowledgeNode[]>(() => {
  const list = materialDetail.value?.knowledgePoints || [];
  return list.map((kp) => ({
    id: `kp-${kp.id}`,
    title: kp.name,
    level: 1,
    masteryRate: Math.round(Number(kp.masteryScore ?? 0)),
    questionCount: 1,
  }));
});

const masteredNodeCount = computed(
  () => knowledgeNodes.value.filter((n) => n.masteryRate >= 80).length
);
const weakNodeCount = computed(() => knowledgeNodes.value.length - masteredNodeCount.value);

const answeredCount = computed(() => Object.keys(userAnswers.value).length);
const completedMasteredCount = computed(() =>
  questions.value.filter((q, idx) => Boolean(answerCorrectMap.value[idx] || q.mastered)).length
);
const completionRate = computed(() => {
  if (questions.value.length === 0) return 0;
  return Math.round((completedMasteredCount.value / questions.value.length) * 100);
});

const answerSheetItems = computed<AnswerItemStatus[]>(() =>
  questions.value.map((q, idx) => ({
    id: q.id,
    questionNumber: idx + 1,
    isAnswered: userAnswers.value[idx] !== undefined,
    isMastered: Boolean(answerCorrectMap.value[idx] || q.mastered),
  }))
);

// 右侧切口标签窗口（最多展示 10 个，防 30+ 考点垂直溢出）
const visibleForeEdgeIndices = computed<number[]>(() => {
  const total = questions.value.length;
  if (total <= 10) return Array.from({ length: total }, (_, i) => i);
  let start = Math.max(0, currentQuestionIndex.value - 4);
  if (start + 10 > total) start = Math.max(0, total - 10);
  return Array.from({ length: 10 }, (_, i) => start + i);
});

function resetQuizSessionState() {
  currentQuestionIndex.value = 0;
  highlightedParagraph.value = -1;
  activeHighlightQuote.value = '';
  userAnswers.value = {};
  questionSubmitted.value = {};
  answerCorrectMap.value = {};
  groundingMap.value = {};
  latestScoreMap.value = {};
  masteryFeedbackMsg.value = '';
}

async function resolveAndLoadMaterial(targetId?: number | null) {
  if (!isAuthenticated.value) {
    materialDetail.value = null;
    questions.value = [];
    loadError.value = null;
    return;
  }

  isLoading.value = true;
  loadError.value = null;

  try {
    await ensureCatalog();

    const queryMatId = Number(route.query.materialId);
    let resolvedId =
      (targetId && targetId > 0 ? targetId : null) ??
      (props.materialId && props.materialId > 0 ? props.materialId : null) ??
      (Number.isFinite(queryMatId) && queryMatId > 0 ? queryMatId : null) ??
      globalActiveMaterialId.value ??
      0;

    if (!Number.isFinite(resolvedId) || resolvedId <= 0) {
      const preferred =
        availableMaterials.value.find((m) => m.knowledgeCount > 0) || availableMaterials.value[0];
      resolvedId = preferred?.id ?? 0;
    }

    if (!resolvedId) {
      materialDetail.value = null;
      questions.value = [];
      return;
    }

    activeMaterialId.value = resolvedId;
    const detail = await getMaterialDetail(resolvedId);
    materialDetail.value = detail;
    resetQuizSessionState();

    questions.value = buildQuestionsFromMaterial(detail, props.weakOnly);

    // 若携带指定 knowledgeId，直接定位该考点
    const targetKpId = props.initialKnowledgeId ?? Number(route.query.knowledgeId);
    let resolvedKpId: number | null = null;
    if (Number.isFinite(targetKpId) && targetKpId > 0) {
      resolvedKpId = targetKpId;
      const foundIdx = questions.value.findIndex((q) => q.backendKnowledgeId === targetKpId);
      if (foundIdx >= 0) {
        currentQuestionIndex.value = foundIdx;
      }
    }

    // 将当前加载的讲义回写为全站统一的「当前在读」讲义
    setActiveMaterial(detail.id, {
      courseId: detail.courseId,
      knowledgeId: resolvedKpId,
    });
  } catch (err: any) {
    loadError.value = err?.message || '加载学习资料与段落数据失败，请重试。';
  } finally {
    isLoading.value = false;
  }
}

const handleSwitchMaterial = async (nextId: number) => {
  if (!nextId || nextId === activeMaterialId.value) return;
  sound.playPaperRustle();
  setActiveMaterial(nextId);
  await router.replace({
    path: route.path,
    query: { ...route.query, materialId: String(nextId), knowledgeId: undefined },
  });
  await resolveAndLoadMaterial(nextId);
};

const syncCurrentMaterialMasteryToGlobal = () => {
  if (!materialDetail.value) return;
  const kps = materialDetail.value.knowledgePoints || [];
  const avg =
    kps.length > 0
      ? Math.round(kps.reduce((sum, kp) => sum + Number(kp.masteryScore ?? 0), 0) / kps.length)
      : 0;
  upsertMaterial({
    id: materialDetail.value.id,
    courseId: materialDetail.value.courseId,
    title: materialDetail.value.title,
    status: materialDetail.value.status,
    wordCount: materialDetail.value.wordCount,
    knowledgeCount: kps.length,
    masteryRate: avg,
  });
};

const locateParagraph = (pIndex: number, quote?: string) => {
  highlightedParagraph.value = pIndex;
  if (quote !== undefined) {
    activeHighlightQuote.value = quote;
  }
  nextTick(() => {
    const el = document.getElementById(`doc-paragraph-${pIndex}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  });
};

const selectQuestion = (idx: number) => {
  if (idx < 0 || idx >= questions.value.length) return;
  sound.playPaperRustle();
  currentQuestionIndex.value = idx;
  masteryFeedbackMsg.value = '';
  const q = questions.value[idx];
  if (questionSubmitted.value[idx]) {
    const matchedIdx = groundingMap.value[idx]?.matchedParagraph ?? q.paragraphIndex;
    locateParagraph(matchedIdx, q.quote);
  } else {
    highlightedParagraph.value = -1;
    activeHighlightQuote.value = '';
  }
};

const chooseOption = (optIdx: number) => {
  sound.playPaperRustle();
  userAnswers.value[currentQuestionIndex.value] = optIdx;
  if (
    questionSubmitted.value[currentQuestionIndex.value] &&
    !answerCorrectMap.value[currentQuestionIndex.value]
  ) {
    questionSubmitted.value[currentQuestionIndex.value] = false;
  }
};

const toggleBookmark = (qId: number) => {
  sound.playPaperRustle();
  isBookmarked.value[qId] = !isBookmarked.value[qId];
};

const handleSubmitCurrent = async () => {
  const q = currentQuestion.value;
  const qIdx = currentQuestionIndex.value;
  if (!q) return;

  if (userAnswers.value[qIdx] === undefined) {
    sound.playHeartbeatTick();
    return;
  }

  const isCorrect = userAnswers.value[qIdx] === q.correctOption;
  questionSubmitted.value[qIdx] = true;
  answerCorrectMap.value[qIdx] = isCorrect;
  locateParagraph(q.paragraphIndex, q.quote);

  if (isCorrect) {
    sound.playStampThud();
  } else {
    sound.playHeartbeatTick();
  }

  isSubmitting.value = true;
  masteryFeedbackMsg.value = '';

  const matchedPara = paragraphs.value.find((p) => p.paragraphIndex === q.paragraphIndex);

  // 并行调用后端：1) 持久化掌握度到 t_student_mastery；2) 数据库段落原文出处校验
  const [masteryRes, groundingRes] = await Promise.allSettled([
    recordQuizMastery(q.backendKnowledgeId, isCorrect),
    verifyGrounding({
      materialId: q.materialId,
      text: matchedPara?.content,
      quote: q.quote,
      paragraphIndex: q.paragraphIndex,
      questionTitle: q.title,
    }),
  ]);

  if (masteryRes.status === 'fulfilled' && masteryRes.value) {
    const newScore = Number(masteryRes.value.masteryScore ?? 0);
    latestScoreMap.value[qIdx] = newScore;
    q.masteryScore = newScore;
    q.mastered = newScore >= 80;

    // 同步刷新当前资料的知识点树掌握度
    if (materialDetail.value) {
      const targetKp = materialDetail.value.knowledgePoints.find(
        (kp) => kp.id === q.backendKnowledgeId
      );
      if (targetKp) {
        targetKp.masteryScore = newScore;
        targetKp.mastered = newScore >= 80;
      }
    }

    masteryFeedbackMsg.value = `掌握度已同步入库：当前评分 ${newScore.toFixed(0)}%${newScore >= 80 ? '（已达标）' : '（待继续巩固）'}`;
    syncCurrentMaterialMasteryToGlobal();
    emit('masteryUpdated', { knowledgeId: q.backendKnowledgeId, masteryScore: newScore });
  }

  if (groundingRes.status === 'fulfilled' && groundingRes.value) {
    groundingMap.value[qIdx] = groundingRes.value;
    if (
      typeof groundingRes.value.matchedParagraph === 'number' &&
      groundingRes.value.matchedParagraph >= 0
    ) {
      locateParagraph(groundingRes.value.matchedParagraph, q.quote);
    }
  }

  isSubmitting.value = false;
};

const handleResetCurrentMastery = async () => {
  const q = currentQuestion.value;
  const qIdx = currentQuestionIndex.value;
  if (!q) return;
  try {
    await deleteMastery(q.backendKnowledgeId);
    q.masteryScore = 0;
    q.mastered = false;
    latestScoreMap.value[qIdx] = 0;
    delete userAnswers.value[qIdx];
    delete questionSubmitted.value[qIdx];
    delete answerCorrectMap.value[qIdx];
    if (materialDetail.value) {
      const targetKp = materialDetail.value.knowledgePoints.find(
        (kp) => kp.id === q.backendKnowledgeId
      );
      if (targetKp) {
        targetKp.masteryScore = 0;
        targetKp.mastered = false;
      }
    }
    masteryFeedbackMsg.value = '已重置该考点掌握度记录为 0%。';
    syncCurrentMaterialMasteryToGlobal();
    emit('masteryUpdated', { knowledgeId: q.backendKnowledgeId, masteryScore: 0 });
    sound.playPaperRustle();
  } catch (err: any) {
    masteryFeedbackMsg.value = err?.message || '重置掌握度失败';
  }
};

const handleNextQuestionOrFinish = () => {
  sound.playPaperRustle();
  if (currentQuestionIndex.value < questions.value.length - 1) {
    selectQuestion(currentQuestionIndex.value + 1);
  } else if (nextChapter.value) {
    sound.playStampThud();
    void handleSwitchMaterial(nextChapter.value.id);
  } else {
    sound.playStampThud();
    router.push('/analytics');
  }
};

const handleSelectQuestion = (index: number) => {
  selectQuestion(index);
  isDrawerOpen.value = false;
};

const handleSelectNode = (node: KnowledgeNode) => {
  const qIdx = questions.value.findIndex((q) => q.knowledgeId === node.id);
  if (qIdx !== -1) {
    selectQuestion(qIdx);
  } else if (materialDetail.value) {
    const kp = materialDetail.value.knowledgePoints.find((k) => `kp-${k.id}` === node.id);
    if (kp && kp.paragraphIndex !== null && kp.paragraphIndex !== undefined) {
      locateParagraph(kp.paragraphIndex, kp.sourceQuote || '');
    }
  }
  isDrawerOpen.value = false;
};

const handleParagraphClick = (p: MaterialParagraphItem) => {
  const qIdx = questions.value.findIndex((q) => q.paragraphIndex === p.paragraphIndex);
  if (qIdx !== -1 && qIdx !== currentQuestionIndex.value) {
    selectQuestion(qIdx);
  }
};

onMounted(() => {
  const params = new URLSearchParams(window.location.search);
  if (params.get('drawer') === 'sheet') {
    isDrawerOpen.value = true;
    activeDrawerTab.value = 'sheet';
  } else if (params.get('drawer') === 'tree') {
    isDrawerOpen.value = true;
    activeDrawerTab.value = 'tree';
  }
  void resolveAndLoadMaterial();
});

watch(isAuthenticated, (authed) => {
  if (authed) void resolveAndLoadMaterial();
});

watch(
  () => [props.materialId, props.initialKnowledgeId, route.query.materialId, globalActiveMaterialId.value],
  () => {
    if (!isAuthenticated.value) return;
    const queryMatId = Number(route.query.materialId);
    const nextMatId =
      (props.materialId && props.materialId > 0 ? props.materialId : null) ??
      (Number.isFinite(queryMatId) && queryMatId > 0 ? queryMatId : null) ??
      globalActiveMaterialId.value;
    if (nextMatId && nextMatId > 0 && nextMatId !== activeMaterialId.value) {
      void resolveAndLoadMaterial(nextMatId);
    } else if (props.initialKnowledgeId) {
      const idx = questions.value.findIndex(
        (q) => q.backendKnowledgeId === props.initialKnowledgeId
      );
      if (idx >= 0) selectQuestion(idx);
    }
  }
);
</script>

<template>
  <div class="relative w-full h-full flex-1 min-h-0 flex flex-col font-serif select-none overflow-hidden bg-theme-desk text-theme-ink">
    <!-- 顶部研学沉浸信息栏 -->
    <header class="shrink-0 h-13 px-4 sm:px-8 flex items-center justify-between border-b border-theme-border/60 bg-theme-card/80 backdrop-blur-xs text-xs font-serif z-20 transition-colors gap-3">
      <!-- 左侧：返回 + 当前书名 + 书内翻章控制（仅列本书章节） -->
      <div class="flex items-center gap-1.5 sm:gap-2 min-w-0">
        <button
          type="button"
          @click="emit('backToLibrary')"
          class="flex items-center gap-1 text-theme-muted hover:text-theme-ink transition-colors cursor-pointer py-1 font-serif group shrink-0"
          title="合上书卷并返回藏书阁"
        >
          <ChevronLeft class="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
          <span class="font-bold">返回</span>
        </button>
        <span class="text-theme-border/60 shrink-0">/</span>

        <span
          v-if="activeBook && !weakOnly"
          class="hidden xl:inline text-theme-accent font-bold truncate max-w-44 shrink-0"
          :title="activeBook.title"
        >
          《{{ activeBook.title }}》
        </span>
        <span v-if="activeBook && !weakOnly" class="hidden xl:inline text-theme-border/60 shrink-0">/</span>

        <template v-if="chaptersInActiveBook.length > 0">
          <button
            type="button"
            :disabled="!prevChapter"
            @click="prevChapter && handleSwitchMaterial(prevChapter.id)"
            class="px-1.5 py-1 border border-theme-border/70 bg-theme-surface text-theme-secondary hover:text-theme-ink hover:border-theme-accent disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer shrink-0"
            title="翻至上一章"
          >
            <ChevronLeft class="w-3.5 h-3.5" />
          </button>

          <select
            :value="activeMaterialId ?? ''"
            @change="handleSwitchMaterial(Number(($event.target as HTMLSelectElement).value))"
            aria-label="切换当前书籍章节"
            class="max-w-44 sm:max-w-72 bg-theme-surface border border-theme-border/70 px-2 py-1 text-xs font-serif font-bold text-theme-ink outline-none focus:border-theme-accent truncate"
          >
            <option v-for="(ch, idx) in chaptersInActiveBook" :key="ch.id" :value="ch.id">
              {{ formatChapterNo(idx) }} · {{ formatChapterTitle(ch.title) }} ({{ ch.knowledgeCount }} 考点 · {{ Math.round(Number(ch.masteryRate ?? 0)) }}%)
            </option>
          </select>

          <button
            type="button"
            :disabled="!nextChapter"
            @click="nextChapter && handleSwitchMaterial(nextChapter.id)"
            class="px-1.5 py-1 border border-theme-border/70 bg-theme-surface text-theme-secondary hover:text-theme-ink hover:border-theme-accent disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer shrink-0"
            title="翻至下一章"
          >
            <ChevronRight class="w-3.5 h-3.5" />
          </button>
        </template>
        <span v-else class="text-theme-ink font-bold truncate max-w-44 sm:max-w-80">
          {{ activeBook ? `《${activeBook.title}》` : materialTitle }}
        </span>
      </div>

      <!-- 中右侧：学习进度与抽屉按钮 -->
      <div class="flex items-center gap-3 sm:gap-4 shrink-0">
        <div class="flex items-center gap-2.5 text-theme-secondary font-serif">
          <span class="hidden sm:inline text-xs">{{ weakOnly ? '攻坚进度' : '学习进度' }}</span>
          <span class="font-mono font-bold text-xs text-theme-ink">
            {{ completedMasteredCount }} / {{ questions.length }}
          </span>
          <div class="w-16 sm:w-28 h-2 rounded-none bg-theme-border/40 overflow-hidden relative">
            <div
              class="h-full bg-brand transition-all duration-300 rounded-none"
              :style="{ width: `${completionRate}%` }"
            />
          </div>
        </div>

        <button
          v-if="!weakOnly"
          type="button"
          @click="sound.playPaperRustle(); router.push('/studio')"
          class="hidden lg:inline-flex px-2.5 py-1 text-xs border border-theme-border/70 hover:border-theme-accent bg-theme-surface hover:bg-theme-card rounded-none cursor-pointer text-theme-secondary hover:text-theme-accent transition-colors"
          title="在资料解析工坊中管理本讲义知识点"
        >
          解析管理
        </button>

        <button
          v-if="!weakOnly"
          type="button"
          @click="sound.playPaperRustle(); router.push('/analytics')"
          class="hidden lg:inline-flex px-2.5 py-1 text-xs border border-theme-border/70 hover:border-theme-accent bg-theme-surface hover:bg-theme-card rounded-none cursor-pointer text-theme-secondary hover:text-theme-accent transition-colors"
          title="查看本讲义的掌握度分析报告"
        >
          掌握度
        </button>

        <button
          type="button"
          @click="isDrawerOpen = true; activeDrawerTab = 'tree'"
          class="hidden md:inline-flex px-2.5 py-1 text-xs border border-theme-border/70 hover:border-theme-ink bg-theme-surface hover:bg-theme-card rounded-none cursor-pointer text-theme-secondary hover:text-theme-ink transition-colors"
        >
          考点目录 ({{ knowledgeNodes.length }})
        </button>

        <button
          type="button"
          @click="isDrawerOpen = true; activeDrawerTab = 'sheet'"
          class="hidden md:inline-flex px-2.5 py-1 text-xs border border-theme-border/70 hover:border-theme-ink bg-theme-surface hover:bg-theme-card rounded-none cursor-pointer text-theme-secondary hover:text-theme-ink transition-colors"
        >
          答题卡
        </button>
      </div>
    </header>

    <!-- 未登录状态提示 -->
    <main
      v-if="!isAuthenticated"
      class="flex-1 min-h-0 w-full p-6 flex items-center justify-center"
    >
      <div class="max-w-md w-full p-8 border border-theme-border-strong bg-theme-card text-center space-y-4 shadow-md">
        <div class="w-12 h-12 mx-auto border border-theme-accent/40 bg-theme-accent/12 text-theme-accent flex items-center justify-center">
          <Lock class="w-5 h-5" />
        </div>
        <h2 class="text-lg font-serif font-black text-theme-ink">请先登录学籍档案</h2>
        <p class="text-xs font-sans text-theme-secondary leading-relaxed">
          研习答题页需要鉴权加载你的数据库讲义原文、段落溯源内核以及实时掌握度记分记录。可使用 <span class="font-mono font-bold text-theme-ink">admin / 123456</span> 登录体验。
        </p>
        <div class="pt-2 flex justify-center gap-3">
          <button type="button" @click="emit('backToLibrary')" class="btn-dossier-secondary px-4 py-2">
            返回大厅
          </button>
          <button type="button" @click="openLogin()" class="btn-dossier-primary px-5 py-2">
            立即核验登录
          </button>
        </div>
      </div>
    </main>

    <!-- 加载中 / 错误状态 -->
    <main
      v-else-if="isLoading || loadError"
      class="flex-1 min-h-0 w-full p-6 flex items-center justify-center"
    >
      <div class="max-w-md w-full p-8 border border-theme-border bg-theme-card text-center space-y-3">
        <template v-if="isLoading">
          <div class="w-8 h-8 mx-auto rounded-full border-2 border-theme-accent border-t-transparent animate-spin" />
          <p class="text-sm font-serif font-bold text-theme-ink">正在从后端拉取讲义原文与溯源考点...</p>
        </template>
        <template v-else>
          <AlertCircle class="w-8 h-8 mx-auto text-bad" />
          <p class="text-sm font-serif font-bold text-bad">{{ loadError }}</p>
          <button
            type="button"
            @click="resolveAndLoadMaterial()"
            class="btn-dossier-primary px-4 py-2 mx-auto"
          >
            <RefreshCw class="w-3.5 h-3.5" />
            <span>重新加载</span>
          </button>
        </template>
      </div>
    </main>

    <!-- 主对开文献大书 -->
    <main
      v-else-if="materialDetail"
      class="flex-1 min-h-0 w-full p-2.5 sm:p-4 lg:p-6 flex items-center justify-center overflow-hidden"
    >
      <StudyBookChassis :isDark="isDark">
        <!-- 左页眉 -->
        <template #left-header>
          <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-none text-xs font-serif font-bold tracking-wide bg-theme-accent/12 text-theme-accent border border-theme-accent/25 truncate max-w-[70%]">
            {{ materialDetail.title }}
          </span>
          <span class="text-xs text-theme-muted font-mono shrink-0">
            {{ materialDetail.paragraphCount }} 段 · {{ materialDetail.wordCount }} 字
          </span>
        </template>

        <!-- 左页主体：真实数据库原文段落流（0-based DOM id，UI 展示 §index+1） -->
        <template #left>
          <div class="pb-2 mb-2 border-b border-dashed border-theme-border/60 text-left">
            <h2 class="font-serif font-black text-base sm:text-lg text-theme-ink tracking-wide mb-1">
              {{ materialDetail.title }}
            </h2>
            <p class="text-xs font-sans text-theme-secondary">
              点击任意段落可定位关联考点；提交作答核验后，将由 Spring Boot 出处内核自动高亮对应引文片段。
            </p>
          </div>

          <div v-if="paragraphs.length === 0" class="py-10 text-center text-xs text-theme-muted">
            该资料暂无切分原文段落。
          </div>

          <section
            v-for="p in paragraphs"
            :key="p.id"
            :id="`doc-paragraph-${p.paragraphIndex}`"
            @click="handleParagraphClick(p)"
            class="book-paragraph-section transition-all duration-300 rounded-none p-3 text-left cursor-pointer hover:bg-theme-surface/50"
            :class="{
              'is-highlighted border-l-2 border-brand bg-brand-soft/35': highlightedParagraph === p.paragraphIndex,
              'border-l-2 border-transparent': highlightedParagraph !== p.paragraphIndex
            }"
          >
            <!-- 段落标题面包屑（titlePath） + 1-based 人类段号 -->
            <h3 class="font-serif font-bold text-xs sm:text-sm text-theme-ink mb-1.5 flex items-center justify-between gap-2">
              <span class="truncate">
                § {{ p.paragraphIndex + 1 }}.
                {{ p.titlePath && p.titlePath.length > 0 ? p.titlePath.join(' / ') : '讲义原文段落' }}
              </span>
              <span class="text-[11px] font-mono text-theme-muted px-1.5 py-0.5 rounded-none bg-theme-surface border border-theme-border/40 shrink-0">
                {{ p.wordCount }} 字
              </span>
            </h3>

            <!-- 正文文本（兼容 KaTeX 公式、代码尖括号转义与引文高亮） -->
            <div class="text-xs sm:text-[13px] font-sans leading-relaxed text-theme-secondary text-justify break-words">
              <KaTeXFormula
                :content="p.content"
                :richText="true"
                :highlightQuote="highlightedParagraph === p.paragraphIndex ? activeHighlightQuote : ''"
              />
            </div>

            <!-- 核验命中的溯源标记卡 -->
            <div
              v-if="highlightedParagraph === p.paragraphIndex && activeHighlightQuote"
              class="my-2.5 p-2.5 rounded-none border border-warn/35 bg-warn-bg text-left transition-all"
            >
              <div class="flex items-center gap-1.5 text-xs font-serif font-bold text-warn mb-1">
                <Flame class="w-3.5 h-3.5 fill-current" />
                <span>溯源锚定段落 · 第 §{{ p.paragraphIndex + 1 }} 段</span>
              </div>
              <p class="text-xs text-text-2 font-sans leading-relaxed">
                引文证据：“{{ activeHighlightQuote }}”
              </p>
            </div>
          </section>
        </template>

        <!-- 左页脚 -->
        <template #left-footer>
          <span class="book-page-number font-serif font-bold text-xs text-theme-muted tracking-widest">
            · #{{ materialDetail.id }} ·
          </span>
          <span class="text-xs text-theme-muted tracking-wider font-serif truncate max-w-48">
            {{ materialDetail.fileName || materialDetail.title }}
          </span>
        </template>

        <!-- 右页眉 -->
        <template #right-header>
          <div class="flex items-center gap-2">
            <span class="px-2 py-0.5 rounded-none text-xs font-sans bg-theme-card-subtle text-theme-secondary border border-theme-border/60 font-medium">
              {{ weakOnly ? '薄弱点强化单选' : '原文溯源单选' }}
            </span>
            <span
              v-if="currentQuestion"
              class="px-2 py-0.5 rounded-none text-xs font-mono border font-bold"
              :class="currentQuestion.mastered ? 'border-ok/40 bg-ok-bg text-ok' : 'border-warn/40 bg-warn-bg text-warn'"
            >
              掌握度 {{ Math.round(latestScoreMap[currentQuestionIndex] ?? currentQuestion.masteryScore) }}%
            </span>
          </div>
          <div class="flex items-center gap-2 text-theme-muted">
            <span v-if="questions.length > 0" class="text-xs font-mono">
              第 {{ currentQuestionIndex + 1 }} / {{ questions.length }} 题
            </span>
            <button
              v-if="currentQuestion"
              type="button"
              @click="toggleBookmark(currentQuestion.id)"
              class="p-1 hover:text-brand transition-colors cursor-pointer"
              :title="isBookmarked[currentQuestion.id] ? '取消收藏' : '收藏本题'"
            >
              <Star class="w-4 h-4" :class="{ 'fill-warn text-warn': isBookmarked[currentQuestion.id] }" />
            </button>
          </div>
        </template>

        <!-- 右页主体 -->
        <template #right>
          <!-- 当无题目（例如薄弱点模式下已全部达标） -->
          <div v-if="!currentQuestion" class="my-auto py-10 text-center space-y-3">
            <CheckCircle2 class="w-10 h-10 mx-auto text-ok" />
            <h3 class="text-base font-serif font-bold text-theme-ink">
              {{ weakOnly ? '本资料所有考点均已达标（≥80%）' : '当前资料暂未提取知识点' }}
            </h3>
            <p class="text-xs font-sans text-theme-secondary">
              {{ weakOnly ? '你可以切换其他仍有待巩固考点的讲义，或前往掌握度分析看板查看全局统计。' : '请前往资料解析工坊为该资料补充或重新提取知识点。' }}
            </p>
            <div class="pt-2 flex justify-center gap-3">
              <button
                type="button"
                @click="router.push('/analytics')"
                class="btn-dossier-primary px-4 py-2"
              >
                查看掌握度分析
              </button>
              <button
                type="button"
                @click="router.push({ path: '/studio', query: { materialId: String(materialDetail.id) } })"
                class="btn-dossier-secondary px-4 py-2"
              >
                前往考点管理
              </button>
            </div>
          </div>

          <!-- 正常答题交互区 -->
          <div v-else>
            <!-- 题干 -->
            <div class="mb-4 text-left">
              <h3 class="text-sm sm:text-base font-serif font-bold text-theme-ink leading-relaxed">
                <KaTeXFormula :content="currentQuestion.title" />
              </h3>
            </div>

            <!-- 选项列表 -->
            <div class="space-y-2.5 my-3">
              <button
                v-for="(opt, optIdx) in currentQuestion.options"
                :key="optIdx"
                type="button"
                @click="chooseOption(optIdx)"
                class="w-full text-left p-3 rounded-none border transition-all cursor-pointer flex items-center justify-between gap-3 text-xs sm:text-sm font-sans"
                :class="[
                  questionSubmitted[currentQuestionIndex] && optIdx === currentQuestion.correctOption
                    ? 'border-ok bg-ok-bg text-text-1 font-bold ring-1 ring-ok/40'
                    : questionSubmitted[currentQuestionIndex] && userAnswers[currentQuestionIndex] === optIdx
                    ? 'border-bad bg-bad-bg text-text-1 font-bold ring-1 ring-bad/40'
                    : !questionSubmitted[currentQuestionIndex] && userAnswers[currentQuestionIndex] === optIdx
                    ? 'border-focus bg-focus/10 text-text-1 font-bold ring-1 ring-focus/40'
                    : 'border-theme-border/60 bg-theme-surface/80 hover:border-theme-secondary hover:bg-theme-card-subtle text-theme-secondary hover:text-theme-ink'
                ]"
              >
                <div class="flex items-center gap-3 flex-1 min-w-0">
                  <span
                    class="w-4 h-4 rounded-none border flex items-center justify-center shrink-0 transition-all duration-200"
                    :class="[
                      questionSubmitted[currentQuestionIndex] && optIdx === currentQuestion.correctOption
                        ? 'border-ok bg-ok'
                        : questionSubmitted[currentQuestionIndex] && userAnswers[currentQuestionIndex] === optIdx
                        ? 'border-bad bg-bad'
                        : !questionSubmitted[currentQuestionIndex] && userAnswers[currentQuestionIndex] === optIdx
                        ? 'border-focus bg-focus'
                        : 'border-theme-border/90 bg-transparent'
                    ]"
                  >
                    <span
                      v-if="userAnswers[currentQuestionIndex] === optIdx || (questionSubmitted[currentQuestionIndex] && optIdx === currentQuestion.correctOption)"
                      class="w-1.5 h-1.5 rounded-none bg-white"
                    />
                  </span>

                  <span class="flex-1 leading-relaxed"><KaTeXFormula :content="opt" /></span>
                </div>

                <div v-if="questionSubmitted[currentQuestionIndex]" class="shrink-0 flex items-center pl-2">
                  <Check v-if="optIdx === currentQuestion.correctOption" class="w-4 h-4 text-ok stroke-2" />
                  <X v-else-if="userAnswers[currentQuestionIndex] === optIdx" class="w-4 h-4 text-bad stroke-2" />
                </div>
              </button>
            </div>

            <!-- 作答核验反馈区：真实数据库掌握度 + 真实出处核验内核 -->
            <div v-if="questionSubmitted[currentQuestionIndex]" class="my-3 space-y-2">
              <VerifyStatusRow
                v-if="groundingMap[currentQuestionIndex]"
                :verified="groundingMap[currentQuestionIndex].verified"
                :confidence="groundingMap[currentQuestionIndex].confidence"
                :sourceLabel="`${materialTitle} · §${groundingMap[currentQuestionIndex].matchedParagraph + 1}`"
                :isDark="isDark"
              />

              <!-- 答对反馈 -->
              <div
                v-if="answerCorrectMap[currentQuestionIndex]"
                class="p-3 rounded-none border border-ok/30 bg-ok-bg/30 text-left relative overflow-hidden transition-all"
              >
                <div class="flex items-center justify-between pr-16">
                  <div class="flex items-center gap-1.5 text-ok font-serif font-bold text-xs sm:text-sm">
                    <CheckCircle2 class="w-4 h-4 fill-ok/20 text-ok" />
                    <span>核验正确！</span>
                  </div>
                </div>
                <div
                  class="absolute top-2 right-2.5 w-14 h-6 -rotate-6 flex items-center justify-center border-2 border-dashed border-ok text-ok bg-ok-bg/80 font-serif font-black text-[11px] tracking-wider rounded-none select-none shadow-xs"
                >
                  {{ currentQuestion.mastered ? '已达标' : '已记分' }}
                </div>
                <p class="text-xs text-text-2 font-sans mt-1">
                  本题考点：{{ currentQuestion.knowledgeTitle }}
                </p>
                <p v-if="masteryFeedbackMsg" class="text-xs text-ok font-sans mt-1 font-medium">
                  {{ masteryFeedbackMsg }}
                </p>
              </div>

              <!-- 答错反馈 -->
              <div
                v-else
                class="p-3 rounded-none border border-bad/30 bg-bad-bg/40 text-left space-y-1.5 transition-all"
              >
                <div class="flex items-center gap-1.5 text-bad font-serif font-bold text-xs sm:text-sm">
                  <AlertCircle class="w-4 h-4 fill-bad/20 text-bad" />
                  <span>作答有误，请对照左页原文依据复核！</span>
                </div>
                <p v-if="masteryFeedbackMsg" class="text-xs text-bad font-sans">
                  {{ masteryFeedbackMsg }}
                </p>
              </div>

              <!-- 可点击回跳的原文引文证据块 -->
              <SourceQuoteBlock
                :quoteText="groundingMap[currentQuestionIndex]?.matchedSnippet || currentQuestion.quote"
                :paragraphIndex="groundingMap[currentQuestionIndex]?.matchedParagraph ?? currentQuestion.paragraphIndex"
                :confidenceScore="groundingMap[currentQuestionIndex]?.confidence ?? currentQuestion.confidence"
                :isDark="isDark"
                @locate="(idx) => locateParagraph(idx, currentQuestion?.quote || '')"
              />

              <!-- 解析推导 -->
              <div class="analysis my-2 text-left">
                <div class="flex items-center justify-between mb-1">
                  <span class="font-bold text-ok text-xs sm:text-sm">【原文解析】</span>
                  <button
                    type="button"
                    @click="handleResetCurrentMastery"
                    class="text-[11px] text-theme-muted hover:text-bad underline cursor-pointer"
                  >
                    重置该考点掌握度
                  </button>
                </div>
                <div class="text-xs sm:text-sm text-text-1 leading-relaxed">
                  <KaTeXFormula :content="currentQuestion.explanation" :richText="true" />
                </div>
              </div>
            </div>
          </div>

          <!-- 底部主操作区 -->
          <div
            v-if="currentQuestion"
            class="pt-3 mt-2 border-t border-theme-border/40 flex items-center justify-between"
          >
            <div class="flex items-center gap-2 text-xs text-theme-muted">
              <button
                type="button"
                :disabled="currentQuestionIndex === 0"
                @click="selectQuestion(currentQuestionIndex - 1)"
                class="hover:text-theme-ink disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer flex items-center gap-0.5"
              >
                <ChevronLeft class="w-3.5 h-3.5" />
                <span>上一题</span>
              </button>
              <span class="opacity-40">|</span>
              <button
                type="button"
                :disabled="currentQuestionIndex === questions.length - 1"
                @click="selectQuestion(currentQuestionIndex + 1)"
                class="hover:text-theme-ink disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer flex items-center gap-0.5"
              >
                <span>下一题</span>
                <ChevronRight class="w-3.5 h-3.5" />
              </button>
            </div>

            <div>
              <button
                v-if="answerCorrectMap[currentQuestionIndex]"
                type="button"
                @click="handleNextQuestionOrFinish"
                class="btn-dossier-primary px-5 py-2.5 gap-2"
              >
                <span>
                  {{
                    currentQuestionIndex < questions.length - 1
                      ? '下一题'
                      : nextChapter
                        ? `进入下一章：${formatChapterTitle(nextChapter.title)}`
                        : '查看整书掌握度'
                  }}
                </span>
                <ArrowRight class="w-3.5 h-3.5" />
              </button>

              <button
                v-else
                type="button"
                :disabled="isSubmitting"
                @click="handleSubmitCurrent"
                class="btn-dossier-primary px-5 py-2.5 gap-2 disabled:opacity-60"
              >
                <RotateCcw v-if="questionSubmitted[currentQuestionIndex] && !answerCorrectMap[currentQuestionIndex]" class="w-3.5 h-3.5" />
                <Send v-else class="w-3.5 h-3.5" />
                <span>{{ isSubmitting ? '正在核验记分...' : questionSubmitted[currentQuestionIndex] ? '重新核验本作答' : '核验本作答' }}</span>
              </button>
            </div>
          </div>
        </template>

        <!-- 右页脚 -->
        <template #right-footer>
          <span class="text-xs text-theme-muted tracking-wider font-serif">考点核验与掌握度实时落库</span>
          <span class="book-page-number font-serif font-bold text-xs text-theme-muted tracking-widest">
            · {{ currentQuestionIndex + 1 }} / {{ Math.max(1, questions.length) }} ·
          </span>
        </template>

        <!-- 侧切口索引标签（滑动窗口最多 10 项） -->
        <template #fore-edge>
          <nav class="book-fore-edge-tabs hidden xl:flex" aria-label="考点题号快速索引">
            <button
              v-for="idx in visibleForeEdgeIndices"
              :key="questions[idx].id"
              type="button"
              @click="selectQuestion(idx)"
              class="book-fore-edge-tab"
              :class="{
                'is-active': currentQuestionIndex === idx,
                'is-mastered': answerCorrectMap[idx] || questions[idx].mastered
              }"
              :title="`第 ${idx + 1} 题：${questions[idx].knowledgeTitle}`"
            >
              <span>§{{ idx + 1 }}</span>
            </button>
          </nav>
        </template>
      </StudyBookChassis>
    </main>

    <!-- 空书籍 / 无章节引导 -->
    <main v-else class="flex-1 min-h-0 w-full p-6 flex items-center justify-center">
      <div class="max-w-md w-full p-8 border border-theme-border bg-theme-card text-center space-y-3">
        <BookOpen class="w-8 h-8 mx-auto text-theme-accent" />
        <h3 class="text-base font-serif font-bold text-theme-ink">
          {{ activeBook ? `《${activeBook.title}》暂无已录入章节` : '暂无可研读的学习书籍' }}
        </h3>
        <p class="text-xs font-sans text-theme-secondary">
          前往章节解析工坊上传本地讲义，即可为本书切分原文段落并自动生成溯源考题。
        </p>
        <button
          type="button"
          @click="router.push('/studio')"
          class="btn-dossier-primary px-5 py-2 mx-auto"
        >
          前往导入首章
        </button>
      </div>
    </main>

    <!-- 考点大纲树与答题卡抽屉弹层 -->
    <div
      v-if="isDrawerOpen"
      class="dossier-modal-backdrop"
      @click.self="isDrawerOpen = false"
    >
      <div class="dossier-modal-dialog max-w-lg p-6 space-y-4">
        <div class="flex items-center justify-between pb-3 border-b border-theme-border/60">
          <div class="flex items-center gap-4">
            <button
              type="button"
              @click="activeDrawerTab = 'sheet'"
              class="text-xs font-serif font-bold pb-1 cursor-pointer transition-colors border-b-2 flex items-center gap-1.5"
              :class="activeDrawerTab === 'sheet' ? 'border-brand text-brand' : 'border-transparent text-text-3 hover:text-text-1'"
            >
              <span>答题卡</span>
              <span class="text-[11px] font-mono px-1.5 py-0.2 rounded-none bg-theme-border/40">
                {{ answeredCount }}/{{ questions.length }}
              </span>
            </button>
            <button
              type="button"
              @click="activeDrawerTab = 'tree'"
              class="text-xs font-serif font-bold pb-1 cursor-pointer transition-colors border-b-2 flex items-center gap-1.5"
              :class="activeDrawerTab === 'tree' ? 'border-brand text-brand' : 'border-transparent text-text-3 hover:text-text-1'"
            >
              <span>考点大纲</span>
              <span class="text-[11px] font-mono px-1.5 py-0.2 rounded-none bg-theme-border/40">
                {{ knowledgeNodes.length }} 考点
              </span>
            </button>
          </div>

          <div class="flex items-center gap-3">
            <div v-if="activeDrawerTab === 'tree'" class="flex items-center gap-1.5 text-[11px] font-mono">
              <span class="px-2 py-0.5 rounded-none border border-ok/30 bg-ok-bg text-ok font-bold">
                {{ masteredNodeCount }} 达标
              </span>
              <span class="px-2 py-0.5 rounded-none border border-warn/30 bg-warn-bg text-warn font-bold">
                {{ weakNodeCount }} 待加强
              </span>
            </div>
            <div v-else class="text-xs font-serif text-text-2">
              <span>已掌握</span>
              <span class="font-bold text-brand font-mono ml-1">{{ completedMasteredCount }}</span>
              <span>/ {{ questions.length }}</span>
            </div>
            <button
              type="button"
              @click="isDrawerOpen = false"
              class="p-1 text-text-3 hover:text-text-1 cursor-pointer rounded-none hover:bg-theme-surface transition-colors"
              title="关闭"
            >
              <X class="w-4 h-4" />
            </button>
          </div>
        </div>

        <div class="max-h-[72vh] overflow-y-auto pr-1">
          <AnswerSheetCard
            v-if="activeDrawerTab === 'sheet'"
            :items="answerSheetItems"
            :currentIndex="currentQuestionIndex"
            :isDark="isDark"
            :hideHeader="true"
            @selectQuestion="handleSelectQuestion"
            @submitAll="isDrawerOpen = false"
          />
          <KnowledgeTree
            v-else
            :nodes="knowledgeNodes"
            :activeNodeId="currentQuestion?.knowledgeId"
            :isDark="isDark"
            :hideHeader="true"
            @selectNode="handleSelectNode"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
@reference "../../index.css";

.book-fore-edge-tabs {
  position: absolute;
  top: 48px;
  right: -28px;
  flex-direction: column;
  gap: 6px;
  z-index: 20;
}

.book-fore-edge-tab {
  width: 28px;
  height: 36px;
  background-color: var(--bg-card-subtle);
  border: 1px solid var(--border-strong);
  border-left: none;
  border-radius: 0;
  font-size: 11px;
  font-family: serif;
  font-weight: 700;
  color: var(--text-muted);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.15s ease;
  box-shadow: 2px 2px 4px rgba(0, 0, 0, 0.1);
}

.book-fore-edge-tab:hover {
  transform: translateX(3px);
  color: var(--text-primary);
}

.book-fore-edge-tab.is-active {
  background-color: var(--color-accent);
  color: var(--on-accent);
  transform: translateX(4px);
  box-shadow: 3px 3px 6px rgba(0, 0, 0, 0.2);
}

.book-fore-edge-tab.is-mastered:not(.is-active) {
  border-color: var(--color-success);
  color: var(--color-success);
}
</style>
