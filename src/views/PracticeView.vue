<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Clock, Target, CheckCircle2, ArrowRight, BookOpen, Plus } from 'lucide-vue-next';
import StudyQuizWorkspace from '../components/study/StudyQuizWorkspace.vue';
import { useTheme } from '../composables/useTheme';
import { useAuth } from '../composables/useAuth';
import {
  useStudyContext,
  formatChapterTitle,
  formatChapterNo,
} from '../composables/useStudyContext';
import { sound } from '../utils/audio';
import { listWeakPoints, type MasteryDetailItem } from '../api/mastery';

const route = useRoute();
const router = useRouter();
const { themeMode } = useTheme();
const { isAuthenticated } = useAuth();
const {
  books,
  activeBook,
  activeBookId,
  activeChapterId,
  chaptersInActiveBook,
  ensureCatalog,
  setActiveBook,
  setActiveChapter,
} = useStudyContext();

const elapsedSeconds = ref(0);
let timerInterval: ReturnType<typeof setInterval> | null = null;

// 当前书籍下的全部薄弱知识点（<80%）
const weakPoints = ref<MasteryDetailItem[]>([]);
const isLoadingWeak = ref(false);
const selectedChapterId = ref<number | null>(null);
const selectedKnowledgeId = ref<number | null>(null);

// 将本书薄弱点按自然章节顺序（01 ~ N）分组
const weakChapterGroups = computed(() => {
  const countMap = new Map<number, { count: number; title: string }>();
  for (const item of weakPoints.value) {
    const prev = countMap.get(item.materialId);
    if (prev) prev.count++;
    else countMap.set(item.materialId, { count: 1, title: item.materialTitle });
  }

  const ordered: { chapterId: number; chapterIdx: number; title: string; count: number }[] = [];
  chaptersInActiveBook.value.forEach((ch, idx) => {
    const hit = countMap.get(ch.id);
    if (hit) {
      ordered.push({
        chapterId: ch.id,
        chapterIdx: idx,
        title: formatChapterTitle(ch.title),
        count: hit.count,
      });
    }
  });

  // 兜底：若目录尚未包含某章
  if (ordered.length === 0 && countMap.size > 0) {
    let fallbackIdx = 0;
    for (const [id, info] of countMap.entries()) {
      ordered.push({
        chapterId: id,
        chapterIdx: fallbackIdx++,
        title: formatChapterTitle(info.title),
        count: info.count,
      });
    }
  }
  return ordered;
});

const weakPointsInSelectedChapter = computed(() => {
  if (!selectedChapterId.value) return [];
  return weakPoints.value.filter((item) => item.materialId === selectedChapterId.value);
});

const selectedChapterTitle = computed(() => {
  if (!selectedChapterId.value) return '当前章节';
  const ch = chaptersInActiveBook.value.find((c) => c.id === selectedChapterId.value);
  if (ch) return formatChapterTitle(ch.title);
  const w = weakPoints.value.find((item) => item.materialId === selectedChapterId.value);
  return w ? formatChapterTitle(w.materialTitle) : `章节 #${selectedChapterId.value}`;
});

const isActiveBookEmpty = computed(() => {
  return (
    isAuthenticated.value &&
    !isLoadingWeak.value &&
    activeBook.value !== null &&
    activeBook.value.chapterCount === 0
  );
});

const isCurrentChapterAllMastered = computed(() => {
  return (
    isAuthenticated.value &&
    !isLoadingWeak.value &&
    !isActiveBookEmpty.value &&
    selectedChapterId.value !== null &&
    weakPointsInSelectedChapter.value.length === 0
  );
});

const nextWeakChapterInBook = computed(() => {
  return weakChapterGroups.value.find((g) => g.chapterId !== selectedChapterId.value) || null;
});

const otherBookWithChapters = computed(() => {
  return books.value.find((b) => b.id !== activeBookId.value && b.chapterCount > 0) || null;
});

function syncKnowledgeForChapter(chapterId: number | null, preferredKpId?: number | null) {
  if (!chapterId) {
    selectedKnowledgeId.value = null;
    return;
  }
  if (preferredKpId && preferredKpId > 0) {
    selectedKnowledgeId.value = preferredKpId;
    return;
  }
  const firstInChapter = weakPoints.value.find((item) => item.materialId === chapterId);
  selectedKnowledgeId.value = firstInChapter?.knowledgeId ?? null;
}

