<script setup lang="ts">
import { ref, computed } from 'vue';
import {
  BookOpen,
  ArrowRight,
  CheckCircle2,
  UploadCloud,
  ChevronLeft,
  Sparkles,
} from 'lucide-vue-next';
import KaTeXFormula from '../common/KaTeXFormula.vue';
import StudyBookChassis from '../common/StudyBookChassis.vue';
import scholarCornerVignette from '../../assets/images/scholar_desk_corner_vignette.jpg';
import MaterialFileUploadZone, { type FileLoadedPayload } from './MaterialFileUploadZone.vue';
import {
  extractPointsFromText,
  type ExtractedPoint,
  PRESET_MATH_POINTS,
} from './useMaterialExtractor';
import { sound } from '../../utils/audio';

const props = defineProps<{
  themeMode?: 'dark' | 'light';
}>();

const emit = defineEmits<{
  (e: 'confirmAndStudy'): void;
  (e: 'backToLibrary'): void;
}>();

const isDark = computed(() => props.themeMode === 'dark');

// 预设范例文献手稿
const SAMPLE_DOCS = [
  {
    id: 'sample_math',
    name: '《高等数学 · 极限理论与柯西准则》',
    text: `§1. 数列极限定义与 ε-N 语言
设有数列 $\{x_n\}$ 及常数 $a$。若对任意给定的正数 $\\varepsilon$，总存在自然数 $N$，使得当 $n > N$ 时，不等式 $|x_n - a| < \\varepsilon$ 恒成立，则称常数 $a$ 为数列 $\{x_n\}$ 当 $n \\to \\infty$ 时的极限。$N$ 的存在性依赖于 $\\varepsilon$，但不唯一。

§2. 极限的唯一性与局部保号性
若数列 $\{x_n\}$ 的极限存在，则其极限必然唯一。若 $\\lim_{n \\to \\infty} x_n = a > 0$，则对任意满足 $0 < r < a$ 的常数 $r$，必存在正整数 $N$，当 $n > N$ 时恒有 $x_n > r > 0$。保号性是构造分析学不等式放缩的关键利器。

§3. 单调有界准则与收敛充要性
任何单调递增且有上界、或单调递减且有下界之实数列必有极限。该准则的本质在于实数完备性公理中的确界存在定理。

§4. 柯西审敛原理 (Cauchy Criterion)
数列 $\{x_n\}$ 收敛的充分必要条件为：对于任意给定的 $\\varepsilon > 0$，存在正整数 $N$，使得当所有 $n, m > N$ 时，均有 $|x_n - x_m| < \\varepsilon$。

§5. 函数连续性与介值定理
设函数 $f(x)$ 在闭区间 $[a, b]$ 上连续，且端点异号 $f(a) \\cdot f(b) < 0$，则在开区间 $(a, b)$ 内至少存在一点 $\\xi$，使得 $f(\\xi) = 0$。

§6. 一致连续性与康托尔定理
若函数在闭区间 $[a, b]$ 上连续，则其必在该区间上一致连续。一致连续要求全区间共享同一个 $\\delta(\\varepsilon)$，是黎曼积分可积性的基本前提。`,
  },
  {
    id: 'sample_os',
    name: '《现代操作系统 · 进程同步与死锁避免》',
    text: `§1. 并发与临界区互斥
在多道程序并发环境中，多个进程对共享互斥资源的访问必须满足互斥、有空让进、有限等待、让权等待四大准则。

§2. 信号量机制与 PV 原语
Dijkstra 提出的整型与记录型信号量机制通过原子操作 P(wait) 和 V(signal) 实现了进程间严格的时序同步与资源互斥。

§3. 银行家算法与死锁避免
Dijkstra 银行家算法在系统分配资源前预先评估剩余可用资源向量与进程最大需求矩阵，确保系统始终维持在安全状态。`,
  },
];

const inputSourceTab = ref<'upload' | 'sample'>('upload');
const selectedDocId = ref('sample_math');
// 规范化数学文本，自动纠正 OCR 与输入错误（如将不等式中的字母 o 修正为数字 0）
const normalizeAcademicMathText = (raw: string): string => {
  if (!raw) return '';
  return raw
    .replace(/(?<=[<>=+\-*/])\s*[oO]\b/g, ' 0')
    .replace(/\b[oO]\s*(?=[<>=+\-*/])/g, '0 ')
    .replace(/(?<=[<>=])\s*[oO](?=[<>=])/g, '0');
};

const docTitleInput = ref('《高等数学 · 极限理论与柯西准则》');
const docContentInput = ref(normalizeAcademicMathText(SAMPLE_DOCS[0].text));
const isExtracting = ref(false);
const isExtracted = ref(true);
const textPreviewMode = ref(false);

const extractedPoints = ref<ExtractedPoint[]>(PRESET_MATH_POINTS);
const activePointId = ref<string>(extractedPoints.value[0]?.id || '');

