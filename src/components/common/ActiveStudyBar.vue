<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { BookOpen, ArrowRight, Bookmark, Plus } from 'lucide-vue-next';
import {
  useStudyContext,
  formatChapterTitle,
  formatChapterNo,
} from '../../composables/useStudyContext';
import { sound } from '../../utils/audio';

const route = useRoute();
const router = useRouter();

const {
  books,
  activeBook,
  activeBookId,
  activeChapter,
  activeChapterId,
  chaptersInActiveBook,
  isCatalogLoading,
  setActiveBook,
  setActiveChapter,
} = useStudyContext();

const bookMasteryPercent = computed(() =>
  activeBook.value ? Math.round(Number(activeBook.value.masteryRate ?? 0)) : 0
);

async function cleanStaleRouteQuery(nextChapterId?: number | null) {
  if (route.query.materialId || route.query.knowledgeId || route.query.courseId) {
    const nextQuery = { ...route.query };
    delete nextQuery.knowledgeId;
    delete nextQuery.courseId;
    if (nextChapterId && route.query.materialId) {
      nextQuery.materialId = String(nextChapterId);
    } else {
      delete nextQuery.materialId;
    }
    await router.replace({ path: route.path, query: nextQuery });
  }
}

const handleSwitchBook = async (event: Event) => {
  const nextBookId = Number((event.target as HTMLSelectElement).value);
  if (!Number.isFinite(nextBookId) || nextBookId <= 0) return;
  sound.playPaperRustle();
  setActiveBook(nextBookId);
  await cleanStaleRouteQuery(activeChapterId.value);
};

const handleSwitchChapter = async (event: Event) => {
  const nextChapterId = Number((event.target as HTMLSelectElement).value);
  if (!Number.isFinite(nextChapterId) || nextChapterId <= 0) return;
  sound.playPaperRustle();
  setActiveChapter(nextChapterId);
  await cleanStaleRouteQuery(nextChapterId);
};

const handleOpenStudy = () => {
  if (!activeChapter.value) return;
  sound.playStampThud();
  router.push({
    path: '/study',
    query: { materialId: String(activeChapter.value.id) },
  });
};

const handleImportFirstChapter = () => {
  sound.playPaperRustle();
  router.push({
    path: '/studio',
    query: activeBookId.value ? { courseId: String(activeBookId.value) } : undefined,
  });
};
</script>

<template>
  <div
    class="h-9 px-4 sm:px-6 lg:px-8 border-b border-theme-border/70 bg-theme-surface/90 backdrop-blur-xs flex items-center justify-between gap-2.5 text-xs font-serif shrink-0 select-none z-30"
  >
    <!-- 左侧：当前在读（书籍 -> 章节双级选择器） -->
    <div class="flex items-center gap-2 min-w-0 flex-1">
      <span
        class="inline-flex items-center gap-1 px-1.5 py-0.5 bg-theme-accent/15 border border-theme-accent/35 text-theme-accent font-bold text-[11px] shrink-0"
      >
        <Bookmark class="w-3 h-3" />
        <span>当前在读</span>
      </span>

      <template v-if="books.length > 0">
        <!-- 一级：选择书目 -->
        <select
          :value="activeBookId ?? ''"
          @change="handleSwitchBook"
          aria-label="切换当前在读书籍"
          class="h-6 max-w-44 sm:max-w-64 px-2 text-xs font-serif font-bold rounded-none border border-theme-border bg-theme-card text-theme-ink outline-none focus:border-theme-accent truncate cursor-pointer"
        >
          <option v-for="b in books" :key="b.id" :value="b.id">
            《{{ b.title }}》 ({{ b.chapterCount }} 章)
          </option>
        </select>

        <!-- 二级：选择本书章节 -->
        <template v-if="chaptersInActiveBook.length > 0">
          <span class="text-theme-border shrink-0">/</span>
          <select
            :value="activeChapterId ?? ''"
            @change="handleSwitchChapter"
            aria-label="切换本书章节"
            class="h-6 max-w-40 sm:max-w-60 px-2 text-[11px] font-serif rounded-none border border-theme-border/80 bg-theme-card text-theme-secondary outline-none focus:border-theme-accent truncate cursor-pointer"
          >
            <option v-for="(ch, idx) in chaptersInActiveBook" :key="ch.id" :value="ch.id">
              {{ formatChapterNo(idx) }} · {{ formatChapterTitle(ch.title) }} ({{ Math.round(Number(ch.masteryRate ?? 0)) }}%)
            </option>
          </select>
        </template>
        <span v-else class="text-theme-muted font-sans text-[11px] truncate">
          暂无章节 · 待导入首章讲义
        </span>
      </template>

      <span v-else class="text-theme-muted font-sans text-[11px]">
        {{ isCatalogLoading ? '正在同步藏书目录...' : '尚未建立藏书' }}
      </span>
    </div>

    <!-- 右侧：整书掌握度徽标 + 快捷操作 -->
    <div class="flex items-center gap-2 shrink-0">
      <span
        v-if="activeBook && activeBook.chapterCount > 0"
        class="hidden md:inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-mono border shrink-0"
        :class="bookMasteryPercent >= 80 ? 'border-ok/40 bg-ok-bg text-ok' : 'border-warn/40 bg-warn-bg text-warn'"
        :title="`整书共 ${activeBook.chapterCount} 章 · ${activeBook.totalKnowledgeCount} 个溯源考点`"
      >
        <span>整书 {{ bookMasteryPercent }}%</span>
      </span>

      <button
        v-if="activeChapter"
        type="button"
        @click="handleOpenStudy"
        class="h-6 px-2.5 bg-theme-accent text-theme-on-accent hover:brightness-110 transition text-[11px] font-serif font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
        title="进入当前章节沉浸研读答题"
      >
        <BookOpen class="w-3 h-3" />
        <span class="hidden sm:inline">开卷研读</span>
        <ArrowRight class="w-3 h-3" />
      </button>

      <button
        v-else-if="activeBook"
        type="button"
        @click="handleImportFirstChapter"
        class="h-6 px-2.5 bg-theme-accent text-theme-on-accent hover:brightness-110 transition text-[11px] font-serif font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
        title="为当前书籍上传首章讲义"
      >
        <Plus class="w-3 h-3" />
        <span>导入首章</span>
      </button>
    </div>
  </div>
</template>
