<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch, nextTick } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import * as echarts from 'echarts';
import {
  BarChart3,
  HelpCircle,
  ArrowRight,
  Target,
  Sparkles,
  BookOpen,
  CheckCircle2,
  Circle,
  Lightbulb,
  LayoutGrid,
  Award,
  ChevronRight,
  X,
  RefreshCw,
  AlertCircle,
  Lock,
  Layers,
} from 'lucide-vue-next';
import { sound } from '../../utils/audio';
import scholarCornerVignette from '../../assets/images/scholar_desk_corner_vignette.jpg';
import { useAuth } from '../../composables/useAuth';
import { useStudyContext } from '../../composables/useStudyContext';
import { type MaterialSummary } from '../../api/materials';
import {
  getMasteryOverview,
  type MasteryOverview,
  type MasteryDetailItem,
} from '../../api/mastery';

interface Props {
  themeMode?: 'dark' | 'light';
}

const props = withDefaults(defineProps<Props>(), {
  themeMode: 'dark',
});

const emit = defineEmits<{
  (e: 'startPractice'): void;
  (e: 'backToLibrary'): void;
}>();

const route = useRoute();
const router = useRouter();
const { isAuthenticated, openLogin } = useAuth();
const {
  courses,
  materials: allMaterials,
  activeCourseId: globalActiveCourseId,
  activeMaterialId: globalActiveMaterialId,
  activeMaterial: globalActiveMaterial,
  activeCourse: globalActiveCourse,
  ensureCatalog,
  setActiveMaterial,
} = useStudyContext();
const isDark = computed(() => props.themeMode === 'dark');

// 图表 DOM 引用
const barChartRef = ref<HTMLDivElement | null>(null);
const radarChartRef = ref<HTMLDivElement | null>(null);
let barChartInstance: echarts.ECharts | null = null;
let radarChartInstance: echarts.ECharts | null = null;

// 真实后端数据（默认聚焦全局「当前在读讲义」，支持三视角切换且不破坏在读状态）
type AnalyticsScopeMode = 'material' | 'course' | 'all';
const scopeMode = ref<AnalyticsScopeMode>('material');
const selectedCourseId = ref<number | null>(null);
const selectedMaterialId = ref<number | null>(null);

const overview = ref<MasteryOverview>({
  totalKnowledgeCount: 0,
  masteredCount: 0,
  weakCount: 0,
  averageMasteryScore: 0,
  passRate: 0,
  items: [],
  weakPoints: [],
});

const isLoading = ref(false);
const loadError = ref<string | null>(null);
const showPlanModal = ref(false);

const filteredMaterials = computed<MaterialSummary[]>(() => {
  if (selectedCourseId.value === null) return allMaterials.value;
  return allMaterials.value.filter((m) => m.courseId === selectedCourseId.value);
});

const averageMastery = computed(() => Number(overview.value.averageMasteryScore ?? 0).toFixed(1));
const passRateText = computed(() => Number(overview.value.passRate ?? 0).toFixed(1));

const topWeakPoints = computed(() =>
  (overview.value.weakPoints || []).slice(0, 5).map((item, idx) => ({
    ...item,
    num: idx + 1,
    accuracy: Math.round(Number(item.masteryScore ?? 0)),
    isPrimary: idx === 0,
    advice: `所属讲义「${item.materialTitle}」第 §${(item.paragraphIndex ?? 0) + 1} 段 · 当前掌握度 ${Math.round(Number(item.masteryScore ?? 0))}%`,
  }))
);

// 雷达图聚合维度（查看多份资料时按资料聚合 Top 6；查看单份资料时取知识点 Top 6）
const radarDimensions = computed<{ name: string; value: number }[]>(() => {
  const items = overview.value.items || [];
  if (items.length === 0) return [];

  const uniqueMaterials = new Set(items.map((i) => i.materialId));
  if (selectedMaterialId.value === null && uniqueMaterials.size >= 3) {
    const grouped = new Map<number, { title: string; sum: number; count: number }>();
    for (const item of items) {
      const prev = grouped.get(item.materialId);
      const score = Number(item.masteryScore ?? 0);
      if (prev) {
        prev.sum += score;
        prev.count += 1;
      } else {
        grouped.set(item.materialId, {
          title: item.materialTitle.replace(/[《》]/g, ''),
          sum: score,
          count: 1,
        });
      }
    }
    return Array.from(grouped.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 6)
      .map((g) => ({
        name: g.title.length > 8 ? `${g.title.slice(0, 8)}…` : g.title,
        value: Math.round(g.sum / g.count),
      }));
  }

  return items.slice(0, 6).map((item) => ({
    name: item.knowledgeName.length > 8 ? `${item.knowledgeName.slice(0, 8)}…` : item.knowledgeName,
    value: Math.round(Number(item.masteryScore ?? 0)),
  }));
});

const overallEvaluationText = computed(() => {
  const total = overview.value.totalKnowledgeCount;
  if (total === 0) {
    return '当前筛选范围内尚无知识点记录，请先在资料解析工坊导入讲义或切换筛选条件。';
  }
  const avg = Number(overview.value.averageMasteryScore ?? 0);
  const mastered = overview.value.masteredCount;
  const weak = overview.value.weakCount;
  const weakest = overview.value.weakPoints?.[0];
  const strongest = [...(overview.value.items || [])].sort(
    (a, b) => Number(b.masteryScore ?? 0) - Number(a.masteryScore ?? 0)
  )[0];

  if (weak === 0) {
    return `全部 ${total} 个知识点均已达到 80% 以上达标线，平均掌握度 ${avg.toFixed(1)}%，知识结构非常扎实！`;
  }
  const strongHint = strongest && Number(strongest.masteryScore) >= 80
    ? `在「${strongest.knowledgeName}」(${Math.round(Number(strongest.masteryScore))}%) 等考点表现突出，`
    : '';
  const weakHint = weakest
    ? `当前首要待突破考点为「${weakest.knowledgeName}」(${Math.round(Number(weakest.masteryScore))}%)，建议点击右侧直接进入靶向强化。`
    : '';
  return `当前共追踪 ${total} 个溯源考点，已达标 ${mastered} 项、待强化 ${weak} 项（均分 ${avg.toFixed(1)}%）。${strongHint}${weakHint}`;
});