async function loadWeakPointsData(isRefreshAfterAnswer = false) {
  if (!isAuthenticated.value) {
    weakPoints.value = [];
    selectedChapterId.value = null;
    selectedKnowledgeId.value = null;
    return;
  }
  isLoadingWeak.value = !isRefreshAfterAnswer;
  try {
    await ensureCatalog();

    // 若 URL 显式带了 materialId，先同步至全局当前书与章
    const queryMatId = Number(route.query.materialId);
    const queryKpId = Number(route.query.knowledgeId);
    if (!isRefreshAfterAnswer && Number.isFinite(queryMatId) && queryMatId > 0) {
      setActiveChapter(queryMatId, {
        knowledgeId: Number.isFinite(queryKpId) && queryKpId > 0 ? queryKpId : null,
      });
    }

    // 若当前书籍为空（如计算机网络），无需拉取薄弱项
    if (activeBook.value && activeBook.value.chapterCount === 0) {
      weakPoints.value = [];
      selectedChapterId.value = null;
      selectedKnowledgeId.value = null;
      return;
    }

    const list = await listWeakPoints({
      courseId: activeBookId.value ?? undefined,
      threshold: 80,
    });
    weakPoints.value = list;

    if (isRefreshAfterAnswer && selectedChapterId.value) {
      return;
    }

    let resolvedChapterId: number | null = null;
    if (Number.isFinite(queryMatId) && queryMatId > 0) {
      resolvedChapterId = queryMatId;
    } else if (activeChapterId.value && activeChapterId.value > 0) {
      resolvedChapterId = activeChapterId.value;
    } else if (list.length > 0) {
      resolvedChapterId = list[0].materialId;
      setActiveChapter(resolvedChapterId, { knowledgeId: list[0].knowledgeId });
    } else if (chaptersInActiveBook.value.length > 0) {
      resolvedChapterId = chaptersInActiveBook.value[0].id;
    }

    selectedChapterId.value = resolvedChapterId;
    syncKnowledgeForChapter(
      resolvedChapterId,
      Number.isFinite(queryKpId) && queryKpId > 0 ? queryKpId : null
    );
  } catch {
    weakPoints.value = [];
  } finally {
    isLoadingWeak.value = false;
  }
}

const handleSelectWeakChapter = (chapterId: number) => {
  if (!Number.isFinite(chapterId) || chapterId <= 0) return;
  sound.playPaperRustle();
  selectedChapterId.value = chapterId;
  const firstInChapter = weakPoints.value.find((item) => item.materialId === chapterId);
  selectedKnowledgeId.value = firstInChapter?.knowledgeId ?? null;
  setActiveChapter(chapterId, { knowledgeId: selectedKnowledgeId.value });
  router.replace({
    path: '/practice',
    query: {
      materialId: String(chapterId),
      ...(selectedKnowledgeId.value ? { knowledgeId: String(selectedKnowledgeId.value) } : {}),
    },
  });
};

const handleFullReviewCurrentChapter = () => {
  if (!selectedChapterId.value) return;
  sound.playStampThud();
  setActiveChapter(selectedChapterId.value);
  router.push({
    path: '/study',
    query: { materialId: String(selectedChapterId.value) },
  });
};

const handleMasteryUpdated = () => {
  void loadWeakPointsData(true);
};

onMounted(() => {
  timerInterval = setInterval(() => {
    elapsedSeconds.value++;
  }, 1000);
  void loadWeakPointsData();
});

onUnmounted(() => {
  if (timerInterval) clearInterval(timerInterval);
});

watch(isAuthenticated, (authed) => {
  if (authed) void loadWeakPointsData();
});

// 切换当前在读书籍时，重新拉取新书的薄弱考点清单
watch(activeBookId, () => {
  if (isAuthenticated.value) {
    void loadWeakPointsData();
  }
});

// 同一本书内切章时立即联动
watch(activeChapterId, (nextChapterId) => {
  if (!isAuthenticated.value || !nextChapterId || nextChapterId === selectedChapterId.value) return;
  selectedChapterId.value = nextChapterId;
  syncKnowledgeForChapter(nextChapterId);
});

