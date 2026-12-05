<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Clock, Target } from 'lucide-vue-next';
import StudyQuizWorkspace from '../components/study/StudyQuizWorkspace.vue';
import { useTheme } from '../composables/useTheme';
import { useAuth } from '../composables/useAuth';
import { sound } from '../utils/audio';
import { listWeakPoints, type MasteryDetailItem } from '../api/mastery';

const route = useRoute();
const router = useRouter();
const { themeMode } = useTheme();
const { isAuthenticated } = useAuth();

const elapsedSeconds = ref(0);
let timerInterval: ReturnType<typeof setInterval> | null = null;

const weakPoints = ref<MasteryDetailItem[]>([]);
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

async function loadWeakPointsData() {
  if (!isAuthenticated.value) {
    weakPoints.value = [];
    selectedMaterialId.value = null;
    selectedKnowledgeId.value = null;
    return;
  }
  try {
    const list = await listWeakPoints({ threshold: 80 });
    weakPoints.value = list;

    const queryMatId = Number(route.query.materialId);
    const queryKpId = Number(route.query.knowledgeId);

    if (Number.isFinite(queryMatId) && queryMatId > 0) {
      selectedMaterialId.value = queryMatId;
    } else if (!selectedMaterialId.value && list.length > 0) {
      selectedMaterialId.value = list[0].materialId;
    }

    if (Number.isFinite(queryKpId) && queryKpId > 0) {
      selectedKnowledgeId.value = queryKpId;
    } else if (selectedMaterialId.value) {
      const firstInMat = list.find((item) => item.materialId === selectedMaterialId.value);
      selectedKnowledgeId.value = firstInMat?.knowledgeId ?? null;
    }
  } catch {
    weakPoints.value = [];
  }
}

const handleSelectWeakMaterial = (matId: number) => {
  selectedMaterialId.value = matId;
  const firstInMat = weakPoints.value.find((item) => item.materialId === matId);
  selectedKnowledgeId.value = firstInMat?.knowledgeId ?? null;
  router.replace({
    path: '/practice',
    query: {
      materialId: String(matId),
      ...(selectedKnowledgeId.value ? { knowledgeId: String(selectedKnowledgeId.value) } : {}),
    },
  });
};

const handleMasteryUpdated = () => {
  void loadWeakPointsData();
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
          全库待攻坚：<strong class="text-warn font-mono">{{ weakPoints.length }}</strong> 项（&lt;80%）
        </span>

        <!-- 按含薄弱点的资料快速切换 -->
        <select
          v-if="weakMaterialGroups.length > 1"
          :value="selectedMaterialId ?? ''"
          @change="handleSelectWeakMaterial(Number(($event.target as HTMLSelectElement).value))"
          class="hidden md:inline-block ml-2 max-w-60 px-2 py-0.5 text-xs bg-theme-surface border border-theme-border text-theme-ink outline-none focus:border-theme-accent truncate"
        >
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

    <!-- 主工作台：仅加载低于 80% 的薄弱考点 -->
    <main class="flex-1 min-h-0 flex flex-col overflow-hidden">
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
