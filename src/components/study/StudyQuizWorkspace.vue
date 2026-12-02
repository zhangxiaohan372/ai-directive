<script setup lang="ts">
import { ref, computed, nextTick, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Send,
  X,
  Target,
  BarChart3,
  Star,
  Maximize2,
  Flame,
  ArrowRight,
  AlertCircle,
} from 'lucide-vue-next';
import AnswerSheetCard, { type AnswerItemStatus } from './AnswerSheetCard.vue';
import KnowledgeTree, { type KnowledgeNode } from './KnowledgeTree.vue';
import StudyBookChassis from '../common/StudyBookChassis.vue';
import KaTeXFormula from '../common/KaTeXFormula.vue';
import { sound } from '../../utils/audio';
import { verifyGrounding } from '../../api/academic';

const router = useRouter();

interface ParagraphItem {
  index: number;
  title: string;
  content: string;
  tag: string;
  knowledgeSummary: string;
}

interface QuestionItem {
  id: number;
  type: 'choice';
  knowledgeId: string;
  knowledgeTitle: string;
  title: string;
  options: string[];
  correctOption: number;
  paragraphIndex: number;
  quote: string;
  confidence: number;
  explanation: string;
}

const props = defineProps<{
  themeMode?: 'dark' | 'light';
}>();

const emit = defineEmits<{
  (e: 'backToLibrary'): void;
}>();

const isDark = computed(() => props.themeMode === 'dark');

// ── 讲义资料原文段落数据（与知识点精解卡片对齐） ──
const DEFAULT_PARAGRAPHS: ParagraphItem[] = [
  {
    index: 1,
    title: '§ 1. 数列极限定义与 ε-N 语言',
    content:
      '设有数列 $\{x_n\}$ 及常数 $a$。若对任意给定的正数 $\\varepsilon$，总存在自然数 $N$，使得当 $n > N$ 时，不等式 $|x_n - a| < \\varepsilon$ 恒成立，则称常数 $a$ 为数列 $\{x_n\}$ 当 $n \\to \\infty$ 时的极限，记作 $\\lim_{n \\to \\infty} x_n = a$。此即经典数学分析之奠基柯西精义。$N$ 的存在性依赖于 $\\varepsilon$，但不唯一。',
    tag: '基础概念',
    knowledgeSummary: '函数是描述输入与输出关系的基本工具，ε-N 语言刻画了无限逼近趋势。',
  },
  {
    index: 2,
    title: '§ 2. 极限的唯一性与局部保号性',
    content:
      '若数列 $\{x_n\}$ 的极限存在，则其极限必然唯一。进一步地，若 $\\lim_{n \\to \\infty} x_n = a > 0$，则对任意满足 $0 < r < a$ 的常数 $r$，必存在正整数 $N$，当 $n > N$ 时恒有 $x_n > r > 0$。保号性是构造分析学反证推导与不等式放缩的关键利器，但需注意逆命题不成立（例如 $x_n = \\frac{1}{n} > 0$ 但极限为 $0$）。',
    tag: '核心定理',
    knowledgeSummary: '极限局部保号性是构造分析学反证推导与不等式放缩的关键利器。',
  },
  {
    index: 3,
    title: '§ 3. 单调有界准则与收敛充要性',
    content:
      '任何单调递增且有上界的实数列必有极限；同理，单调递减且有下界的实数列必有极限。该准则的数学本质在于实数完备性公理中的确界存在定理。该准则的巨大实用价值在于：无需预先获知极限的具体取值，即可严格论证其存在性。',
    tag: '存在性判定',
    knowledgeSummary: '单调有界准则无需获知极限具体数值，即可严格断定极限的存在性。',
  },
  {
    index: 4,
    title: '§ 4. 柯西审敛原理 (Cauchy Criterion)',
    content:
      '数列 $\{x_n\}$ 收敛的充分必要条件为：对于任意给定的 $\\varepsilon > 0$，存在正整数 $N$，使得当所有 $n, m > N$ 时，均有 $|x_n - x_m| < \\varepsilon$。柯西审敛原理彻底摆脱了对先验极限常数 $a$ 的依赖，将分析学建立在数列自身内部项间距无限趋近的严密基石之上。',
    tag: '完备性等价',
    knowledgeSummary: '柯西准则彻底摆脱对外在常数的依赖，建立在内部自洽逼近基石之上。',
  },
  {
    index: 5,
    title: '§ 5. 函数连续性与介值定理',
    content:
      '设函数 $f(x)$ 在闭区间 $[a, b]$ 上连续，且端点异号 $f(a) \\cdot f(b) < 0$，则在开区间 $(a, b)$ 内至少存在一点 $\\xi$，使得 $f(\\xi) = 0$。此即波尔查诺-柯西零点存在定理。其严密证明直接根植于区间套定理与柯西收敛准则，奠定了非线性方程求根与二分逼近法的理论基础。',
    tag: '应用推导',
    knowledgeSummary: '闭区间连续函数端点异号必有零点，奠定非线性方程求根与二分法基础。',
  },
  {
    index: 6,
    title: '§ 6. 一致连续性与康托尔定理',
    content:
      '若函数在闭区间 $[a, b]$ 上连续，则其必在该区间上一致连续。一致连续要求全区间共享同一个 $\\delta(\\varepsilon)$，消除了局部因振荡或导数无限陡峭导致的发散风险，是黎曼积分可积性的基本前提。',
    tag: '深化拓扑',
    knowledgeSummary: '康托尔定理断言闭区间连续必导致一致连续，消除了局部振荡发散风险。',
  },
];

