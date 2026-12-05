<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Clock, Target, CheckCircle2, ArrowRight, BookOpen } from 'lucide-vue-next';
import StudyQuizWorkspace from '../components/study/StudyQuizWorkspace.vue';
import { useTheme } from '../composables/useTheme';
import { useAuth } from '../composables/useAuth';
import { useStudyContext } from '../composables/useStudyContext';
import { sound } from '../utils/audio';
import { listWeakPoints, type MasteryDetailItem } from '../api/mastery';

const route = useRoute();
const router = useRouter();
const { themeMode } = useTheme();
const { isAuthenticated } = useAuth();
const {
  materials,
  activeMaterialId: globalActiveMaterialId,
  ensureCatalog,
  setActiveMaterial,
} = useStudyContext();

const elapsedSeconds = ref(0);
let timerInterval: ReturnType<typeof setInterval> | null = null;

const weakPoints = ref<MasteryDetailItem[]>([]);
const isLoadingWeak = ref(false);
const selectedMaterialId = ref<number | null>(null);
const selectedKnowledgeId = ref<number | null>(null);

// 将薄弱点按所属资料分组，方便顶栏快速切换
const weakMaterialGroups = computed(() => {
  const map = new Map<number, { materialId: number; materialTitle: string; count: number }>();
  for (const item of weakPoints.value) {
    const existing = map.get(item.materialId);
    if (existing) {
      existing.count++;
    } else {
      map.set(item.materialId, {
        materialId: item.materialId,
        materialTitle: item.materialTitle,
        count: 1,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.count - a.count);
});

const weakPointsInSelectedMaterial = computed(() => {
  if (!selectedMaterialId.value) return [];
  return weakPoints.value.filter((item) => item.materialId === selectedMaterialId.value);
});

const selectedMaterialTitle = computed(() => {
  if (!selectedMaterialId.value) return '当前讲义';
  const fromCatalog = materials.value.find((m) => m.id === selectedMaterialId.value);
  if (fromCatalog) return fromCatalog.title;
  const fromWeak = weakPoints.value.find((w) => w.materialId === selectedMaterialId.value);
  return fromWeak?.materialTitle || `讲义 #${selectedMaterialId.value}`;
});

// 当前在读讲义全部考点均已达标（0 个薄弱点）时展示友好引导，不静默错乱跳书
const isCurrentMaterialAllMastered = computed(() => {
  return (
    isAuthenticated.value &&
    !isLoadingWeak.value &&
    selectedMaterialId.value !== null &&
    weakPointsInSelectedMaterial.value.length === 0
  );
});

function syncKnowledgeForMaterial(matId: number | null, preferredKpId?: number | null) {
  if (!matId) {
    selectedKnowledgeId.value = null;
    return;
  }
  if (preferredKpId && preferredKpId > 0) {
    selectedKnowledgeId.value = preferredKpId;
    return;
  }
  const firstInMat = weakPoints.value.find((item) => item.materialId === matId);
  selectedKnowledgeId.value = firstInMat?.knowledgeId ?? null;
}

async function loadWeakPointsData(isRefreshAfterAnswer = false) {
  if (!isAuthenticated.value) {
    weakPoints.value = [];
    selectedMaterialId.value = null;
    selectedKnowledgeId.value = null;
    return;
  }
  isLoadingWeak.value = !isRefreshAfterAnswer;
  try {
    const [, list] = await Promise.all([
      ensureCatalog(),
      listWeakPoints({ threshold: 80 }),
    ]);
    weakPoints.value = list;

    if (isRefreshAfterAnswer && selectedMaterialId.value) {
      return;
    }

    const queryMatId = Number(route.query.materialId);
    const queryKpId = Number(route.query.knowledgeId);

    // 统一优先级：URL 显式指定 -> 全局当前在读讲义 -> 薄弱项列表首本
    let resolvedMatId: number | null = null;
    if (Number.isFinite(queryMatId) && queryMatId > 0) {
      resolvedMatId = queryMatId;
      setActiveMaterial(queryMatId, {
        knowledgeId: Number.isFinite(queryKpId) && queryKpId > 0 ? queryKpId : null,
      });
    } else if (globalActiveMaterialId.value && globalActiveMaterialId.value > 0) {
      resolvedMatId = globalActiveMaterialId.value;
    } else if (list.length > 0) {
      resolvedMatId = list[0].materialId;
      setActiveMaterial(resolvedMatId, { knowledgeId: list[0].knowledgeId });
    }

    selectedMaterialId.value = resolvedMatId;
    syncKnowledgeForMaterial(
      resolvedMatId,
      Number.isFinite(queryKpId) && queryKpId > 0 ? queryKpId : null
    );
  } catch {
    weakPoints.value = [];
  } finally {
    isLoadingWeak.value = false;
  }
}

const handleSelectWeakMaterial = (matId: number) => {
  if (!Number.isFinite(matId) || matId <= 0) return;
  sound.playPaperRustle();
  selectedMaterialId.value = matId;
  const firstInMat = weakPoints.value.find((item) => item.materialId === matId);
  selectedKnowledgeId.value = firstInMat?.knowledgeId ?? null;
  setActiveMaterial(matId, { knowledgeId: selectedKnowledgeId.value });
  router.replace({
    path: '/practice',
    query: {
      materialId: String(matId),
      ...(selectedKnowledgeId.value ? { knowledgeId: String(selectedKnowledgeId.value) } : {}),
    },
  });
};

const handleFullReviewCurrentMaterial = () => {
  if (!selectedMaterialId.value) return;
  sound.playStampThud();
  setActiveMaterial(selectedMaterialId.value);
  router.push({
    path: '/study',
    query: { materialId: String(selectedMaterialId.value) },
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

// 响应顶部 ActiveStudyBar 全局换书
watch(globalActiveMaterialId, (nextMatId) => {
  if (!isAuthenticated.value || !nextMatId || nextMatId === selectedMaterialId.value) return;
  selectedMaterialId.value = nextMatId;
  syncKnowledgeForMaterial(nextMatId);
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
    <!-- 薄弱考点专项强化信息条（真实 GET /api/mastery/weak 驱动） -->
    <div
      class="h-9 px-4 sm:px-8 border-b border-theme-border/70 bg-theme-card/60 backdrop-blur-xs flex items-center justify-between gap-3 text-xs font-serif shrink-0 select-none"
    >
      <div class="flex items-center gap-2 min-w-0">
        <div class="flex items-center gap-1.5 text-theme-accent font-bold shrink-0">
          <Target class="w-3.5 h-3.5" />
          <span>薄弱考点专项强化模式</span>
        </div>
        <span class="text-theme-border hidden sm:inline">·</span>
        <span class="text-theme-muted hidden sm:inline shrink-0">
          本卷待攻坚：<strong class="text-theme-ink font-mono">{{ weakPointsInSelectedMaterial.length }}</strong> 项
          / 全库：<strong class="text-warn font-mono">{{ weakPoints.length }}</strong> 项（&lt;80%）
        </span>

        <!-- 按含薄弱点的资料快速切换（同步更新全站当前在读讲义） -->
        <select
          v-if="weakMaterialGroups.length > 0"
          :value="weakPointsInSelectedMaterial.length > 0 ? (selectedMaterialId ?? '') : ''"
          @change="handleSelectWeakMaterial(Number(($event.target as HTMLSelectElement).value))"
          class="hidden md:inline-block ml-2 max-w-60 px-2 py-0.5 text-xs bg-theme-surface border border-theme-border text-theme-ink outline-none focus:border-theme-accent truncate"
        >
          <option v-if="weakPointsInSelectedMaterial.length === 0" value="" disabled>
            切换到含薄弱点的讲义 ({{ weakMaterialGroups.length }} 份)...
          </option>
          <option v-for="g in weakMaterialGroups" :key="g.materialId" :value="g.materialId">
            {{ g.materialTitle }} ({{ g.count }} 项薄弱)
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

    <!-- 边界态：当前在读讲义已全部达标（0 薄弱项），友好提示而不静默错乱跳书 -->
    <main
      v-if="isCurrentMaterialAllMastered"
      class="flex-1 min-h-0 flex items-center justify-center p-6 overflow-y-auto"
    >
      <div class="max-w-lg w-full p-7 border border-theme-border-strong bg-theme-card text-center space-y-4 shadow-md">
        <div class="w-12 h-12 mx-auto border border-ok/40 bg-ok-bg text-ok flex items-center justify-center">
          <CheckCircle2 class="w-6 h-6" />
        </div>
        <div class="space-y-1.5">
          <h2 class="text-base sm:text-lg font-serif font-black text-theme-ink">
            当前在读讲义「{{ selectedMaterialTitle }}」已无薄弱考点
          </h2>
          <p class="text-xs font-sans text-theme-secondary leading-relaxed">
            该讲义下所有可溯源知识点均已达到 80% 以上达标线（或暂未创建薄弱考点）。
            <template v-if="weakMaterialGroups.length > 0">
              全库其余 <strong class="text-warn">{{ weakMaterialGroups.length }}</strong> 份讲义尚有 <strong class="text-warn">{{ weakPoints.length }}</strong> 项待攻坚考点。
            </template>
          </p>
        </div>

        <div class="pt-2 flex flex-wrap items-center justify-center gap-3">
          <button
            v-if="weakMaterialGroups.length > 0"
            type="button"
            @click="handleSelectWeakMaterial(weakMaterialGroups[0].materialId)"
            class="btn-dossier-primary px-4 py-2"
          >
            <span>攻坚下一本：{{ weakMaterialGroups[0].materialTitle }} ({{ weakMaterialGroups[0].count }} 项)</span>
            <ArrowRight class="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            @click="handleFullReviewCurrentMaterial"
            class="btn-dossier-secondary px-4 py-2"
          >
            <BookOpen class="w-3.5 h-3.5" />
            <span>本卷全考点复查</span>
          </button>
        </div>
      </div>
    </main>

    <!-- 主工作台：锁定当前在读讲义且仅加载低于 80% 的薄弱考点 -->
    <main v-else class="flex-1 min-h-0 flex flex-col overflow-hidden">
      <StudyQuizWorkspace
        :themeMode="themeMode"
        :weakOnly="true"
        :materialId="selectedMaterialId"
        :initialKnowledgeId="selectedKnowledgeId"
        @backToLibrary="onGoHome"
        @masteryUpdated="handleMasteryUpdated"
      />
    </main>
  </div>
</template>