const formatTimer = (totalSeconds: number): string => {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

const onGoHome = () => {
  sound.playPaperRustle();
  router.push('/');
};
</script>

<template>
  <div class="h-full w-full flex-1 min-h-0 flex flex-col font-serif select-none bg-theme-desk text-theme-ink overflow-hidden">
    <!-- 整书薄弱项专项强化信息条 -->
    <div
      class="h-9 px-4 sm:px-8 border-b border-theme-border/70 bg-theme-card/60 backdrop-blur-xs flex items-center justify-between gap-3 text-xs font-serif shrink-0 select-none"
    >
      <div class="flex items-center gap-2 min-w-0">
        <div class="flex items-center gap-1.5 text-theme-accent font-bold shrink-0">
          <Target class="w-3.5 h-3.5" />
          <span>整书薄弱强化</span>
        </div>
        <span class="text-theme-border hidden sm:inline">·</span>
        <span v-if="activeBook" class="text-theme-muted hidden sm:inline shrink-0">
          本书待攻坚：<strong class="text-warn font-mono">{{ weakPoints.length }}</strong> 项
          <template v-if="selectedChapterId">
            / 本章：<strong class="text-theme-ink font-mono">{{ weakPointsInSelectedChapter.length }}</strong> 项
          </template>
        </span>

        <!-- 仅列出当前这本书内含薄弱点的有序章节 -->
        <select
          v-if="weakChapterGroups.length > 0"
          :value="weakPointsInSelectedChapter.length > 0 ? (selectedChapterId ?? '') : ''"
          @change="handleSelectWeakChapter(Number(($event.target as HTMLSelectElement).value))"
          class="hidden md:inline-block ml-2 max-w-64 px-2 py-0.5 text-xs bg-theme-surface border border-theme-border text-theme-ink outline-none focus:border-theme-accent truncate"
        >
          <option v-if="weakPointsInSelectedChapter.length === 0" value="" disabled>
            选择本书含薄弱点的章节 ({{ weakChapterGroups.length }} 章)...
          </option>
          <option v-for="g in weakChapterGroups" :key="g.chapterId" :value="g.chapterId">
            {{ formatChapterNo(g.chapterIdx) }} · {{ g.title }} ({{ g.count }} 项薄弱)
          </option>
        </select>
      </div>

      <div class="flex items-center gap-3 shrink-0">
        <div class="flex items-center gap-1.5 font-mono text-xs text-theme-ink">
          <Clock class="w-3.5 h-3.5 text-theme-muted" />
          <span>{{ formatTimer(elapsedSeconds) }}</span>
        </div>
      </div>
    </div>

    <!-- 空书籍态（例如当前在读为《计算机网络》0 章） -->
    <main
      v-if="isActiveBookEmpty && activeBook"
      class="flex-1 min-h-0 flex items-center justify-center p-6 overflow-y-auto"
    >
      <div class="max-w-lg w-full p-7 border border-theme-border-strong bg-theme-card text-center space-y-4 shadow-md">
        <div class="w-12 h-12 mx-auto border border-theme-accent/40 bg-theme-accent/12 text-theme-accent flex items-center justify-center">
          <BookOpen class="w-6 h-6" />
        </div>
        <div class="space-y-1.5">
          <h2 class="text-base sm:text-lg font-serif font-black text-theme-ink">
            《{{ activeBook.title }}》暂未导入讲义章节
          </h2>
          <p class="text-xs font-sans text-theme-secondary leading-relaxed">
            先为本书上传首份讲义切分考点后，即可在此开展整书薄弱项专项强化。
          </p>
        </div>
        <div class="pt-2 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            @click="router.push({ path: '/studio', query: { courseId: String(activeBook.id) } })"
            class="btn-dossier-primary px-4 py-2"
          >
            <Plus class="w-3.5 h-3.5" />
            <span>前往解析工坊导入首章</span>
          </button>
          <button
            v-if="otherBookWithChapters"
            type="button"
            @click="setActiveBook(otherBookWithChapters.id)"
            class="btn-dossier-secondary px-4 py-2"
          >
            <span>切回《{{ otherBookWithChapters.title }}》强化</span>
          </button>
        </div>
      </div>
    </main>

    <!-- 边界态：当前章节或整本书已全部达标 -->
    <main
      v-else-if="isCurrentChapterAllMastered"
      class="flex-1 min-h-0 flex items-center justify-center p-6 overflow-y-auto"
    >
      <div class="max-w-lg w-full p-7 border border-theme-border-strong bg-theme-card text-center space-y-4 shadow-md">
        <div class="w-12 h-12 mx-auto border border-ok/40 bg-ok-bg text-ok flex items-center justify-center">
          <CheckCircle2 class="w-6 h-6" />
        </div>
        <div class="space-y-1.5">
          <h2 class="text-base sm:text-lg font-serif font-black text-theme-ink">
            {{
              nextWeakChapterInBook
                ? `本章「${selectedChapterTitle}」已无薄弱考点`
                : `《${activeBook?.title || '本书'}》全书考点均已达标`
            }}
          </h2>
          <p class="text-xs font-sans text-theme-secondary leading-relaxed">
            <template v-if="nextWeakChapterInBook">
              本章所有知识点均已达到 80% 达标线；本书其余 <strong class="text-warn">{{ weakChapterGroups.length }}</strong> 章尚有 <strong class="text-warn">{{ weakPoints.length }}</strong> 项薄弱考点待攻克。
            </template>
            <template v-else>
              恭喜！本书所有已录入的溯源知识点均已达到 80% 以上掌握度，可随时进入全卷复查。
            </template>
          </p>
        </div>

        <div class="pt-2 flex flex-wrap items-center justify-center gap-3">
          <button
            v-if="nextWeakChapterInBook"
            type="button"
            @click="handleSelectWeakChapter(nextWeakChapterInBook.chapterId)"
            class="btn-dossier-primary px-4 py-2"
          >
            <span>攻坚本书下一薄弱章：{{ nextWeakChapterInBook.title }} ({{ nextWeakChapterInBook.count }} 项)</span>
            <ArrowRight class="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            @click="handleFullReviewCurrentChapter"
            class="btn-dossier-secondary px-4 py-2"
          >
            <BookOpen class="w-3.5 h-3.5" />
            <span>本章全考点复查</span>
          </button>
        </div>
      </div>
    </main>

    <!-- 主工作台：锁定当前在读书籍与章节且仅加载低于 80% 的薄弱考点 -->
    <main v-else class="flex-1 min-h-0 flex flex-col overflow-hidden">
      <StudyQuizWorkspace
        :themeMode="themeMode"
        :weakOnly="true"
        :materialId="selectedChapterId"
        :initialKnowledgeId="selectedKnowledgeId"
        @backToLibrary="onGoHome"
        @masteryUpdated="handleMasteryUpdated"
      />
    </main>
  </div>
</template>