const DEFAULT_KNOWLEDGE_NODES: KnowledgeNode[] = [
  { id: 'k1', title: '§ 1. 数列极限定义与 ε-N 语言', level: 1, masteryRate: 96, questionCount: 1 },
  { id: 'k2', title: '§ 2. 极限的唯一性与局部保号性', level: 1, masteryRate: 65, questionCount: 1 },
  { id: 'k3', title: '§ 3. 单调有界准则与收敛充要性', level: 1, masteryRate: 72, questionCount: 1 },
  { id: 'k4', title: '§ 4. 柯西审敛原理 (Cauchy Criterion)', level: 1, masteryRate: 92, questionCount: 1 },
  { id: 'k5', title: '§ 5. 函数连续性与介值定理', level: 1, masteryRate: 60, questionCount: 1 },
  { id: 'k6', title: '§ 6. 一致连续性与康托尔定理', level: 1, masteryRate: 84, questionCount: 1 },
];

// ── 6 道核心考题（全部规范为圆形单选单选题，与掌握度分析 6 维图表 1:1 锚定） ──
const DEFAULT_QUESTIONS: QuestionItem[] = [
  {
    id: 1,
    type: 'choice',
    knowledgeId: 'k1',
    knowledgeTitle: '§ 1. 数列极限定义与 ε-N 语言',
    title: '在数列极限的 $\\varepsilon$-$N$ 语言定义中，关于自然数 $N$ 的数学本质，下列说法严格正确的是：',
    options: [
      'A. 自然数 $N$ 的取值是唯一确定的常数',
      'B. $N$ 的存在性依赖于给定的 $\\varepsilon$，但其取值并不唯一',
      'C. $N$ 的大小与 $\\varepsilon$ 无关，仅取决于数列项数',
      'D. 对同一个 $\\varepsilon$，必然只能找到唯一最小的一个 $N$',
    ],
    correctOption: 1,
    paragraphIndex: 1,
    quote: '若对任意给定的正数 $\\varepsilon$，总存在自然数 $N$，使得当 $n > N$ 时，不等式 $|x_n - a| < \\varepsilon$ 恒成立。$N$ 的存在性依赖于 $\\varepsilon$，但不唯一。',
    confidence: 99,
    explanation: '依据讲义 § 1，极限定义中断言“总存在自然数 $N$”，$N$ 的选取随着误差容忍度 $\\varepsilon$ 的缩小而增大，但只要某个 $N_0$ 满足要求，任何大于 $N_0$ 的自然数均使不等式恒成立，故 $N$ 依赖于 $\\varepsilon$ 且绝不唯一。',
  },
  {
    id: 2,
    type: 'choice',
    knowledgeId: 'k2',
    knowledgeTitle: '§ 2. 极限的唯一性与局部保号性',
    title: '关于数列极限局部保号性的表述，下列哪个选项是严格正确的？',
    options: [
      'A. 若 $\\lim_{n \\to \\infty} x_n = a > 0$，则数列中所有项均恒大于 $0$',
      'B. 若 $\\lim_{n \\to \\infty} x_n = a > 0$，必存在正整数 $N$，当 $n > N$ 时恒有 $x_n > 0$',
      'C. 若数列所有项 $x_n > 0$，则其极限 $\\lim_{n \\to \\infty} x_n$ 必严格大于 $0$',
      'D. 局部保号性仅对单调递增数列成立',
    ],
    correctOption: 1,
    paragraphIndex: 2,
    quote: '若 $\\lim_{n \\to \\infty} x_n = a > 0$，则对任意满足 $0 < r < a$ 的常数 r，必存在正整数 $N$，当 $n > N$ 时恒有 $x_n > r > 0$。',
    confidence: 99,
    explanation: '依据讲义 § 2，极限保号性是充分大项之后的局部性质。选项 A 忽视了有限项扰动；选项 C 忽略了反例 $x_n = \\frac{1}{n} > 0$ 但极限为 $0$。',
  },
  {
    id: 3,
    type: 'choice',
    knowledgeId: 'k3',
    knowledgeTitle: '§ 3. 单调有界准则与收敛充要性',
    title: '单调有界准则无需预先获知极限具体数值即可断定极限存在，其数学本质直接根植于：',
    options: [
      'A. 阿基米德公理与离散有界性',
      'B. 实数完备性公理中的确界存在定理',
      'C. 连续函数的介值性与零点定理',
      'D. 康托尔三分集的紧致测度',
    ],
    correctOption: 1,
    paragraphIndex: 3,
    quote: '该准则的数学本质在于实数完备性公理中的确界存在定理。无需预先获知极限的具体取值，即可严格论证其存在性。',
    confidence: 99,
    explanation: '依据讲义 § 3，单调有界准则的本质是实数连续性公理的确界存在定理，它是实数完备性的核心等价命题之一。',
  },
  {
    id: 4,
    type: 'choice',
    knowledgeId: 'k4',
    knowledgeTitle: '§ 4. 柯西审敛原理 (Cauchy Criterion)',
    title: '柯西审敛原理断言：数列 $\{x_n\}$ 收敛的充要条件是，对任意 $\\varepsilon > 0$，存在正整数 $N$，使得当所有 $n, m > N$ 时恒有：',
    options: [
      'A. $|x_n - a| < \\varepsilon$（$a$ 为预先确定的极限常数）',
      'B. $|x_n - x_m| < \\varepsilon$',
      'C. $|x_{n+1} - x_n| < \\varepsilon$',
      'D. $x_n - x_m \\to 0$ 且数列单调',
    ],
    correctOption: 1,
    paragraphIndex: 4,
    quote: '数列 $\{x_n\}$ 收敛的充分必要条件为：对于任意给定的 $\\varepsilon > 0$，存在正整数 $N$，使得当所有 $n, m > N$ 时，均有 $|x_n - x_m| < \\varepsilon$。',
    confidence: 98,
    explanation: '依据讲义 § 4，柯西收敛准则的核心在于仅通过数列内部项之间的相互距离 $|x_n - x_m| < \\varepsilon$ 判定收敛，彻底摆脱了对外在先验极限 $a$ 的依赖。选项 C 仅相邻项之差趋于 0 并不能保证收敛（如调和级数部分和）。',
  },
  {
    id: 5,
    type: 'choice',
    knowledgeId: 'k5',
    knowledgeTitle: '§ 5. 函数连续性与介值定理',
    title: '波尔查诺-柯西零点存在定理要求函数在区间上必须满足的核心前提是：',
    options: [
      'A. 在开区间 $(a, b)$ 处处一阶连续可导',
      'B. 在闭区间 $[a, b]$ 连续且端点严格异号 $f(a) \\cdot f(b) < 0$',
      'C. 在全实数域有界且单调递增',
      'D. 在区间上严格一致连续且端点同号',
    ],
    correctOption: 1,
    paragraphIndex: 5,
    quote: '设函数 $f(x)$ 在闭区间 $[a, b]$ 上连续，且端点异号 $f(a) \\cdot f(b) < 0$，则在开区间 $(a, b)$ 内至少存在一点 $\\xi$，使得 $f(\\xi) = 0$。',
    confidence: 100,
    explanation: '依据讲义 § 5，零点存在定理的两大要素是：闭区间连续与两端点严格异号。',
  },
  {
    id: 6,
    type: 'choice',
    knowledgeId: 'k6',
    knowledgeTitle: '§ 6. 一致连续性与康托尔定理',
    title: '依据康托尔定理，闭区间上的连续函数必具备哪项更强的拓扑性质？',
    options: [
      'A. 在全实数域一致连续且导函数有界',
      'B. 在该闭区间上必定一致连续',
      'C. 仅在开区间内部一致连续',
      'D. 必定在该闭区间上绝对收敛',
    ],
    correctOption: 1,
    paragraphIndex: 6,
    quote: '若函数在闭区间 $[a, b]$ 上连续，则其必在该区间上一致连续。一致连续要求全区间共享同一个 $\\delta(\\varepsilon)$，是黎曼积分可积性的基本前提。',
    confidence: 99,
    explanation: '依据讲义 § 6，康托尔定理断言闭区间上的连续函数必一致连续，消除了局部振荡发散风险，是定积分理论的基石。',
  },
];