const studySuggestions = computed(() => {
  const list: {
    id: string;
    title: string;
    status: 'completed' | 'pending';
    statusText: string;
    materialId?: number;
    knowledgeId?: number;
  }[] = [];

  if (overview.value.masteredCount > 0) {
    list.push({
      id: 'done-summary',
      title: `已攻克 ${overview.value.masteredCount} 个达标知识点（≥80%）`,
      status: 'completed',
      statusText: '已达标',
    });
  }

  for (const w of topWeakPoints.value.slice(0, 3)) {
    list.push({
      id: `weak-${w.knowledgeId}`,
      title: `针对「${w.knowledgeName}」开展原文溯源强化（当前 ${w.accuracy}%）`,
      status: 'pending',
      statusText: '待攻克',
      materialId: w.materialId,
      knowledgeId: w.knowledgeId,
    });
  }

  if (list.length === 0) {
    list.push({
      id: 'empty-hint',
      title: '前往资料库挑选一份讲义开启首次研答记分',
      status: 'pending',
      statusText: '待开始',
    });
  }

  return list;
});

const escapeHtml = (str: string) =>
  str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const readThemeToken = (varName: string, fallback: string): string => {
  if (typeof window === 'undefined') return fallback;
  const val = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  return val || fallback;
};

const initOrUpdateCharts = () => {
  const textColor = readThemeToken('--text-primary', isDark.value ? '#F5EFE6' : '#2A1F1A');
  const mutedColor = readThemeToken('--text-muted', isDark.value ? '#9E8C78' : '#7A6A5E');
  const cardBgColor = readThemeToken('--bg-card', isDark.value ? '#201812' : '#FAF6EE');
  const splitLineColor = readThemeToken(
    '--border-subtle',
    isDark.value ? 'rgba(212, 162, 68, 0.20)' : 'rgba(139, 58, 43, 0.18)'
  );
  const accentColor = readThemeToken('--color-accent', isDark.value ? '#D4A244' : '#8F2314');
  const okColor = readThemeToken('--ok', isDark.value ? '#6FCF9F' : '#2F7D5B');
  const warnColor = readThemeToken('--warn', isDark.value ? '#E6B455' : '#B7791F');
  const badColor = readThemeToken('--bad', isDark.value ? '#EF8272' : '#C0392B');

  const getBarColor = (val: number) => {
    if (val >= 80) return okColor;
    if (val >= 60) return warnColor;
    return badColor;
  };

  const items = overview.value.items || [];
  const names = items.map((i) =>
    i.knowledgeName.length > 10 ? `${i.knowledgeName.slice(0, 10)}…` : i.knowledgeName
  );
  const scores = items.map((i) => Math.round(Number(i.masteryScore ?? 0)));
  const needsZoom = items.length > 10;

  // 1. 柱状图（超过 10 个考点自动开启 dataZoom 防标签重叠）
  if (barChartRef.value) {
    if (!barChartInstance) {
      barChartInstance = echarts.init(barChartRef.value);
      barChartInstance.on('click', (params: any) => {
        const idx = Number(params.dataIndex);
        const target = overview.value.items?.[idx];
        if (target) {
          sound.playPaperRustle();
          router.push({
            path: '/study',
            query: {
              materialId: String(target.materialId),
              knowledgeId: String(target.knowledgeId),
            },
          });
        }
      });
    }

    const barOption: echarts.EChartsOption = {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: cardBgColor,
        borderColor: accentColor,
        borderWidth: 1,
        padding: [8, 12],
        textStyle: { color: textColor, fontFamily: 'serif', fontSize: 12 },
        formatter: (params: any) => {
          const item = Array.isArray(params) ? params[params.length - 1] : params;
          const idx = Number(item?.dataIndex ?? 0);
          const raw = items[idx];
          const val = Number(item?.value ?? 0);
          const status = val >= 80 ? '【已达标】' : '【待攻克】';
          const color = getBarColor(val);
          const matLine = raw ? `<div style="font-size:11px;opacity:0.75;margin-top:2px;">${escapeHtml(raw.materialTitle)} · §${(raw.paragraphIndex ?? 0) + 1}</div>` : '';
          return `<div style="font-family:serif;"><strong>${escapeHtml(raw?.knowledgeName || String(item?.name || ''))}</strong>${matLine}<div style="margin-top:4px;"><span style="font-size:12px;opacity:0.8;">掌握度：</span><strong style="color:${color}">${val}%</strong> ${status}</div><div style="font-size:11px;opacity:0.65;margin-top:2px;">点击柱条直达研习</div></div>`;
        },
      },
      grid: {
        top: '16%',
        left: '2%',
        right: '6%',
        bottom: needsZoom ? '22%' : '12%',
        containLabel: true,
      },
      dataZoom: needsZoom
        ? [
            { type: 'inside', startValue: 0, endValue: 9 },
            {
              type: 'slider',
              startValue: 0,
              endValue: 9,
              height: 18,
              bottom: 4,
              borderColor: splitLineColor,
              fillerColor: isDark.value ? 'rgba(212, 162, 68, 0.25)' : 'rgba(143, 36, 20, 0.18)',
              handleStyle: { color: accentColor },
              textStyle: { color: mutedColor, fontSize: 10 },
            },
          ]
        : [],
      xAxis: {
        type: 'category',
        data: names.length > 0 ? names : ['暂无数据'],
        axisLabel: {
          color: textColor,
          fontFamily: 'serif',
          fontSize: 11,
          interval: 0,
          rotate: names.length > 6 ? 18 : 0,
          margin: 10,
        },
        axisLine: { lineStyle: { color: splitLineColor } },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'value',
        min: 0,
        max: 100,
        interval: 25,
        axisLabel: {
          color: mutedColor,
          fontFamily: 'sans-serif',
          formatter: '{value}%',
          fontSize: 12,
        },
        splitLine: {
          lineStyle: { color: splitLineColor, type: 'dashed' },
        },
      },
      series: [
        {
          name: '及格线缺口虚线',
          type: 'bar',
          barMaxWidth: 34,
          barGap: '-100%',
          data: (scores.length > 0 ? scores : [0]).map((val) => {
            if (items.length > 0 && val < 80) {
              return {
                value: 80,
                itemStyle: {
                  color: isDark.value ? 'rgba(230, 180, 85, 0.04)' : 'rgba(183, 121, 31, 0.03)',
                  borderColor: isDark.value ? 'rgba(230, 180, 85, 0.45)' : 'rgba(183, 121, 31, 0.4)',
                  borderWidth: 1.5,
                  borderType: 'dashed',
                  borderRadius: 0,
                },
                label: {
                  show: true,
                  position: 'top',
                  formatter: () => `${val}%`,
                  color: textColor,
                  fontFamily: 'sans-serif',
                  fontSize: 11,
                  fontWeight: 'bold',
                  distance: 4,
                },
              };
            }
            return {
              value: 0,
              itemStyle: { color: 'transparent', borderColor: 'transparent' },
              label: { show: false },
            };
          }),
          tooltip: { show: false },
          silent: true,
          markLine: {
            symbol: 'none',
            data: [
              {
                yAxis: 80,
                lineStyle: { color: okColor, type: 'solid', width: 1.5 },
                label: {
                  show: true,
                  position: 'end',
                  formatter: '及格 80%',
                  color: okColor,
                  fontSize: 11,
                  fontFamily: 'serif',
                },
              },
            ],
          },
        },
        {
          name: '我的掌握率',
          type: 'bar',
          barMaxWidth: 34,
          data: (scores.length > 0 ? scores : [0]).map((val) => ({
            value: val,
            itemStyle: {
              color: getBarColor(val),
              borderRadius: 0,
            },
            label: {
              show: items.length > 0 && val >= 80,
              position: 'top',
              formatter: '{c}%',
              color: textColor,
              fontFamily: 'sans-serif',
              fontSize: 11,
              fontWeight: 'bold',
              distance: 4,
            },
          })),
        },
      ],
    };
    barChartInstance.setOption(barOption, true);
  }

  // 2. 雷达图
  if (radarChartRef.value) {
    if (!radarChartInstance) {
      radarChartInstance = echarts.init(radarChartRef.value);
    }
    const dims = radarDimensions.value;
    const safeDims =
      dims.length >= 3
        ? dims
        : [
            ...dims,
            ...Array.from({ length: Math.max(0, 3 - dims.length) }, (_, i) => ({
              name: `维度 ${dims.length + i + 1}`,
              value: 0,
            })),
          ];

    const radarOption: echarts.EChartsOption = {
      backgroundColor: 'transparent',
      tooltip: {
        backgroundColor: cardBgColor,
        borderColor: accentColor,
        borderWidth: 1,
        textStyle: { color: textColor, fontFamily: 'serif', fontSize: 12 },
      },
      radar: {
        indicator: safeDims.map((d) => ({ name: d.name, max: 100 })),
        radius: '56%',
        center: ['50%', '52%'],
        axisName: {
          color: textColor,
          fontFamily: 'serif',
          fontSize: 11,
        },
        splitArea: {
          show: true,
          areaStyle: {
            color: isDark.value
              ? ['rgba(212, 162, 68, 0.02)', 'rgba(212, 162, 68, 0.05)']
              : ['rgba(143, 36, 20, 0.02)', 'rgba(143, 36, 20, 0.04)'],
          },
        },
        axisLine: { lineStyle: { color: splitLineColor } },
        splitLine: { lineStyle: { color: splitLineColor } },
      },
      series: [
        {
          name: '知识点掌握分布',
          type: 'radar',
          data: [
            {
              value: safeDims.map((d) => d.value),
              name: '当前掌握度 (%)',
              symbol: 'circle',
              symbolSize: 4,
              lineStyle: { color: accentColor, width: 2 },
              itemStyle: { color: accentColor },
              areaStyle: {
                color: isDark.value
                  ? 'rgba(212, 162, 68, 0.22)'
                  : 'rgba(143, 36, 20, 0.16)',
              },
            },
          ],
        },
      ],
    };
    radarChartInstance.setOption(radarOption, true);
    radarChartInstance.resize();
  }
};

