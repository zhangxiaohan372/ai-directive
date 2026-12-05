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
  ChevronLeft,
  X,
  RefreshCw,
  AlertCircle,
  Lock,
  Layers,
} from 'lucide-vue-next';
import { sound } from '../../utils/audio';
import scholarCornerVignette from '../../assets/images/scholar_desk_corner_vignette.jpg';
import { useAuth } from '../../composables/useAuth';
import {
  useStudyContext,
  formatChapterTitle,
  formatChapterNo,
} from '../../composables/useStudyContext';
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
  books,
  materials: allMaterials,
  activeBook,
  activeBookId: globalActiveBookId,
  activeChapterId: globalActiveChapterId,
  activeChapter: globalActiveChapter,
  ensureCatalog,
  setActiveBook,
  setActiveChapter,
} = useStudyContext();
const isDark = computed(() => props.themeMode === 'dark');

// 图表 DOM 引用
const barChartRef = ref<HTMLDivElement | null>(null);
const radarChartRef = ref<HTMLDivElement | null>(null);
let barChartInstance: echarts.ECharts | null = null;
let radarChartInstance: echarts.ECharts | null = null;

// 默认进入「整本书分析（book）」视角：按章节聚合柱状图，点击柱条可下钻单章明细
type AnalyticsScopeMode = 'book' | 'chapter' | 'all';
const scopeMode = ref<AnalyticsScopeMode>('book');
const selectedBookId = ref<number | null>(null);
const selectedChapterId = ref<number | null>(null);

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

const currentScopedBook = computed(() => {
  if (selectedBookId.value === null) return null;
  return books.value.find((b) => b.id === selectedBookId.value) || null;
});

const chaptersInSelectedBook = computed<MaterialSummary[]>(() => {
  if (currentScopedBook.value) return currentScopedBook.value.chapters;
  return [...allMaterials.value].sort((a, b) => a.id - b.id);
});

const currentScopedChapter = computed<MaterialSummary | null>(() => {
  if (selectedChapterId.value === null) return null;
  return allMaterials.value.find((m) => m.id === selectedChapterId.value) || null;
});

const averageMastery = computed(() => Number(overview.value.averageMasteryScore ?? 0).toFixed(1));
const passRateText = computed(() => Number(overview.value.passRate ?? 0).toFixed(1));

// 是否按「章节」聚合展示柱状图（整本书 / 全库视角下按章聚合，避免 221 个考点挤在一起）
const isChapterAggregatedView = computed(() => scopeMode.value !== 'chapter');

interface ChapterBarRow {
  materialId: number;
  chapterNo: string;
  shortTitle: string;
  fullTitle: string;
  avgScore: number;
  masteredCount: number;
  totalCount: number;
}

const chapterBarRows = computed<ChapterBarRow[]>(() => {
  const items = overview.value.items || [];
  if (items.length === 0) return [];

  const statsMap = new Map<
    number,
    { sum: number; total: number; mastered: number; rawTitle: string }
  >();
  for (const item of items) {
    const score = Number(item.masteryScore ?? 0);
    const prev = statsMap.get(item.materialId);
    if (prev) {
      prev.sum += score;
      prev.total += 1;
      if (score >= 80) prev.mastered += 1;
    } else {
      statsMap.set(item.materialId, {
        sum: score,
        total: 1,
        mastered: score >= 80 ? 1 : 0,
        rawTitle: item.materialTitle,
      });
    }
  }

  // 按当前书的自然章节顺序排列
  const rows: ChapterBarRow[] = [];
  chaptersInSelectedBook.value.forEach((ch, idx) => {
    const stat = statsMap.get(ch.id);
    if (stat) {
      const clean = formatChapterTitle(ch.title);
      rows.push({
        materialId: ch.id,
        chapterNo: formatChapterNo(idx),
        shortTitle: clean.length > 9 ? `${clean.slice(0, 9)}…` : clean,
        fullTitle: clean,
        avgScore: Math.round(stat.sum / stat.total),
        masteredCount: stat.mastered,
        totalCount: stat.total,
      });
      statsMap.delete(ch.id);
    }
  });

  // 补充剩余章节（全库模式）
  let extraIdx = rows.length;
  for (const [matId, stat] of statsMap.entries()) {
    const clean = formatChapterTitle(stat.rawTitle);
    rows.push({
      materialId: matId,
      chapterNo: formatChapterNo(extraIdx++),
      shortTitle: clean.length > 9 ? `${clean.slice(0, 9)}…` : clean,
      fullTitle: clean,
      avgScore: Math.round(stat.sum / stat.total),
      masteredCount: stat.mastered,
      totalCount: stat.total,
    });
  }

  return rows;
});