const defaultTitle = '《高等数学 · 极限理论与连续性精解》';
const materialTitle = ref(defaultTitle);

try {
  const sessionData = sessionStorage.getItem('doculearn_active_study_material');
  if (sessionData) {
    const parsed = JSON.parse(sessionData);
    if (parsed.title) materialTitle.value = parsed.title;
  }
} catch (e) {
  console.warn('sessionStorage error', e);
}

const PARAGRAPHS = ref<ParagraphItem[]>(DEFAULT_PARAGRAPHS);
const QUESTIONS = ref<QuestionItem[]>(DEFAULT_QUESTIONS);

// ── 当前答题与交互状态 ──
const currentQuestionIndex = ref(0);
const highlightedParagraph = ref<number>(-1);
const userAnswers = ref<Record<number, number>>({});
const questionSubmitted = ref<Record<number, boolean>>({});
const masteredStatus = ref<Record<number, boolean>>({});
const showExplanation = ref<Record<number, boolean>>({});
const isBookmarked = ref<Record<number, boolean>>({});

// 后端真实出处校验返回结果状态
const verifiedCitationEngine = ref<string>('deterministic-grounding-kernel');
const verifiedConfidenceMap = ref<Record<number, number>>({});

const isDrawerOpen = ref(false);
const activeDrawerTab = ref<'sheet' | 'tree'>('sheet');

