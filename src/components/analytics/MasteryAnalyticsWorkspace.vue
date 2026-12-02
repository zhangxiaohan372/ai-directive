<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue';
import { useRouter } from 'vue-router';
import * as echarts from 'echarts';
import {
  BarChart3,
  Clock,
  HelpCircle,
  ArrowRight,
  TrendingUp,
  Target,
  ChevronDown,
  Sparkles,
  BookOpen,
  CheckCircle2,
  Circle,
  Calendar,
  Lightbulb,
  LayoutGrid,
  Award,
  ChevronRight,
  X,
} from 'lucide-vue-next';
import { sound } from '../../utils/audio';
import scholarCornerVignette from '../../assets/images/scholar_desk_corner_vignette.jpg';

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

const router = useRouter();
const isDark = computed(() => props.themeMode === 'dark');

// 柱状图与雷达图 DOM 引用
const barChartRef = ref<HTMLDivElement | null>(null);
const radarChartRef = ref<HTMLDivElement | null>(null);
let barChartInstance: echarts.ECharts | null = null;
let radarChartInstance: echarts.ECharts | null = null;

// 考点名称列表（与研习答题 6 道核心考题 1:1 闭环锚定）
const KNOWLEDGE_NAMES = [
  '极限定义',
  '局部保号性',
  '单调有界准则',
  '柯西收敛原理',
  '零点介值定理',
  '一致连续性',
];

// 6 处核心考点掌握度正确率数据 (%)
// 96 + 65 + 72 + 92 + 60 + 84 = 469 / 6 = 78.167% -> 78.2%
const ACCURACY_DATA = [96, 65, 72, 92, 60, 84];

// 严谨动态计算：算术平均值 (469 / 6 = 78.16% -> 78.2%)
const averageMastery = computed(() => {
  const sum = ACCURACY_DATA.reduce((acc, v) => acc + v, 0);
  return (sum / ACCURACY_DATA.length).toFixed(1);
});

const masteredCount = computed(() => ACCURACY_DATA.filter((v) => v >= 80).length);

// 薄弱考点推荐数据（严格按设计图 3 处待攻克）
const WEAK_KNOWLEDGE_POINTS = [
  {
    id: 'k2',
    num: 1,
    name: '局部保号性',
    accuracy: 65,
    advice: '掌握度 65%，建议重点复习 ε-δ 定义与证明思路',
    isPrimary: true,
  },
  {
    id: 'k5',
    num: 2,
    name: '零点介值定理',
    accuracy: 60,
    advice: '掌握度 60%，建议掌握定理条件与应用场景',
    isPrimary: false,
  },
  {
    id: 'k3',
    num: 3,
    name: '单调有界准则',
    accuracy: 72,
    advice: '掌握度 72%，建议强化实数完备性公理与界限判定',
    isPrimary: false,
  },
];

// 学习建议清单（严格按设计图 3 条建议）
const STUDY_SUGGESTIONS = [
  {
    id: 's1',
    title: '完成《高等数学·极限理论》错题重做',
    status: 'completed',
    statusText: '已完成',
  },
  {
    id: 's2',
    title: '针对“零点介值定理”进行专项练习（约 15 道题）',
    status: 'pending',
    statusText: '待开始',
  },
  {
    id: 's3',
    title: '复习“单调有界准则”定理推导与典型例题',
    status: 'pending',
    statusText: '待开始',
  },
];

// 时间筛选器
const selectedTimeRange = ref('最近 30 天');
const isTimeDropdownOpen = ref(false);
const TIME_RANGES = ['最近 7 天', '最近 30 天', '本学期', '全部历史'];

// 专属复习计划弹窗
const showPlanModal = ref(false);