const topWeakPoints = computed(() =>
  (overview.value.weakPoints || []).slice(0, 5).map((item, idx) => ({
    ...item,
    num: idx + 1,
    accuracy: Math.round(Number(item.masteryScore ?? 0)),
    isPrimary: idx === 0,
    advice: `章节「${formatChapterTitle(item.materialTitle)}」第 §${(item.paragraphIndex ?? 0) + 1} 段 · 当前掌握度 ${Math.round(Number(item.masteryScore ?? 0))}%`,
  }))
);

// 雷达图聚合维度（整书视角：Top 6 核心章节；单章视角：本章 Top 6 考点）
const radarDimensions = computed<{ name: string; value: number }[]>(() => {
  if (isChapterAggregatedView.value && chapterBarRows.value.length >= 3) {
    return [...chapterBarRows.value]
      .sort((a, b) => b.totalCount - a.totalCount)
      .slice(0, 6)
      .map((r) => ({
        name: r.fullTitle.length > 8 ? `${r.fullTitle.slice(0, 8)}…` : r.fullTitle,
        value: r.avgScore,
      }));
  }

  const items = overview.value.items || [];
  return items.slice(0, 6).map((item) => ({
    name: item.knowledgeName.length > 8 ? `${item.knowledgeName.slice(0, 8)}…` : item.knowledgeName,
    value: Math.round(Number(item.masteryScore ?? 0)),
  }));
});

const overallEvaluationText = computed(() => {
  const total = overview.value.totalKnowledgeCount;
  if (total === 0) {
    if (currentScopedBook.value && currentScopedBook.value.chapterCount === 0) {
      return `《${currentScopedBook.value.title}》尚未录入讲义章节，请前往资料解析工坊导入首章后即可自动生成整书分析报告。`;
    }
    return '当前筛选范围内尚无知识点记录，请切换书籍或先在解析工坊导入章节。';
  }
  const avg = Number(overview.value.averageMasteryScore ?? 0);
  const mastered = overview.value.masteredCount;
  const weak = overview.value.weakCount;
  const weakest = overview.value.weakPoints?.[0];
  const scopeLabel =
    scopeMode.value === 'chapter' && currentScopedChapter.value
      ? `本章「${formatChapterTitle(currentScopedChapter.value.title)}」`
      : currentScopedBook.value
        ? `《${currentScopedBook.value.title}》全书`
        : '全库藏书';

  if (weak === 0) {
    return `${scopeLabel}全部 ${total} 个考点均已达到 80% 以上达标线，平均掌握度 ${avg.toFixed(1)}%，知识结构非常扎实！`;
  }
  const weakHint = weakest
    ? `当前首要待突破考点为「${weakest.knowledgeName}」(${Math.round(Number(weakest.masteryScore))}%)，可点击柱状图章节下钻或从右侧直达强化。`
    : '';
  return `${scopeLabel}共追踪 ${total} 个溯源考点，已达标 ${mastered} 项、待强化 ${weak} 项（均分 ${avg.toFixed(1)}%）。${weakHint}`;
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
      title: `攻克「${w.knowledgeName}」（${formatChapterTitle(w.materialTitle)} · ${w.accuracy}%）`,
      status: 'pending',
      statusText: '待攻克',
      materialId: w.materialId,
      knowledgeId: w.knowledgeId,
    });
  }

  if (list.length === 0) {
    list.push({
      id: 'empty-hint',
      title: '前往解析工坊导入首章讲义，开启整书掌握度追踪',
      status: 'pending',
      statusText: '待开始',
    });
  }

  return list;
});

const readThemeToken = (varName: string, fallback: string): string => {
  if (typeof window === 'undefined') return fallback;
  const val = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  return val || fallback;
};