async function loadOverviewOnly() {
  if (!isAuthenticated.value) return;
  isLoading.value = true;
  loadError.value = null;
  try {
    overview.value = await getMasteryOverview({
      courseId: selectedCourseId.value ?? undefined,
      materialId: selectedMaterialId.value ?? undefined,
    });
    await nextTick();
    initOrUpdateCharts();
  } catch (err: any) {
    loadError.value = err?.message || '拉取掌握度统计失败，请检查后端连接。';
  } finally {
    isLoading.value = false;
  }
}

async function loadInitialAnalytics() {
  if (!isAuthenticated.value) {
    overview.value = {
      totalKnowledgeCount: 0,
      masteredCount: 0,
      weakCount: 0,
      averageMasteryScore: 0,
      passRate: 0,
      items: [],
      weakPoints: [],
    };
    await nextTick();
    initOrUpdateCharts();
    return;
  }

  isLoading.value = true;
  loadError.value = null;
  try {
    await ensureCatalog();

    const qScope = String(route.query.scope || '');
    const qCourseId = Number(route.query.courseId);
    const qMatId = Number(route.query.materialId);

    // 统一优先级：URL 显式参数 -> 全局当前在读讲义 -> 全局当前课程 -> 全库总览
    if (qScope === 'all') {
      scopeMode.value = 'all';
      selectedCourseId.value = null;
      selectedMaterialId.value = null;
    } else if (Number.isFinite(qMatId) && qMatId > 0) {
      const targetMat = allMaterials.value.find((m) => m.id === qMatId);
      scopeMode.value = 'material';
      selectedMaterialId.value = qMatId;
      selectedCourseId.value = targetMat?.courseId ?? (Number.isFinite(qCourseId) && qCourseId > 0 ? qCourseId : null);
      setActiveMaterial(qMatId, { courseId: selectedCourseId.value });
    } else if (Number.isFinite(qCourseId) && qCourseId > 0) {
      scopeMode.value = 'course';
      selectedCourseId.value = qCourseId;
      selectedMaterialId.value = null;
    } else if (globalActiveMaterialId.value && globalActiveMaterialId.value > 0) {
      scopeMode.value = 'material';
      selectedMaterialId.value = globalActiveMaterialId.value;
      selectedCourseId.value = globalActiveMaterial.value?.courseId ?? globalActiveCourseId.value;
    } else if (globalActiveCourseId.value && globalActiveCourseId.value > 0) {
      scopeMode.value = 'course';
      selectedCourseId.value = globalActiveCourseId.value;
      selectedMaterialId.value = null;
    } else {
      scopeMode.value = 'all';
      selectedCourseId.value = null;
      selectedMaterialId.value = null;
    }

    overview.value = await getMasteryOverview({
      courseId: selectedCourseId.value ?? undefined,
      materialId: selectedMaterialId.value ?? undefined,
    });
    await nextTick();
    initOrUpdateCharts();
  } catch (err: any) {
    loadError.value = err?.message || '拉取掌握度分析数据失败。';
  } finally {
    isLoading.value = false;
  }
}

