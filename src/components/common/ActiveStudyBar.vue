<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { BookOpen, ArrowRight, Bookmark } from 'lucide-vue-next';
import { useStudyContext } from '../../composables/useStudyContext';
import { sound } from '../../utils/audio';

const route = useRoute();
const router = useRouter();

const {
  materials,
  activeCourse,
  activeMaterial,
  activeMaterialId,
  recentMaterials,
  courseNameMap,
  isCatalogLoading,
  setActiveMaterial,
} = useStudyContext();

const otherMaterials = computed(() => {
  const recentSet = new Set(recentMaterials.value.map((m) => m.id));
  return materials.value.filter((m) => !recentSet.has(m.id));
});

const masteryPercent = computed(() =>
  activeMaterial.value ? Math.round(Number(activeMaterial.value.masteryRate ?? 0)) : 0
);

const handleGlobalSwitchMaterial = async (event: Event) => {
  const raw = (event.target as HTMLSelectElement).value;
  const nextId = Number(raw);
  if (!Number.isFinite(nextId) || nextId <= 0) return;

  sound.playPaperRustle();
  setActiveMaterial(nextId);

  // 同步清理或更新当前页 URL 中可能残留的旧 materialId / knowledgeId
  if (route.query.materialId || route.query.knowledgeId || route.query.courseId) {
    const nextQuery = { ...route.query };
    delete nextQuery.knowledgeId;
    delete nextQuery.courseId;
    if (route.query.materialId) {
      nextQuery.materialId = String(nextId);
    }
    await router.replace({ path: route.path, query: nextQuery });
  }
};

const handleOpenStudy = () => {
  if (!activeMaterial.value) return;
  sound.playStampThud();
  router.push({
    path: '/study',
    query: { materialId: String(activeMaterial.value.id) },
  });
};
</script>

<template>
  <div
    class="h-8 px-4 sm:px-6 lg:px-8 border-b border-theme-border/70 bg-theme-surface/90 backdrop-blur-xs flex items-center justify-between gap-3 text-xs font-serif shrink-0 select-none z-30"
  >
    <!-- 左侧：当前在读定位指示 -->
    <div class="flex items-center gap-2 min-w-0">
      <span
        class="inline-flex items-center gap-1 px-1.5 py-0.5 bg-theme-accent/15 border border-theme-accent/35 text-theme-accent font-bold text-[11px] shrink-0"
      >
        <Bookmark class="w-3 h-3" />
        <span>当前在读</span>
      </span>

      <template v-if="activeMaterial">
        <span
          v-if="activeCourse"
          class="hidden lg:inline text-theme-muted truncate max-w-44"
          :title="activeCourse.name"
        >
          {{ activeCourse.name }}
        </span>
        <span v-if="activeCourse" class="hidden lg:inline text-theme-border">/</span>
        <span class="font-bold text-theme-ink truncate max-w-48 sm:max-w-72" :title="activeMaterial.title">
          {{ activeMaterial.title }}
        </span>
        <span
          class="hidden sm:inline px-1.5 py-0.2 text-[11px] font-mono border shrink-0"
          :class="masteryPercent >= 80 ? 'border-ok/40 bg-ok-bg text-ok' : 'border-warn/40 bg-warn-bg text-warn'"
        >
          {{ masteryPercent }}%
        </span>
      </template>

      <template v-else-if="activeCourse">
        <span class="font-bold text-theme-ink truncate max-w-52">
          {{ activeCourse.name }}
        </span>
        <span class="text-theme-muted font-sans text-[11px] truncate">
          （该课程暂无已入库讲义）
        </span>
      </template>

      <template v-else>
        <span class="text-theme-muted font-sans text-[11px]">
          {{ isCatalogLoading ? '正在同步当前研习书目...' : '尚未选定在读讲义' }}
        </span>
      </template>
    </div>

    <!-- 右侧：全局一键换书 + 直达开卷研读 -->
    <div class="flex items-center gap-2 shrink-0">
      <select
        v-if="materials.length > 0"
        :value="activeMaterialId ?? ''"
        @change="handleGlobalSwitchMaterial"
        aria-label="全局切换当前在读讲义"
        class="h-6 max-w-44 sm:max-w-60 px-2 text-[11px] font-serif rounded-none border border-theme-border bg-theme-card text-theme-ink outline-none focus:border-theme-accent truncate cursor-pointer"
      >
        <option value="" disabled>快速切换当前讲义...</option>
        <optgroup v-if="recentMaterials.length > 0" label="最近在读">
          <option v-for="m in recentMaterials" :key="`recent-${m.id}`" :value="m.id">
            {{ m.title }} ({{ m.knowledgeCount }} 考点)
          </option>
        </optgroup>
        <optgroup v-if="otherMaterials.length > 0" label="全库讲义">
          <option v-for="m in otherMaterials" :key="`all-${m.id}`" :value="m.id">
            {{ m.title }} · {{ courseNameMap.get(m.courseId) || `#${m.courseId}` }}
          </option>
        </optgroup>
      </select>

      <button
        v-if="activeMaterial"
        type="button"
        @click="handleOpenStudy"
        class="h-6 px-2.5 bg-theme-accent text-theme-on-accent hover:brightness-110 transition text-[11px] font-serif font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
        title="携带当前在读讲义进入沉浸研读答题"
      >
        <BookOpen class="w-3 h-3" />
        <span class="hidden sm:inline">开卷研读</span>
        <ArrowRight class="w-3 h-3" />
      </button>
    </div>
  </div>
</template>