const drillDownToChapter = (materialId: number) => {
  sound.playPaperRustle();
  scopeMode.value = 'chapter';
  selectedChapterId.value = materialId;
  setActiveChapter(materialId);
  void loadOverviewOnly();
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

  const aggregated = isChapterAggregatedView.value;
  const chRows = chapterBarRows.value;
  const kpItems = overview.value.items || [];

  const names = aggregated
    ? chRows.map((r) => `${r.chapterNo} ${r.shortTitle}`)
    : kpItems.map((i) =>
        i.knowledgeName.length > 10 ? `${i.knowledgeName.slice(0, 10)}…` : i.knowledgeName
      );
  const scores = aggregated
    ? chRows.map((r) => r.avgScore)
    : kpItems.map((i) => Math.round(Number(i.masteryScore ?? 0)));
  const dataCount = aggregated ? chRows.length : kpItems.length;
  const needsZoom = dataCount > 10;

  // 1. 柱状图（整书视角按章聚合，点击章节柱条下钻单章；单章视角按考点展示，点击直达原文）
  if (barChartRef.value) {
    if (!barChartInstance) {
      barChartInstance = echarts.init(barChartRef.value);
      barChartInstance.on('click', (params: any) => {
        const idx = Number(params.dataIndex);
        if (isChapterAggregatedView.value) {
          const targetChapter = chapterBarRows.value[idx];
          if (targetChapter) {
            drillDownToChapter(targetChapter.materialId);
          }
        } else {
          const targetKp = overview.value.items?.[idx];
          if (targetKp) {
            sound.playPaperRustle();
            setActiveChapter(targetKp.materialId, { knowledgeId: targetKp.knowledgeId });
            router.push({
              path: '/study',
              query: {
                materialId: String(targetKp.materialId),
                knowledgeId: String(targetKp.knowledgeId),
              },
            });
          }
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
          const val = Number(item?.value ?? 0);
          const color = getBarColor(val);

          if (aggregated) {
            const row = chRows[idx];
            if (!row) return '';
            return `<div style="font-family:serif;"><strong>第 ${row.chapterNo} 章 · ${row.fullTitle}</strong><div style="font-size:11px;opacity:0.8;margin-top:3px;">达标考点：${row.masteredCount} / ${row.totalCount}</div><div style="margin-top:3px;">章节平均掌握：<strong style="color:${color}">${row.avgScore}%</strong></div><div style="font-size:11px;opacity:0.7;margin-top:3px;">点击柱条下钻查看本章细粒度考点</div></div>`;
          }

          const raw = kpItems[idx];
          const status = val >= 80 ? '【已达标】' : '【待攻克】';
          const matLine = raw
            ? `<div style="font-size:11px;opacity:0.75;margin-top:2px;">${formatChapterTitle(raw.materialTitle)} · §${(raw.paragraphIndex ?? 0) + 1}</div>`
            : '';
          return `<div style="font-family:serif;"><strong>${raw?.knowledgeName || item?.name}</strong>${matLine}<div style="margin-top:4px;">掌握度：<strong style="color:${color}">${val}%</strong> ${status}</div><div style="font-size:11px;opacity:0.65;margin-top:2px;">点击柱条直达原文研习</div></div>`;
        },
      },
      grid: {
        top: '16%',
        left: '2%',
        right: '6%',
        bottom: needsZoom ? '24%' : '14%',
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
          rotate: names.length > 5 ? 20 : 0,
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
            if (dataCount > 0 && val < 80) {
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
          name: aggregated ? '章节掌握度' : '考点掌握度',
          type: 'bar',
          barMaxWidth: 34,
          data: (scores.length > 0 ? scores : [0]).map((val) => ({
            value: val,
            itemStyle: {
              color: getBarColor(val),
              borderRadius: 0,
            },
            label: {
              show: dataCount > 0 && val >= 80,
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
          name: '掌握分布',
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
  }
};

async function loadOverviewOnly() {
  if (!isAuthenticated.value) return;
  isLoading.value = true;
  loadError.value = null;
  try {
    overview.value = await getMasteryOverview({
      courseId: selectedBookId.value ?? undefined,
      materialId: scopeMode.value === 'chapter' ? (selectedChapterId.value ?? undefined) : undefined,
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

    // 优先级：显式 URL 参数 -> 全局当前在读书籍（整书按章聚合视角） -> 全库总览
    if (qScope === 'all') {
      scopeMode.value = 'all';
      selectedBookId.value = null;
      selectedChapterId.value = null;
    } else if (Number.isFinite(qMatId) && qMatId > 0) {
      const targetMat = allMaterials.value.find((m) => m.id === qMatId);
      scopeMode.value = 'chapter';
      selectedChapterId.value = qMatId;
      selectedBookId.value = targetMat?.courseId ?? globalActiveBookId.value;
      setActiveChapter(qMatId, { courseId: selectedBookId.value });
    } else if (Number.isFinite(qCourseId) && qCourseId > 0) {
      scopeMode.value = 'book';
      selectedBookId.value = qCourseId;
      selectedChapterId.value = null;
      setActiveBook(qCourseId);
    } else if (globalActiveBookId.value && globalActiveBookId.value > 0) {
      scopeMode.value = 'book';
      selectedBookId.value = globalActiveBookId.value;
      selectedChapterId.value = null;
    } else {
      scopeMode.value = 'all';
      selectedBookId.value = null;
      selectedChapterId.value = null;
    }

    overview.value = await getMasteryOverview({
      courseId: selectedBookId.value ?? undefined,
      materialId: scopeMode.value === 'chapter' ? (selectedChapterId.value ?? undefined) : undefined,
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
  if (mode === 'book' && (activeBook.value?.id || globalActiveBookId.value)) {
    selectedBookId.value = activeBook.value?.id ?? globalActiveBookId.value;
    selectedChapterId.value = null;
  } else if (mode === 'chapter' && globalActiveChapterId.value) {
    selectedChapterId.value = globalActiveChapterId.value;
    selectedBookId.value = globalActiveChapter.value?.courseId ?? globalActiveBookId.value;
  } else {
    scopeMode.value = 'all';
    selectedBookId.value = null;
    selectedChapterId.value = null;
  }
  void loadOverviewOnly();
};

const handleBookFilterChange = (val: string) => {
  const bookId = val ? Number(val) : null;
  selectedBookId.value = bookId;
  selectedChapterId.value = null;
  if (bookId !== null) {
    scopeMode.value = 'book';
    setActiveBook(bookId);
  } else {
    scopeMode.value = 'all';
  }
  sound.playPaperRustle();
  void loadOverviewOnly();
};

const handleChapterFilterChange = (val: string) => {
  const chapterId = val ? Number(val) : null;
  selectedChapterId.value = chapterId;
  if (chapterId !== null) {
    const matched = allMaterials.value.find((m) => m.id === chapterId);
    if (matched) selectedBookId.value = matched.courseId;
    scopeMode.value = 'chapter';
    setActiveChapter(chapterId, { courseId: matched?.courseId ?? selectedBookId.value });
  } else {
    scopeMode.value = selectedBookId.value !== null ? 'book' : 'all';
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

// 响应顶部 ActiveStudyBar 换书：立即切为新书的整书分析视角
watch(globalActiveBookId, (nextBookId) => {
  if (!isAuthenticated.value || !nextBookId) return;
  if (scopeMode.value === 'book' && selectedBookId.value === nextBookId) return;
  scopeMode.value = 'book';
  selectedBookId.value = nextBookId;
  selectedChapterId.value = null;
  void loadOverviewOnly();
});

// 若当前正处于单章下钻模式，响应顶部 ActiveStudyBar 换章
watch(globalActiveChapterId, (nextChId) => {
  if (!isAuthenticated.value || !nextChId) return;
  if (scopeMode.value !== 'chapter') return;
  if (selectedChapterId.value === nextChId) return;
  const matched = allMaterials.value.find((m) => m.id === nextChId);
  selectedChapterId.value = nextChId;
  selectedBookId.value = matched?.courseId ?? globalActiveBookId.value;
  void loadOverviewOnly();
});

const goPracticeWeakPoint = (point?: MasteryDetailItem | { materialId?: number; knowledgeId?: number }) => {
  sound.playStampThud();
  showPlanModal.value = false;
  if (point && point.materialId) {
    setActiveChapter(point.materialId, { knowledgeId: point.knowledgeId ?? null });
    router.push({
      path: '/practice',
      query: {
        materialId: String(point.materialId),
        ...(point.knowledgeId ? { knowledgeId: String(point.knowledgeId) } : {}),
      },
    });
  } else {
    router.push('/practice');
  }
};

const goStudyPoint = (point: MasteryDetailItem) => {
  sound.playPaperRustle();
  setActiveChapter(point.materialId, { knowledgeId: point.knowledgeId });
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
    <!-- 未登录提示 -->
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
            请先登录以查看整书与章节实时掌握度分析看板
          </h3>
          <p class="text-xs font-sans text-theme-secondary mt-0.5">
            登录后自动按书与章节聚合掌握度分布、达标率与薄弱点清单。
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

    <!-- 1. 标题栏 + 三视角切换 + 书/章筛选器 -->
    <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div class="relative flex-1 min-h-[72px] rounded-none border border-theme-border/80 bg-theme-card px-5 py-3 flex items-center justify-between shadow-xs overflow-hidden">
        <div class="flex items-center gap-3 relative z-10 min-w-0">
          <div class="w-10 h-10 rounded-none bg-theme-accent text-theme-on-accent flex items-center justify-center shrink-0 shadow-xs">
            <BarChart3 class="w-5 h-5" />
          </div>

          <div class="min-w-0 text-left">
            <h1 class="text-base sm:text-lg font-serif font-black tracking-tight text-text-1 truncate">
              {{
                scopeMode === 'chapter' && currentScopedChapter
                  ? `章节掌握度 · ${formatChapterTitle(currentScopedChapter.title)}`
                  : currentScopedBook
                    ? `整书掌握度 · 《${currentScopedBook.title}》`
                    : '全库掌握度分析看板'
              }}
            </h1>
            <p class="text-xs font-sans text-text-2 truncate">
              {{
                isChapterAggregatedView
                  ? '按教材章节聚合统计掌握度，点击任意章节柱条即可下钻查看细粒度考点'
                  : '单章细粒度考点诊断视图，点击考点柱条即可定位讲义原文'
              }}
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

      <!-- 三视角分段按钮 + 书/章筛选 -->
      <div class="flex flex-wrap items-center gap-2 shrink-0">
        <div
          v-if="isAuthenticated"
          class="inline-flex h-10 border border-theme-border/80 bg-theme-surface p-0.5 text-xs font-serif shrink-0"
        >
          <button
            type="button"
            :disabled="!globalActiveBookId"
            @click="switchAnalyticsScope('book')"
            class="px-2.5 h-full transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            :class="scopeMode === 'book' ? 'bg-theme-accent text-theme-on-accent font-bold' : 'text-text-2 hover:text-text-1'"
            title="按章节聚合查看当前在读书籍的整体掌握度"
          >
            整本书分析
          </button>
          <button
            type="button"
            :disabled="!globalActiveChapterId"
            @click="switchAnalyticsScope('chapter')"
            class="px-2.5 h-full transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            :class="scopeMode === 'chapter' ? 'bg-theme-accent text-theme-on-accent font-bold' : 'text-text-2 hover:text-text-1'"
            title="下钻查看当前章节的每一个知识点"
          >
            当前章节
          </button>
          <button
            type="button"
            @click="switchAnalyticsScope('all')"
            class="px-2.5 h-full transition-colors cursor-pointer"
            :class="scopeMode === 'all' ? 'bg-theme-accent text-theme-on-accent font-bold' : 'text-text-2 hover:text-text-1'"
            title="汇总全库所有书籍与章节（不改变当前在读书籍）"
          >
            全库总览
          </button>
        </div>

        <select
          :value="selectedBookId ?? ''"
          @change="handleBookFilterChange(($event.target as HTMLSelectElement).value)"
          class="h-10 px-3 rounded-none border border-theme-border/80 bg-theme-card text-xs font-serif text-text-1 outline-none focus:border-brand max-w-44"
        >
          <option value="">全部书籍 ({{ books.length }})</option>
          <option v-for="b in books" :key="b.id" :value="b.id">
            《{{ b.title }}》 ({{ b.chapterCount }} 章)
          </option>
        </select>

        <select
          :value="scopeMode === 'chapter' ? (selectedChapterId ?? '') : ''"
          @change="handleChapterFilterChange(($event.target as HTMLSelectElement).value)"
          class="h-10 px-3 rounded-none border border-theme-border/80 bg-theme-card text-xs font-serif text-text-1 outline-none focus:border-brand max-w-52"
        >
          <option value="">全书按章汇总 ({{ chaptersInSelectedBook.length }} 章)</option>
          <option v-for="(ch, idx) in chaptersInSelectedBook" :key="ch.id" :value="ch.id">
            {{ formatChapterNo(idx) }} · {{ formatChapterTitle(ch.title) }} ({{ ch.knowledgeCount }} 考点)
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
        </button>
      </div>
    </div>

    <!-- 2. 顶部 4 大真实核心指标卡 -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4 lg:gap-5">
      <div class="p-4 rounded-none border border-theme-border/80 bg-theme-card shadow-xs flex flex-col justify-between h-28 text-left">
        <div class="flex items-center justify-between text-xs text-text-2 font-sans">
          <span class="flex items-center gap-1.5 font-serif font-bold text-text-1">
            <LayoutGrid class="w-3.5 h-3.5 text-brand" />
            <span>{{ scopeMode === 'chapter' ? '本章平均掌握度' : '整书平均掌握度' }}</span>
          </span>
          <HelpCircle class="w-3.5 h-3.5 opacity-60" title="当前范围内所有知识点掌握度算术均值" />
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

      <div class="p-4 rounded-none border border-theme-border/80 bg-theme-card shadow-xs flex flex-col justify-between h-28 text-left">
        <div class="flex items-center justify-between text-xs text-text-2 font-sans">
          <span class="flex items-center gap-1.5 font-serif font-bold text-text-1">
            <BookOpen class="w-3.5 h-3.5 text-brand" />
            <span>已达标考点</span>
          </span>
          <HelpCircle class="w-3.5 h-3.5 opacity-60" title="掌握度达到 80% 及格线的知识点数" />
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
          <div class="h-full bg-ok transition-all duration-500 rounded-none" :style="{ width: `${Number(overview.passRate ?? 0)}%` }" />
        </div>
      </div>

      <div class="p-4 rounded-none border border-theme-border/80 bg-theme-card shadow-xs flex flex-col justify-between h-28 text-left">
        <div class="flex items-center justify-between text-xs text-text-2 font-sans">
          <span class="flex items-center gap-1.5 font-serif font-bold text-text-1">
            <Target class="w-3.5 h-3.5 text-warn" />
            <span>薄弱待攻克</span>
          </span>
          <HelpCircle class="w-3.5 h-3.5 opacity-60" title="掌握度低于 80% 的薄弱考点数量" />
        </div>
        <div class="flex items-baseline gap-2">
          <span class="text-2xl sm:text-3xl font-serif font-black tracking-tight text-warn">
            {{ overview.weakCount }}
          </span>
          <span class="text-xs font-sans text-text-2">项 (&lt;80%)</span>
        </div>
        <div class="text-xs text-text-3 font-sans truncate">
          点击右侧清单即可进入靶向强化
        </div>
      </div>

      <div class="p-4 rounded-none border border-theme-border/80 bg-theme-card shadow-xs flex flex-col justify-between h-28 text-left">
        <div class="flex items-center justify-between text-xs text-text-2 font-sans">
          <span class="flex items-center gap-1.5 font-serif font-bold text-text-1">
            <Layers class="w-3.5 h-3.5 text-brand" />
            <span>{{ scopeMode === 'chapter' ? '当前章节' : '纳入分析章节' }}</span>
          </span>
          <HelpCircle class="w-3.5 h-3.5 opacity-60" title="当前书籍下的有序讲义章节数量" />
        </div>
        <div class="flex items-baseline gap-2">
          <span class="text-2xl sm:text-3xl font-serif font-black tracking-tight text-text-1">
            {{ scopeMode === 'chapter' ? 1 : chaptersInSelectedBook.length }}
          </span>
          <span class="text-xs font-sans text-text-2">章</span>
        </div>
        <div class="text-xs text-text-3 font-sans truncate">
          {{ currentScopedBook ? `《${currentScopedBook.title}》` : `全库共 ${books.length} 本书籍` }}
        </div>
      </div>
    </div>

    <!-- 3. 中部核心区：7:5 栅格 (按章聚合/单章下钻柱状图 + 薄弱点清单) -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
      <div class="lg:col-span-7 p-4 sm:p-5 rounded-none border border-theme-border/80 bg-theme-card shadow-xs flex flex-col justify-between">
        <div>
          <div class="flex items-center justify-between flex-wrap gap-2 pb-2.5 border-b border-theme-border/50">
            <div class="flex items-center gap-2 min-w-0">
              <button
                v-if="scopeMode === 'chapter' && selectedBookId"
                type="button"
                @click="switchAnalyticsScope('book')"
                class="px-2 py-0.5 text-[11px] border border-theme-accent/50 bg-theme-accent/10 text-theme-accent font-bold flex items-center gap-0.5 cursor-pointer hover:bg-theme-accent/20 shrink-0"
              >
                <ChevronLeft class="w-3 h-3" />
                <span>返回整书按章视图</span>
              </button>

              <h2 class="font-serif font-bold text-xs sm:text-sm text-text-1 tracking-wide flex items-center gap-1.5 truncate">
                <BarChart3 class="w-4 h-4 text-brand shrink-0" />
                <span>
                  {{
                    isChapterAggregatedView
                      ? `各章节掌握度分布（共 ${chapterBarRows.length} 章 · 点击下钻）`
                      : `本章细粒度考点分布（共 ${overview.items.length} 项 · 点击溯源）`
                  }}
                </span>
              </h2>
            </div>

            <div class="flex items-center gap-3 text-xs font-sans shrink-0">
              <span class="flex items-center gap-1 text-text-1">
                <span class="inline-block w-2.5 h-2.5 bg-ok" />
                <span>≥80%</span>
              </span>
              <span class="flex items-center gap-1 text-text-2">
                <span class="inline-block w-2.5 h-2.5 bg-warn" />
                <span>巩固</span>
              </span>
              <span class="flex items-center gap-1 text-text-2">
                <span class="inline-block w-2.5 h-2.5 bg-bad" />
                <span>&lt;60%</span>
              </span>
            </div>
          </div>

          <div ref="barChartRef" class="w-full h-72 sm:h-80 mt-2" />
        </div>
      </div>

      <!-- 右侧 5 列：薄弱点清单 -->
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
            <div v-for="point in topWeakPoints" :key="point.knowledgeId" class="py-3 space-y-2">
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
            <span>{{ isChapterAggregatedView ? '整书核心章节雷达图' : '本章考点能力雷达图' }}</span>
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
                <CheckCircle2 v-if="sug.status === 'completed'" class="w-4 h-4 shrink-0 text-ok fill-ok/10" />
                <Circle v-else class="w-4 h-4 shrink-0 text-text-3" />
                <span class="font-serif font-medium truncate text-text-1" :class="{ 'opacity-70': sug.status === 'completed' }">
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
    <div v-if="showPlanModal" class="dossier-modal-backdrop" @click.self="showPlanModal = false">
      <div class="dossier-modal-dialog max-w-md p-6 space-y-4">
        <div class="flex items-center justify-between pb-3 border-b border-theme-border/60">
          <div class="flex items-center gap-2 text-brand font-bold text-sm">
            <Sparkles class="w-4 h-4" />
            <span>薄弱考点专属强化试炼</span>
          </div>
          <button type="button" @click="showPlanModal = false" class="p-1 text-text-3 hover:text-text-1 cursor-pointer">
            <X class="w-4 h-4" />
          </button>
        </div>

        <p class="text-xs text-text-2 font-sans leading-relaxed text-left">
          系统已根据真实掌握度数据，在当前范围内聚合出 <strong>{{ overview.weakCount }}</strong> 处低于 80% 达标线的薄弱知识点。点击下方按钮将直达对应章节的强化试炼。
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
          <button type="button" @click="showPlanModal = false" class="btn-dossier-secondary px-3.5 py-1.5">
            稍后复习
          </button>
          <button type="button" @click="goPracticeWeakPoint(topWeakPoints[0])" class="btn-dossier-primary px-4 py-2">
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