const formatPointTitle = (name: string): string => {
  return name.replace(/^§\s*\d+\.?\s*/, '');
};

const handleFileLoaded = (payload: FileLoadedPayload) => {
  selectedDocId.value = 'custom_upload';
  docTitleInput.value = payload.title;
  docContentInput.value = payload.content;
  extractedPoints.value = extractPointsFromText(payload.content);
};

const handleFileCleared = () => {
  selectedDocId.value = 'sample_math';
  docTitleInput.value = SAMPLE_DOCS[0].name;
  docContentInput.value = SAMPLE_DOCS[0].text;
  extractedPoints.value = extractPointsFromText(SAMPLE_DOCS[0].text, 'sample_math');
};

const handleSelectSample = (sample: typeof SAMPLE_DOCS[0]) => {
  sound.playPaperRustle();
  selectedDocId.value = sample.id;
  docTitleInput.value = sample.name;
  docContentInput.value = sample.text;
  extractedPoints.value = extractPointsFromText(sample.text, sample.id);
};

const handleExtract = () => {
  sound.playPaperRustle();
  isExtracting.value = true;
  setTimeout(() => {
    isExtracting.value = false;
    isExtracted.value = true;
    extractedPoints.value = extractPointsFromText(docContentInput.value, selectedDocId.value);
    sound.playClueFound();
  }, 600);
};

const handleConfirmAndStudy = () => {
  sound.playClueFound();
  try {
    sessionStorage.setItem(
      'doculearn_active_study_material',
      JSON.stringify({
        title: docTitleInput.value || '未命名讲义文献',
        content: docContentInput.value,
        points: extractedPoints.value,
      })
    );
  } catch (e) {
    console.warn('sessionStorage error', e);
  }
  emit('confirmAndStudy');
};

const scrollToPoint = (pId: string) => {
  activePointId.value = pId;
  const el = document.getElementById(`point-card-${pId}`);
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
};
</script>