const currentQuestion = computed(() => QUESTIONS.value[currentQuestionIndex.value] || QUESTIONS.value[0]);
const answeredCount = computed(() => Object.keys(userAnswers.value).length);
const completedMasteredCount = computed(() => Object.values(masteredStatus.value).filter(Boolean).length);
const completionRate = computed(() => Math.round((completedMasteredCount.value / QUESTIONS.value.length) * 100));

const answerSheetItems = computed<AnswerItemStatus[]>(() =>
  QUESTIONS.value.map((q, idx) => ({
    id: q.id,
    questionNumber: idx + 1,
    isAnswered: userAnswers.value[idx] !== undefined,
    isMastered: Boolean(masteredStatus.value[idx]),
  }))
);

const selectQuestion = (idx: number) => {
  if (idx < 0 || idx >= QUESTIONS.value.length) return;
  sound.playPaperRustle();
  currentQuestionIndex.value = idx;
  const q = QUESTIONS.value[idx];
  // 作答前不高亮防剧透，核验后再定位高亮
  if (questionSubmitted.value[idx]) {
    highlightedParagraph.value = q.paragraphIndex;
    locateParagraph(q.paragraphIndex);
  } else {
    highlightedParagraph.value = -1;
  }
};

const chooseOption = (optIdx: number) => {
  sound.playPaperRustle();
  userAnswers.value[currentQuestionIndex.value] = optIdx;
  // 若之前提交过且答错，切换选项时恢复未提交态，允许重新点击“核验本作答”
  if (questionSubmitted.value[currentQuestionIndex.value] && !masteredStatus.value[currentQuestionIndex.value]) {
    questionSubmitted.value[currentQuestionIndex.value] = false;
  }
};

const toggleBookmark = (qId: number) => {
  sound.playPaperRustle();
  isBookmarked.value[qId] = !isBookmarked.value[qId];
};

const handleSubmitCurrent = () => {
  const q = currentQuestion.value;
  const qIdx = currentQuestionIndex.value;

  if (userAnswers.value[qIdx] === undefined) {
    sound.playHeartbeatTick();
    return;
  }

  const isCorrect = userAnswers.value[qIdx] === q.correctOption;
  questionSubmitted.value[qIdx] = true;
  highlightedParagraph.value = q.paragraphIndex;
  locateParagraph(q.paragraphIndex);

  if (isCorrect) {
    masteredStatus.value[qIdx] = true;
    sound.playStampThud();
  } else {
    masteredStatus.value[qIdx] = false;
    sound.playHeartbeatTick();
  }

  // 触发后端真实出处校验接口，对题目引用与段落根据进行严密校准
  verifyGrounding({
    text: PARAGRAPHS.value.find((p) => p.index === q.paragraphIndex)?.content,
    quote: q.quote,
    paragraphIndex: q.paragraphIndex,
    questionTitle: q.title,
  }).then((res) => {
    if (res && res.confidence) {
      verifiedConfidenceMap.value[qIdx] = res.confidence;
      verifiedCitationEngine.value = res.engine;
    }
  });
};

const handleNextQuestionOrFinish = () => {
  sound.playPaperRustle();
  if (currentQuestionIndex.value < QUESTIONS.value.length - 1) {
    selectQuestion(currentQuestionIndex.value + 1);
  } else {
    sound.playStampThud();
    router.push('/analytics');
  }
};