const initOrUpdateCharts = () => {
  const textColor = isDark.value ? '#F5EFE6' : '#281E17';
  const mutedColor = isDark.value ? '#A6927D' : '#8E7B6C';
  const splitLineColor = isDark.value ? 'rgba(212, 162, 68, 0.16)' : 'rgba(143, 36, 20, 0.12)';
  const accentColor = isDark.value ? '#e0654f' : '#8f2314';
  const okColor = isDark.value ? '#6fcf9f' : '#2f7d5b';
  const warnColor = isDark.value ? '#e6b455' : '#b7791f';
  const badColor = isDark.value ? '#ef8272' : '#c0392b';

  const getBarColor = (val: number) => {
    if (val >= 80) return okColor;
    if (val >= 60) return warnColor;
    return badColor;
  };

  // 1. 柱状图初始化 (按掌握度数值取色 + 80% 实线及格基准线)
  if (barChartRef.value) {
    if (!barChartInstance) {
      barChartInstance = echarts.init(barChartRef.value);
    }
    const barOption: echarts.EChartsOption = {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: isDark.value ? '#201812' : '#FAF6EE',
        borderColor: accentColor,
        borderWidth: 1,
        padding: [8, 12],
        textStyle: { color: textColor, fontFamily: 'serif', fontSize: 12 },
        formatter: (params: any) => {
          const item = params[0];
          const val = Number(item.value);
          const status = val >= 80 ? '【已达标】' : '【待攻克】';
          const color = getBarColor(val);
          return `<div style="font-family:serif;"><strong>${item.name}</strong><br/><span style="font-size:12px;opacity:0.8;">掌握度：</span><strong style="color:${color}">${val}%</strong> ${status}</div>`;
        },
      },
      grid: {
        top: '18%',
        left: '2%',
        right: '5%',
        bottom: '10%',
        containLabel: true,
      },
      xAxis: {
        type: 'category',
        data: KNOWLEDGE_NAMES,
        axisLabel: {
          color: textColor,
          fontFamily: 'serif',
          fontSize: 12,
          interval: 0,
          margin: 12,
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
          barWidth: '40%',
          barGap: '-100%',
          data: ACCURACY_DATA.map((val) => {
            if (val < 80) {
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
                  fontSize: 12,
                  fontWeight: 'bold',
                  distance: 6,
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
                lineStyle: {
                  color: okColor,
                  type: 'solid',
                  width: 1.5,
                },
                label: {
                  show: true,
                  position: 'end',
                  formatter: '及格 80%',
                  color: okColor,
                  fontSize: 12,
                  fontFamily: 'serif',
                },
              },
            ],
          },
        },
        {
          name: '我的掌握率',
          type: 'bar',
          barWidth: '40%',
          data: ACCURACY_DATA.map((val) => ({
            value: val,
            itemStyle: {
              color: getBarColor(val),
              borderRadius: 0,
            },
            label: {
              show: val >= 80,
              position: 'top',
              formatter: '{c}%',
              color: textColor,
              fontFamily: 'sans-serif',
              fontSize: 12,
              fontWeight: 'bold',
              distance: 6,
            },
          })),
        },
      ],
    };
    barChartInstance.setOption(barOption);
  }

  // 2. 雷达图初始化 (缩小至 220px 规范)
  if (radarChartRef.value) {
    if (!radarChartInstance) {
      radarChartInstance = echarts.init(radarChartRef.value);
    }
    const radarOption: echarts.EChartsOption = {
      backgroundColor: 'transparent',
      tooltip: {
        backgroundColor: isDark.value ? '#201812' : '#FAF6EE',
        borderColor: accentColor,
        borderWidth: 1,
        textStyle: { color: textColor, fontFamily: 'serif', fontSize: 12 },
      },
      radar: {
        indicator: [
          { name: '极限定义', max: 100 },
          { name: '局部保号性', max: 100 },
          { name: '单调有界准则', max: 100 },
          { name: '柯西收敛原理', max: 100 },
          { name: '一致连续性', max: 100 },
        ],
        radius: '56%',
        center: ['50%', '52%'],
        axisName: {
          color: textColor,
          fontFamily: 'serif',
          fontSize: 12,
        },
        splitArea: {
          show: true,
          areaStyle: {
            color: isDark.value
              ? ['rgba(212, 162, 68, 0.02)', 'rgba(212, 162, 68, 0.05)']
              : ['rgba(143, 36, 20, 0.02)', 'rgba(143, 36, 20, 0.04)'],
          },
        },
        axisLine: {
          lineStyle: { color: splitLineColor },
        },
        splitLine: {
          lineStyle: { color: splitLineColor },
        },
      },
      series: [
        {
          name: '知识点掌握分布',
          type: 'radar',
          data: [
            {
              value: [96, 65, 72, 92, 84],
              name: '当前掌握度',
              symbol: 'circle',
              symbolSize: 4,
              lineStyle: {
                color: accentColor,
                width: 2,
              },
              itemStyle: {
                color: accentColor,
              },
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
    radarChartInstance.setOption(radarOption);
  }
};

const handleResize = () => {
  barChartInstance?.resize();
  radarChartInstance?.resize();
};

onMounted(() => {
  initOrUpdateCharts();
  window.addEventListener('resize', handleResize);
});

onUnmounted(() => {
  window.removeEventListener('resize', handleResize);
  barChartInstance?.dispose();
  radarChartInstance?.dispose();
  barChartInstance = null;
  radarChartInstance = null;
});

watch(isDark, () => {
  barChartInstance?.dispose();
  radarChartInstance?.dispose();
  barChartInstance = null;
  radarChartInstance = null;
  initOrUpdateCharts();
});

const handleStartPractice = () => {
  sound.playStampThud();
  showPlanModal.value = false;
  router.push('/practice');
};

const openPlanModal = () => {
  sound.playPaperRustle();
  showPlanModal.value = true;
};
</script>

<template>
  <div class="w-full flex-1 flex flex-col font-serif select-none p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-4 sm:space-y-5 transition-colors duration-200">
    <!-- ══════════════════════════════════════════════════════════════
         1. 页面标题栏：72px 紧凑横幅 + 右上角时间筛选器 (无遮挡渐隐)
         ══════════════════════════════════════════════════════════════ -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <!-- 72px 紧凑横幅 (景片加右侧 30% 渐隐 mask) -->
      <div class="relative flex-1 h-[72px] rounded-none border border-theme-border/80 bg-theme-card px-5 flex items-center justify-between shadow-xs overflow-hidden">
        <div class="flex items-center gap-3 relative z-10 min-w-0">
          <div
            class="w-10 h-10 rounded-none flex items-center justify-center shrink-0 shadow-xs"
            :class="isDark ? 'bg-[#D4A244] text-[#120D09]' : 'bg-brand text-white'"
          >
            <BarChart3 class="w-5 h-5" />
          </div>

          <div class="min-w-0 text-left">
            <h1 class="text-base sm:text-lg font-serif font-black tracking-tight text-text-1 truncate">
              掌握度分析
            </h1>
            <p class="text-xs font-sans text-text-2 truncate">
              基于学习数据智能定位薄弱点，闭环靶向练习
            </p>
          </div>
        </div>

        <!-- 景片加右侧 30% 渐隐 mask -->
        <div
          class="absolute right-0 top-0 bottom-0 w-64 pointer-events-none opacity-20 dark:opacity-10 mix-blend-multiply dark:mix-blend-screen bg-no-repeat bg-right bg-cover"
          :style="{
            backgroundImage: `url(${scholarCornerVignette})`,
            maskImage: 'linear-gradient(to right, transparent, black 30%)',
            WebkitMaskImage: 'linear-gradient(to right, transparent, black 30%)'
          }"
        />
      </div>

      <!-- 右上角独立时间筛选器 (不压横幅景片) -->
      <div class="relative shrink-0 self-end sm:self-center">
        <button
          type="button"
          @click="isTimeDropdownOpen = !isTimeDropdownOpen"
          class="h-10 px-3.5 rounded-none border border-theme-border/80 bg-theme-card hover:bg-theme-card-subtle text-xs font-serif text-text-1 flex items-center gap-2 shadow-xs cursor-pointer transition-colors"
        >
          <Calendar class="w-3.5 h-3.5 text-brand" />
          <span>{{ selectedTimeRange }}</span>
          <ChevronDown class="w-3.5 h-3.5 text-text-3" />
        </button>

        <!-- 筛选下拉菜单 -->
        <div
          v-if="isTimeDropdownOpen"
          class="absolute right-0 top-full mt-1.5 w-32 rounded-none border border-theme-border bg-theme-card shadow-lg py-1 z-30 font-serif text-xs"
        >
          <button
            v-for="range in TIME_RANGES"
            :key="range"
            type="button"
            @click="selectedTimeRange = range; isTimeDropdownOpen = false; sound.playPaperRustle();"
            class="w-full text-left px-3 py-1.5 hover:bg-theme-card-subtle transition-colors cursor-pointer"
            :class="selectedTimeRange === range ? 'text-brand font-bold' : 'text-text-1'"
          >
            {{ range }}
          </button>
        </div>
      </div>
    </div>

    <!-- ══════════════════════════════════════════════════════════════
         2. 顶部 4 大核心指标卡行 (统一结构：等高、标签、大数、副信息、0.5 迷你线)
         ══════════════════════════════════════════════════════════════ -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4 lg:gap-5">
      <!-- 卡片 1：总体掌握率 -->
      <div class="p-4 rounded-none border border-theme-border/80 bg-theme-card shadow-xs flex flex-col justify-between h-28 relative overflow-hidden group text-left">
        <div class="flex items-center justify-between text-xs text-text-2 font-sans">
          <span class="flex items-center gap-1.5 font-serif font-bold text-text-1">
            <LayoutGrid class="w-3.5 h-3.5 text-brand" />
            <span>总体掌握率</span>
          </span>
          <HelpCircle class="w-3.5 h-3.5 opacity-60 cursor-help" title="基于核心考点算术加权统计" />
        </div>

        <div class="flex items-baseline gap-2">
          <span class="text-2xl sm:text-3xl font-serif font-black tracking-tight text-text-1">
            {{ averageMastery }}%
          </span>
          <span class="text-xs font-sans font-bold text-ok">
            ↑ +2.1%
          </span>
        </div>

        <div class="text-xs text-text-3 font-sans truncate">
          6 维考点加权综合评估
        </div>

        <!-- 迷你折线微缩 (明确装饰 opacity 0.5) -->
        <div class="absolute right-3 bottom-2 opacity-50 group-hover:opacity-75 transition-opacity pointer-events-none">
          <svg width="60" height="22" viewBox="0 0 60 22" class="overflow-visible">
            <path
              d="M 0,18 Q 15,20 28,10 T 48,8 T 60,2"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              class="text-brand"
            />
          </svg>
        </div>
      </div>

      <!-- 卡片 2：已掌握考点 -->
      <div class="p-4 rounded-none border border-theme-border/80 bg-theme-card shadow-xs flex flex-col justify-between h-28 relative overflow-hidden group text-left">
        <div class="flex items-center justify-between text-xs text-text-2 font-sans">
          <span class="flex items-center gap-1.5 font-serif font-bold text-text-1">
            <BookOpen class="w-3.5 h-3.5 text-brand" />
            <span>已掌握考点</span>
          </span>
          <HelpCircle class="w-3.5 h-3.5 opacity-60 cursor-help" title="达到 80% 及格线之考点数" />
        </div>

        <div class="flex items-baseline gap-2">
          <span class="text-2xl sm:text-3xl font-serif font-black tracking-tight text-text-1">
            {{ masteredCount }} / {{ ACCURACY_DATA.length }}
          </span>
          <span class="text-xs font-sans text-text-2">
            达标率 50%
          </span>
        </div>

        <!-- 进度条 (统一副信息高度) -->
        <div class="h-1.5 w-full bg-theme-border/30 rounded-none overflow-hidden">
          <div
            class="h-full bg-ok transition-all duration-500 rounded-none"
            :style="{ width: `${(masteredCount / ACCURACY_DATA.length) * 100}%` }"
          />
        </div>

        <!-- 迷你线装饰 -->
        <div class="absolute right-3 bottom-2 opacity-50 group-hover:opacity-75 transition-opacity pointer-events-none">
          <svg width="60" height="22" viewBox="0 0 60 22" class="overflow-visible">
            <path
              d="M 0,16 Q 15,18 30,12 T 45,10 T 60,4"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              class="text-ok"
            />
          </svg>
        </div>
      </div>

      <!-- 卡片 3：学习时长 -->
      <div class="p-4 rounded-none border border-theme-border/80 bg-theme-card shadow-xs flex flex-col justify-between h-28 relative overflow-hidden group text-left">
        <div class="flex items-center justify-between text-xs text-text-2 font-sans">
          <span class="flex items-center gap-1.5 font-serif font-bold text-text-1">
            <Clock class="w-3.5 h-3.5 text-brand" />
            <span>学习时长</span>
          </span>
          <HelpCircle class="w-3.5 h-3.5 opacity-60 cursor-help" title="累计有效研读答题时长" />
        </div>

        <div class="flex items-baseline gap-2">
          <span class="text-2xl sm:text-3xl font-serif font-black tracking-tight text-text-1">
            12.5<span class="text-xs font-sans font-bold ml-0.5 text-text-3">h</span>
          </span>
          <span class="text-xs font-sans font-bold text-ok">
            ↑ +18%
          </span>
        </div>

        <div class="text-xs text-text-3 font-sans truncate">
          较上周期增加 2.1 小时
        </div>

        <!-- 迷你折线微缩 -->
        <div class="absolute right-3 bottom-2 opacity-50 group-hover:opacity-75 transition-opacity pointer-events-none">
          <svg width="60" height="22" viewBox="0 0 60 22" class="overflow-visible">
            <path
              d="M 0,16 Q 18,20 32,10 T 48,12 T 60,4"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              class="text-brand"
            />
          </svg>
        </div>
      </div>

      <!-- 卡片 4：平均正确率 -->
      <div class="p-4 rounded-none border border-theme-border/80 bg-theme-card shadow-xs flex flex-col justify-between h-28 relative overflow-hidden group text-left">
        <div class="flex items-center justify-between text-xs text-text-2 font-sans">
          <span class="flex items-center gap-1.5 font-serif font-bold text-text-1">
            <Target class="w-3.5 h-3.5 text-brand" />
            <span>平均正确率</span>
          </span>
          <HelpCircle class="w-3.5 h-3.5 opacity-60 cursor-help" title="所有历史考题初答正确率" />
        </div>

        <div class="flex items-baseline gap-2">
          <span class="text-2xl sm:text-3xl font-serif font-black tracking-tight text-text-1">
            76.8%
          </span>
          <span class="text-xs font-sans text-text-2">
            稳定在优良区间
          </span>
        </div>

        <div class="text-xs text-text-3 font-sans truncate">
          已累计作答 6 道溯源题
        </div>

        <!-- 迷你折线微缩 -->
        <div class="absolute right-3 bottom-2 opacity-50 group-hover:opacity-75 transition-opacity pointer-events-none">
          <svg width="60" height="22" viewBox="0 0 60 22" class="overflow-visible">
            <path
              d="M 0,18 Q 15,10 32,16 T 48,8 T 60,10"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              class="text-brand"
            />
          </svg>
        </div>
      </div>
    </div>

    <!-- ══════════════════════════════════════════════════════════════
         3. 中部核心区：7:5 严格栅格对齐 (左 7 列柱状图 + 右 5 列薄弱点分析)
         ══════════════════════════════════════════════════════════════ -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
      <!-- 左侧 7 列：考点掌握情况柱状图 -->
      <div class="lg:col-span-7 p-4 sm:p-5 rounded-none border border-theme-border/80 bg-theme-card shadow-xs flex flex-col justify-between">
        <div>
          <!-- 标题栏与图例 -->
          <div class="flex items-center justify-between pb-2.5 border-b border-theme-border/50">
            <h2 class="font-serif font-bold text-xs sm:text-sm text-text-1 tracking-wide flex items-center gap-1.5">
              <BarChart3 class="w-4 h-4 text-brand" />
              <span>考点掌握情况</span>
            </h2>

            <div class="flex items-center gap-3 text-xs font-sans">
              <span class="flex items-center gap-1.5 text-text-1 font-medium">
                <span class="inline-block w-2.5 h-2.5 rounded-none bg-ok" />
                <span>已达标 (≥80%)</span>
              </span>
              <span class="flex items-center gap-1.5 text-text-2 font-medium">
                <span class="inline-block w-2.5 h-2.5 rounded-none bg-warn" />
                <span>巩固中 (60-79%)</span>
              </span>
              <span class="flex items-center gap-1.5 text-text-2 font-medium">
                <span class="inline-block w-3 border-b-2 border-ok" />
                <span>及格线 (80%)</span>
              </span>
            </div>
          </div>

          <!-- 柱状图主画布 -->
          <div ref="barChartRef" class="w-full h-64 sm:h-72 mt-2" />
        </div>
      </div>

      <!-- 右侧 5 列：薄弱点分析 -->
      <div class="lg:col-span-5 p-4 sm:p-5 rounded-none border border-theme-border/80 bg-theme-card shadow-xs flex flex-col justify-between text-left">
        <div>
          <div class="flex items-center justify-between pb-2.5 border-b border-theme-border/50">
            <h2 class="font-serif font-bold text-xs sm:text-sm text-text-1 tracking-wide flex items-center gap-1.5">
              <Lightbulb class="w-4 h-4 text-brand" />
              <span>薄弱点分析</span>
            </h2>

            <button
              type="button"
              @click="openPlanModal"
              class="text-xs font-sans text-text-2 hover:text-brand flex items-center gap-0.5 cursor-pointer transition-colors"
            >
              <span>共 {{ WEAK_KNOWLEDGE_POINTS.length }} 处待攻克</span>
              <ChevronRight class="w-3 h-3" />
            </button>
          </div>

          <!-- 薄弱点考点列表 -->
          <div class="divide-y divide-theme-border/40 mt-1">
            <div
              v-for="point in WEAK_KNOWLEDGE_POINTS"
              :key="point.id"
              class="py-3 space-y-2"
            >
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2 min-w-0">
                  <!-- 序号徽章 -->
                  <span
                    class="w-4 h-4 rounded-none flex items-center justify-center text-xs font-mono font-bold shrink-0"
                    :class="point.isPrimary ? 'bg-brand text-white' : 'border border-theme-border/80 text-text-3'"
                  >
                    {{ point.num }}
                  </span>

                  <span class="font-serif font-bold text-xs sm:text-sm text-text-1 truncate">
                    {{ point.name }}
                  </span>
                </div>

                <!-- 开始复习按钮 -->
                <button
                  type="button"
                  @click="openPlanModal"
                  class="px-3 py-1 rounded-none text-xs font-serif font-bold transition-all cursor-pointer shrink-0"
                  :class="[
                    point.isPrimary
                      ? 'bg-brand text-white hover:brightness-110 shadow-xs active:scale-98'
                      : 'border border-theme-border/80 bg-theme-surface hover:border-brand text-text-1 hover:text-brand'
                  ]"
                >
                  开始复习
                </button>
              </div>

              <!-- 建议与说明 -->
              <p class="text-xs font-sans text-text-2 leading-relaxed">
                {{ point.advice }}
              </p>

              <!-- 掌握度进度条 -->
              <div class="h-1.5 w-full bg-theme-border/30 rounded-none overflow-hidden">
                <div
                  class="h-full rounded-none transition-all duration-300"
                  :class="point.accuracy >= 80 ? 'bg-ok' : point.accuracy >= 60 ? 'bg-warn' : 'bg-bad'"
                  :style="{ width: `${point.accuracy}%` }"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ══════════════════════════════════════════════════════════════
         4. 底部区：同样 7:5 栅格对齐 (左 7 列雷达图与整体评价 + 右 5 列学习建议)
         ══════════════════════════════════════════════════════════════ -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
      <!-- 底部左侧 7 列：知识点能力雷达图 (缩小至 220px 紧凑并排整体评价) -->
      <div class="lg:col-span-7 p-4 sm:p-5 rounded-none border border-theme-border/80 bg-theme-card shadow-xs flex flex-col justify-between">
        <div class="pb-2.5 border-b border-theme-border/50 text-left">
          <h2 class="font-serif font-bold text-xs sm:text-sm text-text-1 tracking-wide flex items-center gap-1.5">
            <Target class="w-4 h-4 text-brand" />
            <span>知识点能力雷达图</span>
          </h2>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center mt-2 flex-1">
          <!-- 雷达图容器 (紧凑 220px 高度) -->
          <div class="sm:col-span-7 w-full h-[220px] flex items-center justify-center">
            <div ref="radarChartRef" class="w-full h-full" />
          </div>

          <!-- 整体评价文字卡片 (压缩并排，消除空白) -->
          <div class="sm:col-span-5 p-3.5 rounded-none border border-theme-border/60 bg-theme-surface/70 space-y-1.5 text-left">
            <div class="flex items-center gap-1.5 text-xs font-serif font-bold text-brand">
              <Award class="w-4 h-4" />
              <span>整体评价</span>
            </div>
            <p class="text-xs font-sans text-text-2 leading-relaxed text-justify">
              你的知识掌握较为均衡，在极限定义与收敛原理方面表现优秀，但局部保号性和零点介值定理仍需加强。
            </p>
          </div>
        </div>
      </div>

      <!-- 底部右侧 5 列：学习建议清单 (紧凑结构，消除空白) -->
      <div class="lg:col-span-5 p-4 sm:p-5 rounded-none border border-theme-border/80 bg-theme-card shadow-xs flex flex-col justify-between text-left">
        <div>
          <div class="flex items-center justify-between pb-2.5 border-b border-theme-border/50">
            <h2 class="font-serif font-bold text-xs sm:text-sm text-text-1 tracking-wide flex items-center gap-1.5">
              <BookOpen class="w-4 h-4 text-brand" />
              <span>学习建议</span>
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

          <!-- 学习建议项 -->
          <div class="divide-y divide-theme-border/40 mt-1">
            <div
              v-for="sug in STUDY_SUGGESTIONS"
              :key="sug.id"
              class="py-2.5 flex items-center justify-between gap-3 text-xs"
            >
              <div class="flex items-center gap-2 min-w-0">
                <CheckCircle2
                  v-if="sug.status === 'completed'"
                  class="w-4 h-4 shrink-0 text-ok fill-ok/10"
                />
                <Circle
                  v-else
                  class="w-4 h-4 shrink-0 text-text-3"
                />
                <span
                  class="font-serif font-medium truncate text-text-1"
                  :class="{ 'opacity-70': sug.status === 'completed' }"
                >
                  {{ sug.title }}
                </span>
              </div>

              <!-- 状态胶囊 -->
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

    <!-- ══════════════════════════════════════════════════════════════
         5. 专属复习计划弹窗 (Review Plan Modal)
         ══════════════════════════════════════════════════════════════ -->
    <div
      v-if="showPlanModal"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs font-serif"
      @click.self="showPlanModal = false"
    >
      <div class="relative w-full max-w-md rounded-none border border-theme-border bg-theme-card p-6 shadow-2xl space-y-4 text-text-1">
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
          系统已根据你的 6 维掌握度分析，聚合了《高等数学》3 处待攻坚考点（局部保号性、零点介值定理、单调有界准则），共计 15 道精选靶向试题。
        </p>

        <!-- 强化目标预览卡 -->
        <div class="p-3 rounded-none border border-theme-border/80 bg-theme-surface space-y-2 text-xs text-left">
          <div class="flex items-center justify-between font-serif font-bold text-text-1">
            <span>靶向突破考点</span>
            <span class="text-brand font-mono">3 项核心概念</span>
          </div>
          <div class="flex flex-wrap gap-1.5">
            <span
              v-for="p in WEAK_KNOWLEDGE_POINTS"
              :key="p.id"
              class="px-2 py-0.5 rounded-none border border-theme-border text-xs bg-theme-card text-text-2"
            >
              {{ p.name }} ({{ p.accuracy }}%)
            </span>
          </div>
        </div>

        <!-- 行动按钮 -->
        <div class="pt-2 flex items-center justify-end gap-3">
          <button
            type="button"
            @click="showPlanModal = false"
            class="px-3.5 py-1.5 rounded-none border border-theme-border text-xs text-text-3 hover:text-text-1 cursor-pointer transition-colors"
          >
            稍后复习
          </button>
          <button
            type="button"
            @click="handleStartPractice"
            class="px-4 py-2 rounded-none bg-brand hover:brightness-110 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs"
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