<template>
  <div class="relative w-full h-full flex-1 min-h-0 flex flex-col font-serif select-none overflow-hidden py-1.5 sm:py-2 px-2 sm:px-6 max-w-7xl mx-auto">
    <!-- 顶部状态行：极简面包屑 -->
    <div class="flex items-center justify-between pb-1.5 mb-1 text-xs text-theme-muted border-b border-theme-border/40 shrink-0">
      <div class="flex items-center gap-2">
        <button
          type="button"
          @click="emit('backToLibrary')"
          class="hover:text-theme-ink transition-colors flex items-center gap-1 cursor-pointer text-theme-muted"
        >
          <ChevronLeft class="w-4 h-4" />
          <span>资料库</span>
        </button>
        <span class="text-theme-border/60">/</span>
        <span class="text-theme-ink font-bold">文献解析工坊</span>
      </div>

      <div class="text-xs text-theme-muted font-mono">
        已解析核心考点：<strong class="text-theme-accent font-bold">{{ extractedPoints.length }}</strong> 处
      </div>
    </div>

    <!-- ══════════════════════════════════════════════════════════════
         真做成书：解析工坊统一采用 StudyBookChassis 实体书底座组件 (严密锁定于屏幕视口)
         ══════════════════════════════════════════════════════════════ -->
    <div class="flex-1 min-h-0 w-full p-1 sm:p-2 lg:p-3 flex items-center justify-center overflow-hidden">
      <StudyBookChassis :isDark="isDark">
        <!-- 左页眉 -->
        <template #left-header>
          <span class="text-xs font-serif font-bold text-theme-ink tracking-wide">文献原文输入与录入</span>
          <span class="text-[10px] text-theme-muted font-mono">{{ docContentInput.length }} 字</span>
        </template>

        <!-- 左页主体 -->
        <template #left>
          <div class="space-y-3.5">
            <!-- 录入来源切换 (克制直角) -->
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold text-theme-ink">文献来源</span>
              <div class="flex items-center gap-1 text-xs">
                <button
                  type="button"
                  class="px-2.5 py-0.5 border rounded-[2px] transition-colors cursor-pointer"
                  :class="inputSourceTab === 'upload' ? 'border-theme-accent bg-theme-accent text-white font-bold' : 'border-theme-border text-theme-muted hover:text-theme-ink'"
                  @click="inputSourceTab = 'upload'"
                >
                  本地上传
                </button>
                <button
                  type="button"
                  class="px-2.5 py-0.5 border rounded-[2px] transition-colors cursor-pointer"
                  :class="inputSourceTab === 'sample' ? 'border-theme-accent bg-theme-accent text-white font-bold' : 'border-theme-border text-theme-muted hover:text-theme-ink'"
                  @click="inputSourceTab = 'sample'"
                >
                  学术范本
                </button>
              </div>
            </div>

            <!-- 上传区 (克制微角，杜绝大虚线框) -->
            <div v-show="inputSourceTab === 'upload'">
              <MaterialFileUploadZone
                @fileLoaded="handleFileLoaded"
                @fileCleared="handleFileCleared"
              />
            </div>

            <!-- 范本选择 -->
            <div v-show="inputSourceTab === 'sample'" class="flex gap-2">
              <button
                v-for="s in SAMPLE_DOCS"
                :key="s.id"
                type="button"
                @click="handleSelectSample(s)"
                class="px-2.5 py-1 text-xs border rounded-[2px] cursor-pointer transition-colors"
                :class="selectedDocId === s.id ? 'border-theme-accent text-theme-accent font-bold bg-theme-surface' : 'border-theme-border text-theme-muted hover:text-theme-ink'"
              >
                {{ s.name }}
              </button>
            </div>

            <!-- 文献标题输入 -->
            <div class="space-y-1">
              <label class="text-xs text-theme-muted block">讲义文献书名</label>
              <input
                type="text"
                v-model="docTitleInput"
                placeholder="输入讲义文献书名..."
                class="w-full px-2.5 py-1.5 text-xs font-serif rounded-[2px] border border-theme-border bg-theme-surface text-theme-ink outline-none focus:border-theme-accent"
              />
            </div>

            <!-- 正文录入区 (支持源码编辑与 KaTeX 实时排版预览) -->
            <div class="space-y-1">
              <div class="flex items-center justify-between">
                <label class="text-xs text-theme-muted block">文献正文</label>
                <div class="flex items-center gap-1 text-[11px]">
                  <button
                    type="button"
                    @click="textPreviewMode = false"
                    class="px-2 py-0.5 rounded-[2px] border transition-colors cursor-pointer"
                    :class="!textPreviewMode ? 'border-theme-accent bg-theme-accent/15 text-theme-accent font-bold' : 'border-theme-border text-theme-muted hover:text-theme-ink'"
                  >
                    源码编辑
                  </button>
                  <button
                    type="button"
                    @click="textPreviewMode = true"
                    class="px-2 py-0.5 rounded-[2px] border transition-colors cursor-pointer"
                    :class="textPreviewMode ? 'border-theme-accent bg-theme-accent/15 text-theme-accent font-bold' : 'border-theme-border text-theme-muted hover:text-theme-ink'"
                  >
                    排版预览
                  </button>
                </div>
              </div>

              <textarea
                v-if="!textPreviewMode"
                v-model="docContentInput"
                rows="9"
                placeholder="录入或粘贴文献原文（支持 Markdown / LaTeX）..."
                class="w-full p-2.5 text-xs font-serif leading-relaxed rounded-[2px] border border-theme-border bg-theme-surface text-theme-ink outline-none focus:border-theme-accent resize-none scrollbar-kraft"
              />

              <div
                v-else
                class="w-full h-[178px] p-2.5 text-xs font-serif leading-relaxed rounded-[2px] border border-theme-border bg-theme-surface/70 text-theme-ink overflow-y-auto scrollbar-kraft space-y-2"
              >
                <div
                  v-for="(para, pIdx) in docContentInput.split('\n\n')"
                  :key="pIdx"
                  class="text-justify leading-relaxed"
                >
                  <KaTeXFormula :content="para" />
                </div>
              </div>
            </div>
          </div>

          <!-- 开始解析按钮 (克制直角按键) -->
          <div class="pt-3 border-t border-theme-border/40 flex items-center justify-between">
            <span class="text-xs text-theme-muted">解构核心考点并生成对应练习</span>
            <button
              type="button"
              @click="handleExtract"
              :disabled="isExtracting || !docContentInput.trim()"
              class="book-action-btn is-verify"
            >
              <span>{{ isExtracting ? '正在解析...' : '开始解构考点' }}</span>
              <ArrowRight class="w-3.5 h-3.5" />
            </button>
          </div>
        </template>

        <!-- 左页脚 -->
        <template #left-footer>
          <span class="book-page-number font-serif font-bold text-xs text-theme-muted tracking-widest">· 01 ·</span>
          <span class="text-[10px] text-theme-muted tracking-wider font-serif">文献录入页</span>
        </template>

        <!-- 右页眉 -->
        <template #right-header>
          <span class="text-[10px] text-theme-muted font-mono tracking-widest">KNOWLEDGE STRUCTURE</span>
          <span class="text-xs font-serif font-bold text-theme-ink tracking-wide">解构考点与出处核验</span>
        </template>

        <!-- 右页主体 -->
        <template #right>
          <div class="space-y-3.5">
            <div
              v-for="(point, idx) in extractedPoints"
              :key="point.id"
              :id="`point-card-${point.id}`"
              class="p-3.5 rounded-[2px] border transition-colors bg-theme-surface/70"
              :class="activePointId === point.id ? 'border-theme-accent' : 'border-theme-border/70'"
            >
              <!-- 考点题头 -->
              <div class="flex items-center justify-between text-xs mb-2">
                <div class="flex items-center gap-1.5 font-bold text-theme-ink">
                  <span class="text-theme-accent font-mono">§ {{ idx + 1 }}.</span>
                  <span>{{ formatPointTitle(point.name) }}</span>
                </div>
                <span class="text-[10px] text-theme-success flex items-center gap-1">
                  <CheckCircle2 class="w-3 h-3" />
                  <span>出处比对校验完成</span>
                </span>
              </div>

              <!-- 学术页边批注式出处 (Marginalia) -->
              <div class="book-marginalia">
                <div class="book-marginalia-line" />
                <div class="book-marginalia-text">
                  <span class="font-bold text-theme-ink">依据段落：</span>
                  <span class="italic text-theme-secondary">“<KaTeXFormula :content="point.quoteSnippet" />”</span>
                </div>
              </div>

              <!-- 生成考题预览 -->
              <div class="mt-2.5 pt-2 border-t border-dashed border-theme-border/50 text-xs">
                <span class="text-theme-muted">配套考题：</span>
                <div class="text-theme-ink mt-0.5">
                  <KaTeXFormula :content="point.generatedQuestionTitle" />
                </div>
              </div>
            </div>
          </div>

          <!-- 底部确认入库并开始作答 -->
          <div class="pt-3 border-t border-theme-border/40 flex items-center justify-between mt-4">
            <span class="text-xs text-theme-muted">考点已严格锚定原文</span>
            <button
              type="button"
              @click="handleConfirmAndStudy"
              class="book-action-btn is-verify"
            >
              <span>收录讲义并开始答题</span>
              <ArrowRight class="w-3.5 h-3.5" />
            </button>
          </div>
        </template>

        <!-- 右页脚 -->
        <template #right-footer>
          <span class="text-[10px] text-theme-muted tracking-wider font-serif">考点结构化手卷</span>
          <span class="book-page-number font-serif font-bold text-xs text-theme-muted tracking-widest">· 02 ·</span>
        </template>

        <!-- 侧切口标签 -->
        <template #fore-edge>
          <nav class="book-fore-edge-tabs hidden xl:flex" aria-label="考点快速索引">
            <button
              v-for="(point, idx) in extractedPoints"
              :key="point.id"
              type="button"
              @click="scrollToPoint(point.id)"
              class="book-fore-edge-tab"
              :class="{
                'is-active': activePointId === point.id
              }"
              :title="point.name"
            >
              <span>§ {{ idx + 1 }}</span>
            </button>
          </nav>
        </template>
      </StudyBookChassis>
    </div>
  </div>