const switchAnalyticsScope = (mode: AnalyticsScopeMode) => {
  sound.playPaperRustle();
  scopeMode.value = mode;
  if (mode === 'material' && globalActiveMaterialId.value) {
    selectedMaterialId.value = globalActiveMaterialId.value;
    selectedCourseId.value = globalActiveMaterial.value?.courseId ?? globalActiveCourseId.value;
  } else if (mode === 'course' && (globalActiveCourse.value?.id || globalActiveCourseId.value)) {
    selectedCourseId.value = globalActiveCourse.value?.id ?? globalActiveCourseId.value;
    selectedMaterialId.value = null;
  } else {
    // 切换全库视角仅改变看板统计范围，不清空全局「当前在读」讲义
    scopeMode.value = 'all';
    selectedCourseId.value = null;
    selectedMaterialId.value = null;
  }
  void loadOverviewOnly();
};

const handleCourseFilterChange = (val: string) => {
  selectedCourseId.value = val ? Number(val) : null;
  selectedMaterialId.value = null;
  scopeMode.value = selectedCourseId.value !== null ? 'course' : 'all';
  sound.playPaperRustle();
  void loadOverviewOnly();
};

const handleMaterialFilterChange = (val: string) => {
  const matId = val ? Number(val) : null;
  selectedMaterialId.value = matId;
  if (matId !== null) {
    const matched = allMaterials.value.find((m) => m.id === matId);
    if (matched) {
      selectedCourseId.value = matched.courseId;
    }
    scopeMode.value = 'material';
    // 主动切换某本具体讲义时，同步更新全站当前在读讲义
    setActiveMaterial(matId, { courseId: matched?.courseId ?? selectedCourseId.value });
  } else {
    scopeMode.value = selectedCourseId.value !== null ? 'course' : 'all';
  }
  sound.playPaperRustle();
  void loadOverviewOnly();
};

const handleResize = () => {
  barChartInstance?.resize();
  radarChartInstance?.resize();
};

onMounted(() => {
  void loadInitialAnalytics();
  window.addEventListener('resize', handleResize);
});

onUnmounted(() => {
  window.removeEventListener('resize', handleResize);
  barChartInstance?.dispose();
  radarChartInstance?.dispose();
  barChartInstance = null;
  radarChartInstance = null;
});

watch(isDark, async () => {
  await nextTick();
  barChartInstance?.dispose();
  radarChartInstance?.dispose();
  barChartInstance = null;
  radarChartInstance = null;
  initOrUpdateCharts();
});

watch(isAuthenticated, (authed) => {
  if (authed) void loadInitialAnalytics();
});

// 响应顶部 ActiveStudyBar 全局换书：自动切换到新讲义单卷分析视角
watch(globalActiveMaterialId, (nextMatId) => {
  if (!isAuthenticated.value || !nextMatId) return;
  if (scopeMode.value === 'material' && selectedMaterialId.value === nextMatId) return;
  const matched = allMaterials.value.find((m) => m.id === nextMatId);
  scopeMode.value = 'material';
  selectedMaterialId.value = nextMatId;
  selectedCourseId.value = matched?.courseId ?? globalActiveCourseId.value;
  void loadOverviewOnly();
});