const locateParagraph = (pIndex: number) => {
  highlightedParagraph.value = pIndex;
  nextTick(() => {
    const el = document.getElementById(`doc-paragraph-${pIndex}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  });
};

const handleSelectQuestion = (index: number) => {
  selectQuestion(index);
  isDrawerOpen.value = false;
};

const handleSelectNode = (node: KnowledgeNode) => {
  const qIdx = QUESTIONS.value.findIndex(
    (q) => q.knowledgeId === node.id || q.knowledgeTitle.includes(node.title.slice(0, 4))
  );
  if (qIdx !== -1) {
    selectQuestion(qIdx);
  }
  isDrawerOpen.value = false;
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
  if (params.get('verified') === '1') {
    userAnswers.value[0] = 1;
    questionSubmitted.value[0] = true;
    masteredStatus.value[0] = true;
    verifiedConfidenceMap.value[0] = 99;
    highlightedParagraph.value = 1;
  }
});
</script>

<template>
  <div class="relative w-full h-full flex-1 min-h-0 flex flex-col font-serif select-none overflow-hidden bg-theme-desk text-theme-ink">
    <!-- ══════════════════════════════════════════════════════════════
         1. 顶部研学沉浸信息栏：返回、平滑学习进度条、抽屉与退出学习 (按原型标准)
         ══════════════════════════════════════════════════════════════ -->
    <header class="shrink-0 h-13 px-4 sm:px-8 flex items-center justify-between border-b border-theme-border/60 bg-theme-card/80 backdrop-blur-xs text-xs font-serif z-20 transition-colors">
      <!-- 左侧：返回讲义篇名 -->
      <div class="flex items-center gap-2">
        <button
          type="button"
          @click="emit('backToLibrary')"
          class="flex items-center gap-1 text-theme-muted hover:text-theme-ink transition-colors cursor-pointer py-1 font-serif group"
          title="交回讲义并返回资料库大厅"
        >
          <ChevronLeft class="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
          <span class="font-bold">返回</span>
        </button>
        <span class="text-theme-border/60">/</span>
        <span class="text-theme-ink font-bold truncate max-w-44 sm:max-w-80">
          {{ materialTitle }}
        </span>
      </div>

      <!-- 中右侧：学习进度与操作区 -->
      <div class="flex items-center gap-3 sm:gap-4">
        <!-- 平滑学习进度条 -->
        <div class="flex items-center gap-2.5 text-theme-secondary font-serif">
          <span class="hidden sm:inline text-xs">学习进度</span>
          <span class="font-mono font-bold text-xs text-theme-ink">{{ completedMasteredCount }} / {{ QUESTIONS.length }}</span>
          <div class="w-20 sm:w-28 h-2 rounded-none bg-theme-border/40 overflow-hidden relative">
            <div
              class="h-full bg-brand transition-all duration-300 rounded-none"
              :style="{ width: `${completionRate}%` }"
            />
          </div>
        </div>

        <!-- 考点目录抽屉按钮 -->
        <button
          type="button"
          @click="isDrawerOpen = true; activeDrawerTab = 'tree'"
          class="hidden md:inline-flex px-2.5 py-1 text-xs border border-theme-border/70 hover:border-theme-ink bg-theme-surface hover:bg-theme-card rounded-none cursor-pointer text-theme-secondary hover:text-theme-ink transition-colors"
        >
          考点目录
        </button>

        <!-- 答题卡抽屉按钮 (去除重复题号计数) -->
        <button
          type="button"
          @click="isDrawerOpen = true; activeDrawerTab = 'sheet'"
          class="hidden md:inline-flex px-2.5 py-1 text-xs border border-theme-border/70 hover:border-theme-ink bg-theme-surface hover:bg-theme-card rounded-none cursor-pointer text-theme-secondary hover:text-theme-ink transition-colors"
        >
          答题卡
        </button>
      </div>
    </header>

    <!-- ══════════════════════════════════════════════════════════════
         2. 主对开文献大书 (统一采用封装后的 StudyBookChassis 实体书底座)
         ══════════════════════════════════════════════════════════════ -->
    <main class="flex-1 min-h-0 w-full p-2.5 sm:p-4 lg:p-6 flex items-center justify-center overflow-hidden">
      <StudyBookChassis :isDark="isDark">
        <!-- 左页眉 -->
        <template #left-header>
          <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[3px] text-xs font-serif font-bold tracking-wide bg-brand/10 text-brand">
            第 1 章 函数与极限
          </span>
          <span class="text-xs text-theme-muted font-mono tracking-widest">CHAPTER I</span>
        </template>

        <!-- 左页主体 -->
        <template #left>
          <!-- 节标题与导引 -->
          <div class="pb-1 text-left">
            <h2 class="font-serif font-black text-base sm:text-lg text-theme-ink tracking-wide mb-1.5">
              1.1 函数的概念与极限基础
            </h2>
            <div class="text-xs sm:text-[13px] font-sans text-theme-secondary leading-relaxed text-justify">
              <KaTeXFormula content="设 $f$ 为某个非空数集 $D$ 上的函数，如果对于任意 $x \in D$，都有唯一确定的 $y = f(x)$ 与之对应，则称 $y = f(x)$ 为定义在 $D$ 上的函数。" />
            </div>
          </div>

          <!-- 原文段落流 (作答前不高亮防剧透，核验后再亮出细边定位) -->
          <section
            v-for="p in PARAGRAPHS"
            :key="p.index"
            :id="`doc-paragraph-${p.index}`"
            class="book-paragraph-section transition-all duration-300 rounded-lg p-3 text-left"
            :class="{
              'is-highlighted border-l-2 border-brand/60 bg-brand-soft/20': questionSubmitted[currentQuestionIndex] && highlightedParagraph === p.index,
              'border-l-2 border-transparent': !(questionSubmitted[currentQuestionIndex] && highlightedParagraph === p.index)
            }"
          >
            <!-- 段落标题 -->
            <h3 class="font-serif font-bold text-xs sm:text-sm text-theme-ink mb-1.5 flex items-center justify-between">
              <span>{{ p.title }}</span>
              <span class="text-xs font-mono text-theme-muted px-1.5 py-0.5 rounded-sm bg-theme-surface border border-theme-border/40">{{ p.tag }}</span>
            </h3>

            <!-- 正文文本 (两端对齐，学术衬线体) -->
            <div class="text-xs sm:text-[13px] font-sans leading-relaxed text-theme-secondary text-justify">
              <KaTeXFormula :content="p.content" />
            </div>

            <!-- 知识点提炼卡片 (作答核验后展示考点依据，防提前泄题) -->
            <div
              v-if="questionSubmitted[currentQuestionIndex] && highlightedParagraph === p.index"
              class="my-2.5 p-3 rounded-none border border-warn/30 bg-warn-bg text-left transition-all"
            >
              <div class="flex items-center gap-1.5 text-xs font-serif font-bold text-warn mb-1">
                <Flame class="w-3.5 h-3.5 fill-current" />
                <span>知识点</span>
              </div>
              <p class="text-xs text-text-2 font-sans leading-relaxed">
                {{ p.knowledgeSummary }}
              </p>
              <div class="pt-1.5 text-xs text-text-3 font-mono flex items-center gap-1">
                <span>已严格溯源至讲义第 {{ p.index }} 段</span>
              </div>
            </div>
          </section>
        </template>

        <!-- 左页脚 -->
        <template #left-footer>
          <span class="book-page-number font-serif font-bold text-xs text-theme-muted tracking-widest">· 18 ·</span>
          <span class="text-xs text-theme-muted tracking-wider font-serif">高等数学讲义文献</span>
        </template>

        <!-- 右页眉 -->
        <template #right-header>
          <div class="flex items-center gap-2">
            <span class="px-2 py-0.5 rounded-none text-xs font-sans bg-theme-card-subtle text-theme-secondary border border-theme-border/60 font-medium">单选题</span>
          </div>
          <div class="flex items-center gap-2 text-theme-muted">
            <button
              type="button"
              @click="toggleBookmark(currentQuestion.id)"
              class="p-1 hover:text-brand transition-colors cursor-pointer"
              :title="isBookmarked[currentQuestion.id] ? '取消收藏' : '收藏本题'"
            >
              <Star class="w-4 h-4" :class="{ 'fill-amber-500 text-amber-500': isBookmarked[currentQuestion.id] }" />
            </button>
          </div>
        </template>

        <!-- 右页主体 -->
        <template #right>
          <div>
            <!-- 题干 -->
            <div class="mb-4 text-left">
              <h3 class="text-sm sm:text-base font-serif font-bold text-theme-ink leading-relaxed">
                <KaTeXFormula :content="currentQuestion.title" />
              </h3>
            </div>

            <!-- 选项列表 (语义化色彩：未核验 focus 蓝，答对 ok 绿，答错 bad 红) -->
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
                  <!-- 方形单选指示器 (与直角体系统一) -->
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

                <!-- 右侧对错状态标识 (采用 Lucide 矢量图标，严格符合零 Emoji 规范) -->
                <div v-if="questionSubmitted[currentQuestionIndex]" class="shrink-0 flex items-center pl-2">
                  <Check v-if="optIdx === currentQuestion.correctOption" class="w-4 h-4 text-ok stroke-[2.5]" />
                  <X v-else-if="userAnswers[currentQuestionIndex] === optIdx" class="w-4 h-4 text-bad stroke-[2.5]" />
                </div>
              </button>
            </div>

            <!-- 作答核验反馈区 (瘦身反馈卡 + 右上角微旋印章 + 底部置信度) -->
            <div v-if="questionSubmitted[currentQuestionIndex]" class="my-3 space-y-2">
              <!-- 答对：瘦身反馈卡 + 右上角已掌握印章 -->
              <div
                v-if="masteredStatus[currentQuestionIndex]"
                class="p-3 rounded-none border border-ok/30 bg-ok-bg/30 text-left relative overflow-hidden transition-all"
              >
                <div class="flex items-center justify-between pr-16">
                  <div class="flex items-center gap-1.5 text-ok font-serif font-bold text-xs sm:text-sm">
                    <CheckCircle2 class="w-4 h-4 fill-ok/20 text-ok" />
                    <span>正确！</span>
                  </div>
                </div>
                <!-- 56px 宽已掌握印章，右上角，旋转 -6deg，纯直角方印 -->
                <div
                  class="absolute top-2 right-2.5 w-[56px] h-[24px] flex items-center justify-center border-2 border-dashed border-ok text-ok bg-ok-bg/80 font-serif font-black text-[10px] tracking-wider rounded-none select-none shadow-xs"
                  style="transform: rotate(-6deg);"
                  title="考点已掌握"
                >
                  已掌握
                </div>
                <p class="text-xs text-text-2 font-sans mt-1">
                  本题考点：{{ currentQuestion.knowledgeTitle }}
                </p>
                <div class="pt-2 mt-2 border-t border-ok/20 text-xs text-text-2 flex items-center justify-between">
                  <span>依据讲义第 {{ currentQuestion.paragraphIndex }} 段严格推导</span>
                  <span class="font-mono text-text-1 font-bold">溯源置信度 {{ verifiedConfidenceMap[currentQuestionIndex] || currentQuestion.confidence }}%</span>
                </div>
              </div>

              <!-- 答错：警示框 + 原文跳转链接 -->
              <div
                v-else
                class="p-3 rounded-none border border-bad/30 bg-bad-bg/40 text-left space-y-1.5 transition-all"
              >
                <div class="flex items-center gap-1.5 text-bad font-serif font-bold text-xs sm:text-sm">
                  <AlertCircle class="w-4 h-4 fill-bad/20 text-bad" />
                  <span>作答有误，请复查原文依据！</span>
                </div>
                <p class="text-xs text-text-2 font-sans leading-relaxed">
                  题目考查核心概念与反例推导，可参考左页第 {{ currentQuestion.paragraphIndex }} 段批注重新审视。
                </p>
                <button
                  type="button"
                  @click="locateParagraph(currentQuestion.paragraphIndex)"
                  class="text-xs font-serif font-bold text-brand hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <span>← 跳转到左页依据段落批注</span>
                </button>
              </div>

              <!-- 解析推导卡片级提权 (字号 14px，行高 1.8，左侧 3px 绿边) -->
              <div class="analysis my-2.5 text-left">
                <div class="font-bold text-ok text-xs sm:text-sm mb-1">【解析推导】</div>
                <div class="text-xs sm:text-sm text-text-1 leading-relaxed">
                  <KaTeXFormula :content="currentQuestion.explanation" />
                </div>
              </div>
            </div>
          </div>

          <!-- 底部主操作区 (核验 / 下一题) -->
          <div class="pt-3 mt-2 border-t border-theme-border/40 flex items-center justify-between">
            <!-- 左侧翻题快捷导航：未提交时可翻题；提交后隐藏避免重复 -->
            <div v-if="!questionSubmitted[currentQuestionIndex]" class="flex items-center gap-2 text-xs text-theme-muted">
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
                :disabled="currentQuestionIndex === QUESTIONS.length - 1"
                @click="selectQuestion(currentQuestionIndex + 1)"
                class="hover:text-theme-ink disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer flex items-center gap-0.5"
              >
                <span>下一题</span>
                <ChevronRight class="w-3.5 h-3.5" />
              </button>
            </div>
            <!-- 提交后左侧仅保留低调的上一题按钮 -->
            <div v-else class="flex items-center">
              <button
                v-if="currentQuestionIndex > 0"
                type="button"
                @click="selectQuestion(currentQuestionIndex - 1)"
                class="text-xs text-text-2 hover:text-text-1 flex items-center gap-1 cursor-pointer px-2 py-1 rounded-none border border-theme-border/60 hover:bg-theme-card-subtle"
              >
                <ChevronLeft class="w-3.5 h-3.5" />
                <span>上一题</span>
              </button>
            </div>

            <!-- 右侧核心按钮 -->
            <div>
              <!-- 若已答对：展示“下一题 ->”或“查看掌握度分析” -->
              <button
                v-if="masteredStatus[currentQuestionIndex]"
                type="button"
                @click="handleNextQuestionOrFinish"
                class="px-5 py-2.5 rounded-none text-xs font-serif font-bold tracking-wide bg-brand hover:brightness-110 text-white flex items-center gap-2 cursor-pointer transition-all shadow-sm active:scale-98"
              >
                <span>{{ currentQuestionIndex < QUESTIONS.length - 1 ? '下一题' : '查看掌握度分析' }}</span>
                <ArrowRight class="w-3.5 h-3.5" />
              </button>

              <!-- 若未核验或作答有误：展示“核验本作答” / “重新核验” -->
              <button
                v-else
                type="button"
                @click="handleSubmitCurrent"
                class="px-5 py-2.5 rounded-none text-xs font-serif font-bold tracking-wide flex items-center gap-2 cursor-pointer transition-all shadow-sm active:scale-98"
                :class="[
                  isDark
                    ? 'bg-[#D4A244] hover:bg-[#E8BE6B] text-[#120D09] shadow-amber-900/30 font-black'
                    : 'bg-brand hover:brightness-110 text-white'
                ]"
              >
                <RotateCcw v-if="questionSubmitted[currentQuestionIndex] && !masteredStatus[currentQuestionIndex]" class="w-3.5 h-3.5" />
                <Send v-else class="w-3.5 h-3.5" />
                <span>{{ questionSubmitted[currentQuestionIndex] && !masteredStatus[currentQuestionIndex] ? '重新核验本作答' : '核验本作答' }}</span>
              </button>
            </div>
          </div>
        </template>

        <!-- 右页脚 -->
        <template #right-footer>
          <span class="text-xs text-theme-muted tracking-wider font-serif">考点核验与溯源练习</span>
          <span class="book-page-number font-serif font-bold text-xs text-theme-muted tracking-widest">· 19 ·</span>
        </template>

        <!-- 侧切口标签 -->
        <template #fore-edge>
          <nav class="book-fore-edge-tabs hidden xl:flex" aria-label="考点题号快速索引">
            <button
              v-for="(q, idx) in QUESTIONS"
              :key="q.id"
              type="button"
              @click="selectQuestion(idx)"
              class="book-fore-edge-tab"
              :class="{
                'is-active': currentQuestionIndex === idx,
                'is-mastered': masteredStatus[idx]
              }"
              :title="`第 ${idx + 1} 题：${q.knowledgeTitle}`"
            >
              <span>§ {{ idx + 1 }}</span>
            </button>
          </nav>
        </template>
      </StudyBookChassis>
    </main>

    <!-- 考点大纲树与答题卡抽屉弹层 -->
    <div
      v-if="isDrawerOpen"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      @click.self="isDrawerOpen = false"
    >
      <div
        class="relative w-full max-w-lg rounded-none border border-theme-border bg-theme-card p-6 shadow-2xl space-y-4 text-theme-ink"
      >
        <div class="flex items-center justify-between pb-3 border-b border-theme-border/60">
          <div class="flex items-center gap-4">
            <button
              type="button"
              @click="activeDrawerTab = 'sheet'"
              class="text-xs font-serif font-bold pb-1 cursor-pointer transition-colors border-b-2 flex items-center gap-1.5"
              :class="activeDrawerTab === 'sheet' ? 'border-brand text-brand' : 'border-transparent text-text-3 hover:text-text-1'"
            >
              <span>答题卡</span>
              <span class="text-[10px] font-mono px-1.5 py-0.2 rounded-none bg-theme-border/40">{{ answeredCount }}/{{ QUESTIONS.length }}</span>
            </button>
            <button
              type="button"
              @click="activeDrawerTab = 'tree'"
              class="text-xs font-serif font-bold pb-1 cursor-pointer transition-colors border-b-2 flex items-center gap-1.5"
              :class="activeDrawerTab === 'tree' ? 'border-brand text-brand' : 'border-transparent text-text-3 hover:text-text-1'"
            >
              <span>考点大纲</span>
              <span class="text-[10px] font-mono px-1.5 py-0.2 rounded-none bg-theme-border/40">6 考点</span>
            </button>
          </div>

          <div class="flex items-center gap-3">
            <div v-if="activeDrawerTab === 'tree'" class="flex items-center gap-1.5 text-[11px] font-mono">
              <span class="px-2 py-0.5 rounded-none border border-ok/30 bg-ok-bg text-ok font-bold text-[10px]">3 达标</span>
              <span class="px-2 py-0.5 rounded-none border border-warn/30 bg-warn-bg text-warn font-bold text-[10px]">3 待加强</span>
            </div>
            <div v-else class="text-xs font-serif text-text-2">
              <span>已掌握</span> <span class="font-bold text-brand font-mono">{{ completedMasteredCount }}</span> <span>/ {{ QUESTIONS.length }}</span>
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
            :nodes="DEFAULT_KNOWLEDGE_NODES"
            :activeNodeId="'k' + (currentQuestionIndex + 1)"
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

/* 学术朱砂印章 (Academic Seal Stamp) */
.academic-seal-stamp {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 3px 10px;
  border: 2px solid #8F2414;
  outline: 1px dashed #8F2414;
  outline-offset: -4px;
  color: #8F2414;
  font-family: serif;
  font-size: 11px;
  font-weight: 900;
  letter-spacing: 0.15em;
  border-radius: 0;
  transform: rotate(-3deg);
  background-color: rgba(143, 36, 20, 0.04);
  box-shadow: inset 0 0 4px rgba(143, 36, 20, 0.15);
  user-select: none;
}

:global([data-theme="dark"]) .academic-seal-stamp,
:global(.dark) .academic-seal-stamp {
  border-color: #D4A244;
  outline-color: #D4A244;
  color: #D4A244;
  background-color: rgba(212, 162, 68, 0.08);
  box-shadow: inset 0 0 6px rgba(212, 162, 68, 0.2);
}

/* 书本右侧切口索引标签 (真实物理书切边) */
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
  height: 38px;
  background-color: var(--bg-card-subtle);
  border: 1px solid var(--border-strong);
  border-left: none;
  border-radius: 0;
  font-size: 10px;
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
  color: #FFFFFF;
  transform: translateX(4px);
  box-shadow: 3px 3px 6px rgba(0, 0, 0, 0.2);
}

.book-fore-edge-tab.is-mastered:not(.is-active) {
  border-color: var(--color-success);
  color: var(--color-success);
}
</style>