</template>

<style scoped>
@reference "../../index.css";

/* 页眉与页脚 */
.book-page-header {
  flex-shrink: 0;
  height: 26px;
  border-bottom: 1px solid var(--border-subtle);
  padding-bottom: 4px;
  margin-bottom: 12px;
}

.book-running-head {
  font-size: 11px;
  font-family: serif;
  color: var(--text-muted);
  letter-spacing: 0.08em;
}

.book-page-footer {
  flex-shrink: 0;
  height: 28px;
  border-top: 1px solid var(--border-subtle);
  padding-top: 6px;
  margin-top: 12px;
}

.book-page-number {
  font-size: 11px;
  font-family: serif;
  color: var(--text-muted);
  letter-spacing: 0.15em;
}

/* 学术页边批注 (Marginalia) */
.book-marginalia {
  display: flex;
  gap: 8px;
  padding: 6px 8px;
  background-color: var(--bg-card-subtle);
  border: 1px solid var(--border-subtle);
  border-radius: 2px;
  margin-top: 6px;
}

.book-marginalia-line {
  width: 2px;
  background-color: var(--color-accent);
  opacity: 0.7;
}

.book-marginalia-text {
  flex: 1;
  font-size: 11px;
  line-height: 1.5;
}

/* 操作按键 (克制微角) */
.book-action-btn {
  padding: 7px 16px;
  font-size: 12px;
  font-weight: 700;
  border-radius: 2px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  transition: all 0.15s ease;
  border: 1px solid transparent;
}

.book-action-btn.is-verify {
  background-color: var(--color-accent);
  color: #FFFFFF;
}

:global([data-theme="dark"]) .book-action-btn.is-verify,
:global(.dark) .book-action-btn.is-verify {
  background-color: #D4A244;
  color: #120D09;
  font-weight: 800;
  box-shadow: 0 2px 8px rgba(212, 162, 68, 0.25);
}

.book-action-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* 书本右侧切口索引标签 (Fore-edge Thumb Index) */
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
  border-radius: 0 2px 2px 0;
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
</style>