const goPracticeWeakPoint = (point?: MasteryDetailItem | { materialId?: number; knowledgeId?: number }) => {
  sound.playStampThud();
  showPlanModal.value = false;
  if (point && point.materialId) {
    setActiveMaterial(point.materialId, { knowledgeId: point.knowledgeId ?? null });
    router.push({
      path: '/practice',
      query: {
        materialId: String(point.materialId),
        ...(point.knowledgeId ? { knowledgeId: String(point.knowledgeId) } : {}),
      },
    });
  } else if (selectedMaterialId.value) {
    setActiveMaterial(selectedMaterialId.value);
    router.push({
      path: '/practice',
      query: { materialId: String(selectedMaterialId.value) },
    });
  } else {
    router.push('/practice');
  }
};

const goStudyPoint = (point: MasteryDetailItem) => {
  sound.playPaperRustle();
  setActiveMaterial(point.materialId, { knowledgeId: point.knowledgeId });
  router.push({
    path: '/study',
    query: {
      materialId: String(point.materialId),
      knowledgeId: String(point.knowledgeId),
    },
  });
};

const openPlanModal = () => {
  sound.playPaperRustle();
  showPlanModal.value = true;
};
</script>

<template>
  <div class="w-full flex-1 flex flex-col font-serif select-none p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-4 sm:space-y-5 transition-colors duration-200">
    <!-- 未登录提示横条 -->
    <div
      v-if="!isAuthenticated"
      class="w-full rounded-none border border-theme-accent/50 bg-theme-card p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs"
    >
      <div class="flex items-center gap-3 text-left">
        <div class="w-9 h-9 rounded-none border border-theme-accent/40 bg-theme-accent/12 text-theme-accent flex items-center justify-center shrink-0">
          <Lock class="w-4 h-4" />
        </div>
        <div>
          <h3 class="text-xs sm:text-sm font-serif font-bold text-theme-ink">
            请先登录以查看后端实时掌握度统计看板
          </h3>
          <p class="text-xs font-sans text-theme-secondary mt-0.5">
            登录后自动聚合所有课程与讲义的掌握度分布、达标率与薄弱点清单。
          </p>
        </div>
      </div>
      <button type="button" @click="openLogin()" class="btn-dossier-primary px-4 py-2 shrink-0">
        <span>立即核验登录</span>
        <ArrowRight class="w-3.5 h-3.5" />
      </button>
    </div>

    <!-- 错误提示条 -->
    <div
      v-if="loadError"
      class="w-full rounded-none border border-bad/40 bg-bad-bg/40 p-3 flex items-center justify-between text-xs text-bad"
    >
      <span class="flex items-center gap-2">
        <AlertCircle class="w-4 h-4 shrink-0" />
        <span>{{ loadError }}</span>
      </span>
      <button
        type="button"
        @click="loadOverviewOnly()"
        class="px-2.5 py-1 border border-bad/40 bg-theme-card text-theme-ink cursor-pointer"
      >
        重试
      </button>
    </div>

    <!-- 1. 页面标题栏 + 真实课程/资料动态筛选器 -->
    <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div class="relative flex-1 min-h-[72px] rounded-none border border-theme-border/80 bg-theme-card px-5 py-3 flex items-center justify-between shadow-xs overflow-hidden">
        <div class="flex items-center gap-3 relative z-10 min-w-0">
          <div class="w-10 h-10 rounded-none bg-theme-accent text-theme-on-accent flex items-center justify-center shrink-0 shadow-xs">
            <BarChart3 class="w-5 h-5" />
          </div>

          <div class="min-w-0 text-left">
            <h1 class="text-base sm:text-lg font-serif font-black tracking-tight text-text-1 truncate">
              掌握度分析看板
            </h1>
            <p class="text-xs font-sans text-text-2 truncate">
              实时查询 MySQL 知识点掌握明细，精准定位低于 80% 达标线的薄弱考点
            </p>
          </div>
        </div>

        <div
          class="absolute right-0 top-0 bottom-0 w-64 pointer-events-none opacity-20 dark:opacity-10 mix-blend-multiply dark:mix-blend-screen bg-no-repeat bg-right bg-cover"
          :style="{
            backgroundImage: `url(${scholarCornerVignette})`,
            maskImage: 'linear-gradient(to right, transparent, black 30%)',
            WebkitMaskImage: 'linear-gradient(to right, transparent, black 30%)'
          }"
        />
      </div>

      <!-- 三视角一键切换 + 真实课程/资料动态筛选器 -->
      <div class="flex flex-wrap items-center gap-2 shrink-0">
        <!-- 三视角分段按钮（默认聚焦当前在读讲义，切全库不破坏全局在读） -->
        <div
          v-if="isAuthenticated"
          class="inline-flex h-10 border border-theme-border/80 bg-theme-surface p-0.5 text-xs font-serif shrink-0"
        >
          <button
            type="button"
            :disabled="!globalActiveMaterialId"
            @click="switchAnalyticsScope('material')"
            class="px-2.5 h-full transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            :class="scopeMode === 'material' ? 'bg-theme-accent text-theme-on-accent font-bold' : 'text-text-2 hover:text-text-1'"
            title="聚焦全局当前在读讲义的掌握度"
          >
            当前在读讲义
          </button>
          <button
            type="button"
            :disabled="!globalActiveCourse && !globalActiveCourseId"
            @click="switchAnalyticsScope('course')"
            class="px-2.5 h-full transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            :class="scopeMode === 'course' ? 'bg-theme-accent text-theme-on-accent font-bold' : 'text-text-2 hover:text-text-1'"
            title="汇总当前课程下全部讲义的掌握度"
          >
            当前课程
          </button>
          <button
            type="button"
            @click="switchAnalyticsScope('all')"
            class="px-2.5 h-full transition-colors cursor-pointer"
            :class="scopeMode === 'all' ? 'bg-theme-accent text-theme-on-accent font-bold' : 'text-text-2 hover:text-text-1'"
            title="查看全库所有课程与讲义总览（不改变当前在读讲义）"
          >
            全库总览
          </button>
        </div>

        <select
          :value="selectedCourseId ?? ''"
          @change="handleCourseFilterChange(($event.target as HTMLSelectElement).value)"
          class="h-10 px-3 rounded-none border border-theme-border/80 bg-theme-card text-xs font-serif text-text-1 outline-none focus:border-brand max-w-44"
        >
          <option value="" class="bg-theme-card text-text-1">全部课程 ({{ courses.length }})</option>
          <option v-for="c in courses" :key="c.id" :value="c.id" class="bg-theme-card text-text-1">
            {{ c.name }}
          </option>
        </select>

        <select
          :value="selectedMaterialId ?? ''"
          @change="handleMaterialFilterChange(($event.target as HTMLSelectElement).value)"
          class="h-10 px-3 rounded-none border border-theme-border/80 bg-theme-card text-xs font-serif text-text-1 outline-none focus:border-brand max-w-56"
        >
          <option value="" class="bg-theme-card text-text-1">全部讲义 ({{ filteredMaterials.length }})</option>
          <option v-for="m in filteredMaterials" :key="m.id" :value="m.id" class="bg-theme-card text-text-1">
            {{ m.title }} ({{ m.knowledgeCount }} 考点)
          </option>
        </select>

        <button
          type="button"
          :disabled="isLoading"
          @click="loadOverviewOnly()"
          class="h-10 px-3 rounded-none border border-theme-border/80 bg-theme-card hover:bg-theme-card-subtle text-xs font-serif text-text-1 flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors disabled:opacity-50"
          title="重新统计"
        >
          <RefreshCw class="w-3.5 h-3.5 text-brand" :class="{ 'animate-spin': isLoading }" />
          <span class="hidden sm:inline">刷新</span>
        </button>
      </div>
    </div>

    <!-- 2. 顶部 4 大真实核心指标卡 -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4 lg:gap-5">
      <!-- 卡片 1：总体掌握率 -->
      <div class="p-4 rounded-none border border-theme-border/80 bg-theme-card shadow-xs flex flex-col justify-between h-28 relative overflow-hidden group text-left">
        <div class="flex items-center justify-between text-xs text-text-2 font-sans">
          <span class="flex items-center gap-1.5 font-serif font-bold text-text-1">
            <LayoutGrid class="w-3.5 h-3.5 text-brand" />
            <span>总体平均掌握度</span>
          </span>
          <HelpCircle class="w-3.5 h-3.5 opacity-60 cursor-help" title="当前筛选范围内所有知识点掌握度算术均值" />
        </div>

        <div class="flex items-baseline gap-2">
          <span class="text-2xl sm:text-3xl font-serif font-black tracking-tight text-text-1">
            {{ averageMastery }}%
          </span>
        </div>

        <div class="text-xs text-text-3 font-sans truncate">
          覆盖 {{ overview.totalKnowledgeCount }} 个溯源知识点
        </div>
      </div>

      <!-- 卡片 2：已掌握考点 -->
      <div class="p-4 rounded-none border border-theme-border/80 bg-theme-card shadow-xs flex flex-col justify-between h-28 relative overflow-hidden group text-left">
        <div class="flex items-center justify-between text-xs text-text-2 font-sans">
          <span class="flex items-center gap-1.5 font-serif font-bold text-text-1">
            <BookOpen class="w-3.5 h-3.5 text-brand" />
            <span>已达标考点</span>
          </span>
          <HelpCircle class="w-3.5 h-3.5 opacity-60 cursor-help" title="掌握度达到 80% 及格线的知识点数" />
        </div>

        <div class="flex items-baseline gap-2">
          <span class="text-2xl sm:text-3xl font-serif font-black tracking-tight text-text-1">
            {{ overview.masteredCount }} / {{ overview.totalKnowledgeCount }}
          </span>
          <span class="text-xs font-sans text-ok font-bold">
            达标率 {{ passRateText }}%
          </span>
        </div>

        <div class="h-1.5 w-full bg-theme-border/30 rounded-none overflow-hidden">
          <div
            class="h-full bg-ok transition-all duration-500 rounded-none"
            :style="{ width: `${Number(overview.passRate ?? 0)}%` }"
          />
        </div>
      </div>

      <!-- 卡片 3：待攻克薄弱点 -->
      <div class="p-4 rounded-none border border-theme-border/80 bg-theme-card shadow-xs flex flex-col justify-between h-28 relative overflow-hidden group text-left">
        <div class="flex items-center justify-between text-xs text-text-2 font-sans">
          <span class="flex items-center gap-1.5 font-serif font-bold text-text-1">
            <Target class="w-3.5 h-3.5 text-warn" />
            <span>薄弱待攻克</span>
          </span>
          <HelpCircle class="w-3.5 h-3.5 opacity-60 cursor-help" title="当前掌握度低于 80% 的薄弱知识点数量" />
        </div>

        <div class="flex items-baseline gap-2">
          <span class="text-2xl sm:text-3xl font-serif font-black tracking-tight text-warn">
            {{ overview.weakCount }}
          </span>
          <span class="text-xs font-sans text-text-2">项 (&lt;80%)</span>
        </div>

        <div class="text-xs text-text-3 font-sans truncate">
          点击右侧薄弱点即可专项强化
        </div>
      </div>

      <!-- 卡片 4：资料与课程规模 -->
      <div class="p-4 rounded-none border border-theme-border/80 bg-theme-card shadow-xs flex flex-col justify-between h-28 relative overflow-hidden group text-left">
        <div class="flex items-center justify-between text-xs text-text-2 font-sans">
          <span class="flex items-center gap-1.5 font-serif font-bold text-text-1">
            <Layers class="w-3.5 h-3.5 text-brand" />
            <span>纳入分析讲义</span>
          </span>
          <HelpCircle class="w-3.5 h-3.5 opacity-60 cursor-help" title="当前课程筛选下的已入库学习资料数" />
        </div>

        <div class="flex items-baseline gap-2">
          <span class="text-2xl sm:text-3xl font-serif font-black tracking-tight text-text-1">
            {{ selectedMaterialId ? 1 : filteredMaterials.length }}
          </span>
          <span class="text-xs font-sans text-text-2">份资料</span>
        </div>

        <div class="text-xs text-text-3 font-sans truncate">
          共归属 {{ courses.length }} 门课程体系
        </div>
      </div>
    </div>

    <!-- 3. 中部核心区：7:5 栅格 (柱状图 + 薄弱点分析) -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
      <!-- 左侧 7 列：考点掌握情况柱状图 -->
      <div class="lg:col-span-7 p-4 sm:p-5 rounded-none border border-theme-border/80 bg-theme-card shadow-xs flex flex-col justify-between">
        <div>
          <div class="flex items-center justify-between flex-wrap gap-2 pb-2.5 border-b border-theme-border/50">
            <h2 class="font-serif font-bold text-xs sm:text-sm text-text-1 tracking-wide flex items-center gap-1.5">
              <BarChart3 class="w-4 h-4 text-brand" />
              <span>考点掌握情况分布</span>
              <span v-if="overview.items.length > 10" class="text-[11px] font-sans text-text-3 font-normal">
                (支持下方滚动条横向拖动查看全部 {{ overview.items.length }} 项)
              </span>
            </h2>

            <div class="flex items-center gap-3 text-xs font-sans">
              <span class="flex items-center gap-1.5 text-text-1 font-medium">
                <span class="inline-block w-2.5 h-2.5 rounded-none bg-ok" />
                <span>达标 (≥80%)</span>
              </span>
              <span class="flex items-center gap-1.5 text-text-2 font-medium">
                <span class="inline-block w-2.5 h-2.5 rounded-none bg-warn" />
                <span>巩固中</span>
              </span>
              <span class="flex items-center gap-1.5 text-text-2 font-medium">
                <span class="inline-block w-2.5 h-2.5 rounded-none bg-bad" />
                <span>薄弱 (&lt;60%)</span>
              </span>
            </div>
          </div>

          <div ref="barChartRef" class="w-full h-72 sm:h-80 mt-2" />
        </div>
      </div>

      <!-- 右侧 5 列：薄弱点分析（真实 Top 5，点击直达专项强化） -->
      <div class="lg:col-span-5 p-4 sm:p-5 rounded-none border border-theme-border/80 bg-theme-card shadow-xs flex flex-col justify-between text-left">
        <div>
          <div class="flex items-center justify-between pb-2.5 border-b border-theme-border/50">
            <h2 class="font-serif font-bold text-xs sm:text-sm text-text-1 tracking-wide flex items-center gap-1.5">
              <Lightbulb class="w-4 h-4 text-brand" />
              <span>薄弱点优先攻坚清单</span>
            </h2>

            <button
              type="button"
              @click="openPlanModal"
              class="text-xs font-sans text-text-2 hover:text-brand flex items-center gap-0.5 cursor-pointer transition-colors"
            >
              <span>共 {{ overview.weakCount }} 处待攻克</span>
              <ChevronRight class="w-3 h-3" />
            </button>
          </div>

          <div v-if="topWeakPoints.length > 0" class="divide-y divide-theme-border/40 mt-1">
            <div
              v-for="point in topWeakPoints"
              :key="point.knowledgeId"
              class="py-3 space-y-2"
            >
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2 min-w-0">
                  <span
                    class="w-4 h-4 rounded-none flex items-center justify-center text-xs font-mono font-bold shrink-0"
                    :class="point.isPrimary ? 'bg-theme-accent text-theme-on-accent' : 'border border-theme-border/80 text-text-3'"
                  >
                    {{ point.num }}
                  </span>

                  <span
                    @click="goStudyPoint(point)"
                    class="font-serif font-bold text-xs sm:text-sm text-text-1 hover:text-brand truncate cursor-pointer"
                    :title="`点击定位原文：${point.knowledgeName}`"
                  >
                    {{ point.knowledgeName }}
                  </span>
                </div>

                <button
                  type="button"
                  @click="goPracticeWeakPoint(point)"
                  class="px-3 py-1 shrink-0"
                  :class="point.isPrimary ? 'btn-dossier-primary' : 'btn-dossier-secondary'"
                >
                  开始复习
                </button>
              </div>

              <p class="text-xs font-sans text-text-2 leading-relaxed truncate">
                {{ point.advice }}
              </p>

              <div class="h-1.5 w-full bg-theme-border/30 rounded-none overflow-hidden">
                <div
                  class="h-full rounded-none transition-all duration-300"
                  :class="point.accuracy >= 80 ? 'bg-ok' : point.accuracy >= 60 ? 'bg-warn' : 'bg-bad'"
                  :style="{ width: `${Math.max(4, point.accuracy)}%` }"
                />
              </div>
            </div>
          </div>

          <div v-else class="py-12 text-center space-y-2 text-xs text-theme-muted">
            <CheckCircle2 class="w-8 h-8 mx-auto text-ok" />
            <p class="font-bold text-theme-ink">当前范围内无薄弱考点！</p>
            <p class="font-sans">所有纳入统计的知识点均已达到 80% 以上掌握度。</p>
          </div>
        </div>
      </div>
    </div>

    <!-- 4. 底部区：7:5 栅格 (动态能力雷达图 + 学习建议清单) -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
      <div class="lg:col-span-7 p-4 sm:p-5 rounded-none border border-theme-border/80 bg-theme-card shadow-xs flex flex-col justify-between">
        <div class="pb-2.5 border-b border-theme-border/50 text-left flex items-center justify-between">
          <h2 class="font-serif font-bold text-xs sm:text-sm text-text-1 tracking-wide flex items-center gap-1.5">
            <Target class="w-4 h-4 text-brand" />
            <span>{{ selectedMaterialId ? '单卷考点能力雷达图' : '多讲义综合掌握雷达图' }}</span>
          </h2>
          <span class="text-[11px] font-sans text-text-3">动态聚合 Top 6 维度</span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center mt-2 flex-1">
          <div class="sm:col-span-7 w-full h-[220px] flex items-center justify-center">
            <div ref="radarChartRef" class="w-full h-full" />
          </div>

          <div class="sm:col-span-5 p-3.5 rounded-none border border-theme-border/60 bg-theme-surface/70 space-y-1.5 text-left">
            <div class="flex items-center gap-1.5 text-xs font-serif font-bold text-brand">
              <Award class="w-4 h-4" />
              <span>动态综合评估</span>
            </div>
            <p class="text-xs font-sans text-text-2 leading-relaxed text-justify">
              {{ overallEvaluationText }}
            </p>
          </div>
        </div>
      </div>

      <div class="lg:col-span-5 p-4 sm:p-5 rounded-none border border-theme-border/80 bg-theme-card shadow-xs flex flex-col justify-between text-left">
        <div>
          <div class="flex items-center justify-between pb-2.5 border-b border-theme-border/50">
            <h2 class="font-serif font-bold text-xs sm:text-sm text-text-1 tracking-wide flex items-center gap-1.5">
              <BookOpen class="w-4 h-4 text-brand" />
              <span>动态学习建议</span>
            </h2>

            <button
              type="button"
              @click="openPlanModal"
              class="text-xs font-sans text-text-2 hover:text-brand flex items-center gap-0.5 cursor-pointer transition-colors"
            >
              <span>查看计划</span>
              <ChevronRight class="w-3 h-3" />
            </button>
          </div>

          <div class="divide-y divide-theme-border/40 mt-1">
            <div
              v-for="sug in studySuggestions"
              :key="sug.id"
              @click="sug.materialId && goPracticeWeakPoint(sug)"
              class="py-2.5 flex items-center justify-between gap-3 text-xs"
              :class="{ 'cursor-pointer hover:bg-theme-surface/60': Boolean(sug.materialId) }"
            >
              <div class="flex items-center gap-2 min-w-0">
                <CheckCircle2
                  v-if="sug.status === 'completed'"
                  class="w-4 h-4 shrink-0 text-ok fill-ok/10"
                />
                <Circle v-else class="w-4 h-4 shrink-0 text-text-3" />
                <span
                  class="font-serif font-medium truncate text-text-1"
                  :class="{ 'opacity-70': sug.status === 'completed' }"
                >
                  {{ sug.title }}
                </span>
              </div>

              <span
                class="px-2 py-0.5 rounded-none text-xs font-serif font-bold shrink-0"
                :class="[
                  sug.status === 'completed'
                    ? 'border border-ok/30 bg-ok-bg text-ok'
                    : 'border border-theme-border/60 bg-theme-surface text-text-3'
                ]"
              >
                {{ sug.statusText }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 5. 专属复习计划弹窗 -->
    <div
      v-if="showPlanModal"
      class="dossier-modal-backdrop"
      @click.self="showPlanModal = false"
    >
      <div class="dossier-modal-dialog max-w-md p-6 space-y-4">
        <div class="flex items-center justify-between pb-3 border-b border-theme-border/60">
          <div class="flex items-center gap-2 text-brand font-bold text-sm">
            <Sparkles class="w-4 h-4" />
            <span>薄弱考点专属强化试炼</span>
          </div>
          <button
            type="button"
            @click="showPlanModal = false"
            class="p-1 text-text-3 hover:text-text-1 cursor-pointer"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <p class="text-xs text-text-2 font-sans leading-relaxed text-left">
          系统已根据后端真实掌握度明细，在当前范围内聚合出 <strong>{{ overview.weakCount }}</strong> 处低于 80% 达标线的薄弱知识点。点击下方按钮将立即进入对应讲义的专项强化模式。
        </p>

        <div class="p-3 rounded-none border border-theme-border/80 bg-theme-surface space-y-2 text-xs text-left">
          <div class="flex items-center justify-between font-serif font-bold text-text-1">
            <span>优先突破考点 (Top 5)</span>
            <span class="text-brand font-mono">{{ overview.weakCount }} 项待攻坚</span>
          </div>
          <div class="flex flex-wrap gap-1.5">
            <span
              v-for="p in topWeakPoints"
              :key="p.knowledgeId"
              class="px-2 py-0.5 rounded-none border border-theme-border text-xs bg-theme-card text-text-2"
            >
              {{ p.knowledgeName }} ({{ p.accuracy }}%)
            </span>
          </div>
        </div>

        <div class="pt-2 flex items-center justify-end gap-3">
          <button
            type="button"
            @click="showPlanModal = false"
            class="btn-dossier-secondary px-3.5 py-1.5"
          >
            稍后复习
          </button>
          <button
            type="button"
            @click="goPracticeWeakPoint(topWeakPoints[0])"
            class="btn-dossier-primary px-4 py-2"
          >
            <span>立即进入靶向试炼</span>
            <ArrowRight class="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
@reference "../../index.css";
</style>
