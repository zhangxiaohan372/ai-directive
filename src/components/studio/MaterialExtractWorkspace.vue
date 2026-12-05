<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue';
import { useRoute } from 'vue-router';
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  Plus,
  Pencil,
  Trash2,
  Save,
  X,
  AlertCircle,
  ShieldCheck,
  BookOpen,
  FileText,
} from 'lucide-vue-next';
import KaTeXFormula from '../common/KaTeXFormula.vue';
import StudyBookChassis from '../common/StudyBookChassis.vue';
import MaterialFileUploadZone, { type FileLoadedPayload } from './MaterialFileUploadZone.vue';
import {
  extractPointsFromText,
  type ExtractedPoint,
  PRESET_MATH_POINTS,
} from './useMaterialExtractor';
import { sound } from '../../utils/audio';
import { useAuth } from '../../composables/useAuth';
import {
  useStudyContext,
  formatChapterTitle,
  formatChapterNo,
} from '../../composables/useStudyContext';
import { createCourse, type CourseItem } from '../../api/courses';
import {
  getMaterialDetail,
  importMarkdownMaterial,
  type MaterialSummary,
  type MaterialDetail,
} from '../../api/materials';
import {
  createKnowledgePoint,
  updateKnowledgePoint,
  deleteKnowledgePoint,
  type KnowledgePointItem,
} from '../../api/knowledge';
import { verifyGrounding } from '../../api/academic';

const props = defineProps<{
  themeMode?: 'dark' | 'light';
}>();

const emit = defineEmits<{
  (e: 'confirmAndStudy', materialId?: number): void;
  (e: 'backToLibrary'): void;
}>();

const route = useRoute();
const { isAuthenticated, openLogin } = useAuth();
const {
  courses,
  materials: existingMaterials,
  activeCourseId: globalActiveCourseId,
  activeMaterialId: globalActiveMaterialId,
  ensureCatalog,
  refreshCatalog,
  setActiveMaterial,
  setActiveCourse,
  upsertCourse,
  upsertMaterial,
} = useStudyContext();
const isDark = computed(() => props.themeMode === 'dark');

// 预设范例文献手稿（仅在切换到「学术范本」时载入，不再误填在空课程下）
const SAMPLE_DOCS = [
  {
    id: 'sample_dp',
    name: '《设计模式 · SOLID 原则速记》',
    fileName: 'solid_principles.md',
    text: `# 面向对象设计核心原则

## 单一职责原则 (SRP)
一个类应该只有一个引起它变化的原因。将不同职责拆分为独立类，能够降低类之间的耦合度，提高系统的可维护性与可读性。

## 开闭原则 (OCP)
软件实体应当对扩展开放，对修改关闭。通过抽象接口与多态机制，新增业务需求时只需扩展新的实现类，无需修改既有稳定代码。

## 依赖倒转原则 (DIP)
高层模块不应该依赖低层模块，二者都应该依赖其抽象；抽象不应该依赖细节，细节应该依赖抽象。针对接口编程而非针对实现编程。

## 里氏代换原则 (LSP)
所有引用基类的地方必须能透明地使用其子类的对象。子类可以扩展父类功能，但不能改变父类原有的语义约定。`,
  },
  {
    id: 'sample_math',
    name: '《高等数学 · 极限理论》',
    fileName: 'calculus_limits.md',
    text: `# 极限理论与连续性精解

## 数列极限定义与 ε-N 语言
设有数列 $\{x_n\}$ 及常数 $a$。若对任意给定的正数 $\\varepsilon$，总存在自然数 $N$，使得当 $n > N$ 时，不等式 $|x_n - a| < \\varepsilon$ 恒成立，则称常数 $a$ 为数列 $\{x_n\}$ 当 $n \\to \\infty$ 时的极限。$N$ 的存在性依赖于 $\\varepsilon$，但不唯一。

## 极限的唯一性与局部保号性
若数列 $\{x_n\}$ 的极限存在，则其极限必然唯一。若 $\\lim_{n \\to \\infty} x_n = a > 0$，则对任意满足 $0 < r < a$ 的常数 $r$，必存在正整数 $N$，当 $n > N$ 时恒有 $x_n > r > 0$。保号性是构造分析学不等式放缩的关键利器。

## 单调有界准则与收敛充要性
任何单调递增且有上界、或单调递减且有下界之实数列必有极限。该准则的本质在于实数完备性公理中的确界存在定理。

## 柯西审敛原理 (Cauchy Criterion)
数列 $\{x_n\}$ 收敛的充分必要条件为：对于任意给定的 $\\varepsilon > 0$，存在正整数 $N$，使得当所有 $n, m > N$ 时，均有 $|x_n - x_m| < \\varepsilon$。`,
  },
];

// ── 后端课程与既有资料状态（课程与讲义目录共享全局上下文） ──
const selectedCourseId = ref<number | null>(null);
const selectedExistingId = ref<number | null>(null);

// 快捷新建课程
const showQuickCourseForm = ref(false);
const quickCourseName = ref('');
const isCreatingCourse = ref(false);

// 左页录入状态
const inputSourceTab = ref<'upload' | 'sample' | 'existing'>('upload');
const selectedDocId = ref('');
const docTitleInput = ref('');
const docFileName = ref('');
const docContentInput = ref('');
const textPreviewMode = ref(false);
// 仅当用户主动上传文件或手输正文时为 true，切换课程时不会误清空用户未保存草稿
const hasCustomDraft = ref(false);

// 后端落库后的当前资料详情（有值表示已连接 MySQL，可直接 CRUD 知识点）
const persistedDetail = ref<MaterialDetail | null>(null);
const previewPoints = ref<ExtractedPoint[]>([]);
const activePointKey = ref<string>('');

// 异步交互反馈
const isImporting = ref(false);
const isLoadingDetail = ref(false);
const statusNotice = ref<string>('');
const statusError = ref<string>('');

// 知识点新增 / 编辑状态
const showAddKpForm = ref(false);
const newKpName = ref('');
const newKpContent = ref('');
const newKpKeywords = ref('');
const newKpParaIdx = ref<number>(0);
const newKpQuote = ref('');
const isSavingKp = ref(false);

const editingKpId = ref<number | null>(null);
const editKpName = ref('');
const editKpContent = ref('');
const editKpQuote = ref('');

// 单个知识点实时溯源校验结果缓存
const kpVerifyMap = ref<Record<number, { verified: boolean; confidence: number; matchedParagraph: number }>>({});

// 按课程统计与过滤讲义
const courseMaterialCountMap = computed(() => {
  const map = new Map<number, number>();
  for (const m of existingMaterials.value) {
    map.set(m.courseId, (map.get(m.courseId) || 0) + 1);
  }
  return map;
});

const sortedCourses = computed<CourseItem[]>(() => {
  return [...courses.value].sort((a, b) => {
    const countDiff =
      (courseMaterialCountMap.value.get(b.id) || 0) -
      (courseMaterialCountMap.value.get(a.id) || 0);
    return countDiff !== 0 ? countDiff : b.id - a.id;
  });
});

const selectedCourse = computed<CourseItem | null>(() => {
  if (selectedCourseId.value === null) return null;
  return courses.value.find((c) => c.id === selectedCourseId.value) || null;
});

const courseMaterials = computed<MaterialSummary[]>(() => {
  const list =
    selectedCourseId.value === null
      ? existingMaterials.value
      : existingMaterials.value.filter((m) => m.courseId === selectedCourseId.value);
  return [...list].sort((a, b) => a.id - b.id);
});

const persistedPoints = computed<KnowledgePointItem[]>(() => persistedDetail.value?.knowledgePoints || []);
const isPersistedMode = computed(() => Boolean(persistedDetail.value && persistedDetail.value.id));
const totalDisplayedCount = computed(() =>
  isPersistedMode.value ? persistedPoints.value.length : previewPoints.value.length
);

function resetToCleanDraft() {
  persistedDetail.value = null;
  selectedExistingId.value = null;
  selectedDocId.value = '';
  docTitleInput.value = '';
  docFileName.value = '';
  docContentInput.value = '';
  previewPoints.value = [];
  activePointKey.value = '';
  hasCustomDraft.value = false;
  showAddKpForm.value = false;
  editingKpId.value = null;
  kpVerifyMap.value = {};
}

async function loadExistingMaterial(materialId: number) {
  if (!materialId) return;
  isLoadingDetail.value = true;
  statusError.value = '';
  statusNotice.value = '';
  try {
    const detail = await getMaterialDetail(materialId);
    persistedDetail.value = detail;
    selectedCourseId.value = detail.courseId;
    selectedExistingId.value = detail.id;
    hasCustomDraft.value = false;
    selectedDocId.value = '';
    docTitleInput.value = detail.title;
    docFileName.value = detail.fileName || `${detail.title}.md`;
    docContentInput.value = (detail.paragraphs || [])
      .map((p) => {
        const heading = p.titlePath?.length ? `## ${p.titlePath.join(' / ')}\n` : '';
        return `${heading}${p.content}`;
      })
      .join('\n\n');
    previewPoints.value = [];
    activePointKey.value = detail.knowledgePoints?.[0] ? `kp-${detail.knowledgePoints[0].id}` : '';
    showAddKpForm.value = false;
    editingKpId.value = null;
    kpVerifyMap.value = {};
    // 同步回写全局当前在读讲义与课程
    setActiveMaterial(detail.id, { courseId: detail.courseId });
    statusNotice.value = `已从数据库载入「${detail.title}」（${detail.paragraphCount} 段 / ${detail.knowledgeCount} 个知识点）。`;
  } catch (err: any) {
    statusError.value = err?.message || '载入资料详情失败';
  } finally {
    isLoadingDetail.value = false;
  }
}

/**
 * 切换所属课程时的联动处理：
 * 1. 若用户有正在编辑的本地草稿，保留草稿仅更新归档课程；
 * 2. 若目标课程已有入库讲义，自动切换至该课讲义并载入首篇；
 * 3. 若目标课程为空（如新建课程），自动清空旧内容并进入该课程的空白上传就绪态。
 */
async function syncWorkspaceForCourse(courseId: number | null, preserveCustomDraft = true) {
  selectedCourseId.value = courseId;
  statusError.value = '';
  const targetCourse = courses.value.find((c) => c.id === courseId) || null;
  const courseLabel = targetCourse ? `「${targetCourse.name}」` : '当前课程';

  // 若用户正在撰写自定义草稿（上传了本地文件或手动输入了内容），切换归档课程时保留草稿
  if (preserveCustomDraft && !isPersistedMode.value && hasCustomDraft.value) {
    selectedExistingId.value = null;
    setActiveCourse(courseId, { autoSelectFirstMaterial: false });
    statusNotice.value = `已将当前草稿的目标归档课程切换至${courseLabel}，点击「后端解析并落库」即可保存到该课程。`;
    return;
  }

  const matsInCourse = existingMaterials.value
    .filter((m) => m.courseId === courseId)
    .sort((a, b) => a.id - b.id);
  if (matsInCourse.length > 0) {
    inputSourceTab.value = 'existing';
    const preferredMat =
      matsInCourse.find((m) => m.id === globalActiveMaterialId.value) || matsInCourse[0];
    selectedExistingId.value = preferredMat.id;
    await loadExistingMaterial(preferredMat.id);
  } else {
    resetToCleanDraft();
    inputSourceTab.value = 'upload';
    setActiveCourse(courseId, { autoSelectFirstMaterial: true });
    statusNotice.value = `《${targetCourse?.name || '本书'}》尚无已录入章节：请上传本地文件、粘贴正文，或切换「学术范本」后点击落库。`;
  }
}

async function handleCourseSelectChange(event: Event) {
  const raw = (event.target as HTMLSelectElement).value;
  const nextId = raw ? Number(raw) : null;
  sound.playPaperRustle();
  await syncWorkspaceForCourse(nextId, true);
}

async function handleExistingSelectChange(event: Event) {
  const raw = (event.target as HTMLSelectElement).value;
  const matId = raw ? Number(raw) : null;
  selectedExistingId.value = matId;
  if (matId) {
    sound.playPaperRustle();
    await loadExistingMaterial(matId);
  }
}

async function switchSourceTab(tab: 'upload' | 'sample' | 'existing') {
  if (inputSourceTab.value === tab) return;
  sound.playPaperRustle();
  inputSourceTab.value = tab;
  statusError.value = '';

  if (tab === 'upload') {
    if (isPersistedMode.value || selectedDocId.value) {
      resetToCleanDraft();
      const label = selectedCourse.value ? `「${selectedCourse.value.name}」` : '当前课程';
      statusNotice.value = `已就绪新讲义录入模式，导入后将归档至${label}。`;
    }
    return;
  }

  if (tab === 'sample') {
    handleSelectSample(SAMPLE_DOCS[0]);
    return;
  }

  if (tab === 'existing') {
    if (courseMaterials.value.length > 0) {
      const currentBelongsToCourse =
        persistedDetail.value && persistedDetail.value.courseId === selectedCourseId.value;
      if (!currentBelongsToCourse) {
        await loadExistingMaterial(courseMaterials.value[0].id);
      }
    } else {
      resetToCleanDraft();
      const label = selectedCourse.value ? `「${selectedCourse.value.name}」` : '当前课程';
      statusNotice.value = `${label}下暂无已入库讲义，可先切回「本地上传」导入首份资料。`;
    }
  }
}

async function loadWorkspaceMeta() {
  if (!isAuthenticated.value) {
    // 未登录时展示一份默认学术范本供预览体验
    inputSourceTab.value = 'sample';
    handleSelectSample(SAMPLE_DOCS[0]);
    return;
  }
  try {
    await ensureCatalog();

    // 优先级 1：URL 显式指定 materialId
    const qMatId = Number(route.query.materialId);
    if (Number.isFinite(qMatId) && qMatId > 0) {
      inputSourceTab.value = 'existing';
      selectedExistingId.value = qMatId;
      await loadExistingMaterial(qMatId);
      return;
    }

    // 优先级 2：URL 显式指定 courseId
    const qCourseId = Number(route.query.courseId);
    if (Number.isFinite(qCourseId) && qCourseId > 0 && courses.value.some((c) => c.id === qCourseId)) {
      await syncWorkspaceForCourse(qCourseId, false);
      return;
    }

    // 优先级 3：全局「当前在读」讲义（与其他 Tab 打开同一本）
    if (globalActiveMaterialId.value && globalActiveMaterialId.value > 0) {
      inputSourceTab.value = 'existing';
      selectedExistingId.value = globalActiveMaterialId.value;
      await loadExistingMaterial(globalActiveMaterialId.value);
      return;
    }

    // 优先级 4：全局「当前课程」（例如空课程）
    if (
      globalActiveCourseId.value &&
      courses.value.some((c) => c.id === globalActiveCourseId.value)
    ) {
      await syncWorkspaceForCourse(globalActiveCourseId.value, false);
      return;
    }

    // 兜底：优先选中首个包含讲义的课程
    const preferredCourse = sortedCourses.value[0] || null;
    if (preferredCourse) {
      await syncWorkspaceForCourse(preferredCourse.id, false);
    } else {
      resetToCleanDraft();
      inputSourceTab.value = 'upload';
    }
  } catch (err: any) {
    statusError.value = err?.message || '加载课程与资料列表失败';
  }
}

async function handleQuickCreateCourse() {
  const name = quickCourseName.value.trim();
  if (!name) return;
  isCreatingCourse.value = true;
  statusError.value = '';
  try {
    const created = await createCourse({ name });
    upsertCourse(created);
    quickCourseName.value = '';
    showQuickCourseForm.value = false;
    await syncWorkspaceForCourse(created.id, true);
    statusNotice.value = `已创建课程「${created.name}」并切换为当前目标课程，可直接上传讲义入库。`;
    sound.playClueFound();
  } catch (err: any) {
    statusError.value = err?.message || '创建课程失败';
  } finally {
    isCreatingCourse.value = false;
  }
}

const handleFileLoaded = (payload: FileLoadedPayload) => {
  selectedDocId.value = 'custom_upload';
  persistedDetail.value = null;
  selectedExistingId.value = null;
  hasCustomDraft.value = true;
  docTitleInput.value = payload.title;
  docFileName.value = payload.fileName;
  docContentInput.value = payload.content;
  previewPoints.value = extractPointsFromText(payload.content);
  const label = selectedCourse.value ? `「${selectedCourse.value.name}」` : '当前课程';
  statusNotice.value = `已读取本地文件「${payload.fileName}」，点击“后端解析并落库”将归档至${label}。`;
  statusError.value = '';
};

const handleFileCleared = () => {
  resetToCleanDraft();
  statusNotice.value = '已清空草稿，可重新选择文件或输入讲义内容。';
};

const handleSelectSample = (sample: (typeof SAMPLE_DOCS)[0]) => {
  sound.playPaperRustle();
  selectedDocId.value = sample.id;
  persistedDetail.value = null;
  selectedExistingId.value = null;
  hasCustomDraft.value = false;
  docTitleInput.value = sample.name;
  docFileName.value = sample.fileName;
  docContentInput.value = sample.text;
  previewPoints.value =
    sample.id === 'sample_math' ? PRESET_MATH_POINTS : extractPointsFromText(sample.text);
  statusNotice.value = '';
  statusError.value = '';
};

const handleDraftInput = () => {
  if (isPersistedMode.value) {
    // 若用户在已入库视图里直接修改正文，转为新草稿态以便重新解析落库
    persistedDetail.value = null;
    selectedExistingId.value = null;
    kpVerifyMap.value = {};
  }
  hasCustomDraft.value = Boolean(docTitleInput.value.trim() || docContentInput.value.trim());
};

// 本地草稿模式下实时同步右侧解构预览
watch(docContentInput, (val) => {
  if (isPersistedMode.value) return;
  if (selectedDocId.value === 'sample_math' && val === SAMPLE_DOCS[1].text) {
    previewPoints.value = PRESET_MATH_POINTS;
    return;
  }
  previewPoints.value = val.trim() ? extractPointsFromText(val) : [];
});

/**
 * 真实调用后端 POST /api/materials/import，将讲义切分段落并提取溯源知识点持久化至 MySQL
 */
async function handleBackendImport(navigateAfter = false) {
  if (!isAuthenticated.value) {
    statusError.value = '请先登录学籍账号后再将讲义导入后端数据库。';
    openLogin();
    return;
  }
  const title = docTitleInput.value.trim();
  const content = docContentInput.value.trim();
  if (!title) {
    statusError.value = '请填写讲义文献书名';
    return;
  }
  if (!content) {
    statusError.value = '文献正文不能为空';
    return;
  }

  sound.playPaperRustle();
  isImporting.value = true;
  statusError.value = '';
  statusNotice.value = '';

  try {
    const detail = await importMarkdownMaterial({
      courseId: selectedCourseId.value ?? undefined,
      title,
      fileName: docFileName.value || `${title}.md`,
      content,
      initializeMastery: true,
    });
    persistedDetail.value = detail;
    selectedCourseId.value = detail.courseId;
    selectedExistingId.value = detail.id;
    hasCustomDraft.value = false;
    inputSourceTab.value = 'existing';
    activePointKey.value = detail.knowledgePoints?.[0] ? `kp-${detail.knowledgePoints[0].id}` : '';
    statusNotice.value = `后端解析入库成功：已归档至课程「${selectedCourse.value?.name || `#${detail.courseId}`}」，共切分 ${detail.paragraphCount} 段并提取 ${detail.knowledgeCount} 个可溯源知识点！`;
    sound.playClueFound();

    // 立即将新落库讲义写入全局目录并设为全站「当前在读」
    upsertMaterial({
      id: detail.id,
      courseId: detail.courseId,
      title: detail.title,
      status: detail.status,
      wordCount: detail.wordCount,
      knowledgeCount: detail.knowledgeCount,
      masteryRate: 0,
    });
    setActiveMaterial(detail.id, { courseId: detail.courseId });
    void refreshCatalog().catch(() => {});

    if (navigateAfter) {
      emit('confirmAndStudy', detail.id);
    }
  } catch (err: any) {
    statusError.value = err?.message || '后端解析入库失败，请检查内容或后端状态';
    sound.playHeartbeatTick();
  } finally {
    isImporting.value = false;
  }
}

async function handleConfirmAndStudy() {
  if (persistedDetail.value?.id) {
    emit('confirmAndStudy', persistedDetail.value.id);
    return;
  }
  await handleBackendImport(true);
}

// ── 知识点 CRUD（直连 /api/knowledge-points） ──
async function handleCreateKp() {
  if (!persistedDetail.value?.id) return;
  const name = newKpName.value.trim();
  if (!name) {
    statusError.value = '请输入新知识点名称';
    return;
  }
  isSavingKp.value = true;
  statusError.value = '';
  try {
    const keywords = newKpKeywords.value
      .split(/[,，、\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const created = await createKnowledgePoint({
      materialId: persistedDetail.value.id,
      name,
      content: newKpContent.value.trim() || undefined,
      keywords: keywords.length > 0 ? keywords : undefined,
      paragraphIndex: Number.isFinite(newKpParaIdx.value) ? newKpParaIdx.value : 0,
      sourceQuote: newKpQuote.value.trim() || undefined,
    });
    persistedDetail.value = {
      ...persistedDetail.value,
      knowledgeCount: persistedDetail.value.knowledgePoints.length + 1,
      knowledgePoints: [...persistedDetail.value.knowledgePoints, created],
    };
    newKpName.value = '';
    newKpContent.value = '';
    newKpKeywords.value = '';
    newKpQuote.value = '';
    showAddKpForm.value = false;
    statusNotice.value = `已新增知识点「${created.name}」并同步至数据库。`;
    sound.playClueFound();
  } catch (err: any) {
    statusError.value = err?.message || '新增知识点失败';
  } finally {
    isSavingKp.value = false;
  }
}

function startEditKp(kp: KnowledgePointItem) {
  editingKpId.value = kp.id;
  editKpName.value = kp.name;
  editKpContent.value = kp.content || '';
  editKpQuote.value = kp.sourceQuote || '';
}

function cancelEditKp() {
  editingKpId.value = null;
}

async function handleSaveEditKp(kpId: number) {
  if (!persistedDetail.value) return;
  const name = editKpName.value.trim();
  if (!name) return;
  isSavingKp.value = true;
  statusError.value = '';
  try {
    const updated = await updateKnowledgePoint(kpId, {
      name,
      content: editKpContent.value.trim(),
      sourceQuote: editKpQuote.value.trim(),
    });
    persistedDetail.value = {
      ...persistedDetail.value,
      knowledgePoints: persistedDetail.value.knowledgePoints.map((item) =>
        item.id === kpId ? { ...item, ...updated, masteryScore: item.masteryScore, mastered: item.mastered } : item
      ),
    };
    editingKpId.value = null;
    statusNotice.value = `已更新知识点「${updated.name}」。`;
    sound.playClueFound();
  } catch (err: any) {
    statusError.value = err?.message || '更新知识点失败';
  } finally {
    isSavingKp.value = false;
  }
}

async function handleDeleteKp(kp: KnowledgePointItem) {
  if (!persistedDetail.value) return;
  isSavingKp.value = true;
  statusError.value = '';
  try {
    await deleteKnowledgePoint(kp.id);
    const nextList = persistedDetail.value.knowledgePoints.filter((item) => item.id !== kp.id);
    persistedDetail.value = {
      ...persistedDetail.value,
      knowledgeCount: nextList.length,
      knowledgePoints: nextList,
    };
    statusNotice.value = `已删除知识点「${kp.name}」并级联清理其掌握度记录。`;
    sound.playPaperRustle();
  } catch (err: any) {
    statusError.value = err?.message || '删除知识点失败';
  } finally {
    isSavingKp.value = false;
  }
}

async function handleVerifyKpGrounding(kp: KnowledgePointItem) {
  if (!persistedDetail.value || !kp.sourceQuote) return;
  sound.playPaperRustle();
  const res = await verifyGrounding({
    materialId: persistedDetail.value.id,
    paragraphIndex: kp.paragraphIndex ?? 0,
    quote: kp.sourceQuote,
    questionTitle: kp.name,
  });
  kpVerifyMap.value[kp.id] = {
    verified: res.verified,
    confidence: res.confidence,
    matchedParagraph: res.matchedParagraph,
  };
}

const scrollToPoint = (key: string) => {
  activePointKey.value = key;
  const el = document.getElementById(`point-card-${key}`);
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
};

onMounted(() => {
  void loadWorkspaceMeta();
});

watch(isAuthenticated, (authed) => {
  if (authed) void loadWorkspaceMeta();
});

// 响应顶部 ActiveStudyBar 切书（包括切到空书如《计算机网络》）
watch(globalActiveCourseId, (nextBookId) => {
  if (!isAuthenticated.value || !nextBookId) return;
  if (selectedCourseId.value === nextBookId) return;
  void syncWorkspaceForCourse(nextBookId, true);
});

// 响应顶部 ActiveStudyBar 换章：无未保存草稿时立即切换工坊展示该章
watch(globalActiveMaterialId, (nextMatId) => {
  if (!isAuthenticated.value || !nextMatId) return;
  if (hasCustomDraft.value && !isPersistedMode.value) return;
  if (persistedDetail.value?.id === nextMatId) return;
  inputSourceTab.value = 'existing';
  selectedExistingId.value = nextMatId;
  void loadExistingMaterial(nextMatId);
});
</script>

<template>
  <div class="relative w-full h-full flex-1 min-h-0 flex flex-col font-serif select-none overflow-hidden py-1.5 sm:py-2 px-2 sm:px-6 max-w-7xl mx-auto">
    <!-- 顶部状态行：面包屑与落库状态 -->
    <div class="flex items-center justify-between pb-1.5 mb-1 text-xs text-theme-muted border-b border-theme-border/40 shrink-0 gap-2">
      <div class="flex items-center gap-2 min-w-0">
        <button
          type="button"
          @click="emit('backToLibrary')"
          class="hover:text-theme-ink transition-colors flex items-center gap-1 cursor-pointer text-theme-muted shrink-0"
        >
          <ChevronLeft class="w-4 h-4" />
          <span>资料库</span>
        </button>
        <span class="text-theme-border/60">/</span>
        <span class="text-theme-ink font-bold truncate">文献解析与知识点管理工坊</span>
        <span
          v-if="selectedCourse"
          class="hidden md:inline px-1.5 py-0.5 text-[11px] font-sans border border-theme-border/60 bg-theme-surface text-theme-secondary shrink-0 max-w-44 truncate"
        >
          {{ selectedCourse.name }}
        </span>
        <span
          v-if="isPersistedMode"
          class="hidden sm:inline px-1.5 py-0.5 text-[11px] font-mono border border-ok/40 bg-ok-bg text-ok shrink-0"
        >
          已落库 #{{ persistedDetail?.id }}
        </span>
      </div>

      <div class="text-xs text-theme-muted font-mono shrink-0">
        {{ isPersistedMode ? '已落库考点：' : '本地预解析：' }}
        <strong class="text-theme-accent font-bold">{{ totalDisplayedCount }}</strong> 处
      </div>
    </div>

    <!-- 反馈状态条 -->
    <div
      v-if="statusError"
      class="mb-1.5 px-3 py-1.5 border border-bad/40 bg-bad-bg/50 text-bad text-xs flex items-center justify-between shrink-0"
    >
      <span class="flex items-center gap-1.5">
        <AlertCircle class="w-3.5 h-3.5 shrink-0" />
        <span>{{ statusError }}</span>
      </span>
      <button type="button" @click="statusError = ''" class="cursor-pointer p-0.5">
        <X class="w-3.5 h-3.5" />
      </button>
    </div>
    <div
      v-else-if="statusNotice"
      class="mb-1.5 px-3 py-1.5 border border-ok/40 bg-ok-bg/40 text-ok text-xs flex items-center justify-between shrink-0"
    >
      <span class="flex items-center gap-1.5">
        <CheckCircle2 class="w-3.5 h-3.5 shrink-0" />
        <span>{{ statusNotice }}</span>
      </span>
      <button type="button" @click="statusNotice = ''" class="cursor-pointer p-0.5">
        <X class="w-3.5 h-3.5" />
      </button>
    </div>

    <!-- 实体书双页工作台 -->
    <div class="flex-1 min-h-0 w-full p-1 sm:p-2 lg:p-3 flex items-center justify-center overflow-hidden">
      <StudyBookChassis :isDark="isDark">
        <!-- 左页眉 -->
        <template #left-header>
          <span class="text-xs font-serif font-bold text-theme-ink tracking-wide">书籍章节录入与归档</span>
          <span class="text-[11px] text-theme-muted font-mono">{{ docContentInput.length }} 字</span>
        </template>

        <!-- 左页主体 -->
        <template #left>
          <div class="space-y-3 text-left">
            <!-- 所属书籍下拉框 + 快捷新建书籍 -->
            <div class="space-y-1">
              <div class="flex items-center justify-between">
                <label class="text-xs font-bold text-theme-ink">所属书籍</label>
                <button
                  v-if="isAuthenticated"
                  type="button"
                  @click="showQuickCourseForm = !showQuickCourseForm"
                  class="text-[11px] text-theme-accent hover:underline cursor-pointer flex items-center gap-0.5"
                >
                  <Plus class="w-3 h-3" />
                  <span>{{ showQuickCourseForm ? '收起新建' : '快捷新建书籍' }}</span>
                </button>
              </div>

              <select
                :value="selectedCourseId ?? ''"
                @change="handleCourseSelectChange"
                class="w-full px-2.5 py-1.5 text-xs font-serif rounded-none border border-theme-border bg-theme-surface text-theme-ink outline-none focus:border-theme-accent"
              >
                <option v-if="sortedCourses.length === 0" value="">默认书籍（登录后可选择或新建）</option>
                <option v-for="c in sortedCourses" :key="c.id" :value="c.id">
                  《{{ c.name }}》 ({{ courseMaterialCountMap.get(c.id) || 0 }} 章)
                </option>
              </select>

              <!-- 快捷新建书籍内联输入 -->
              <div v-if="showQuickCourseForm" class="flex items-center gap-1.5 pt-1">
                <input
                  v-model="quickCourseName"
                  type="text"
                  placeholder="输入新书籍名称..."
                  @keyup.enter="handleQuickCreateCourse"
                  class="flex-1 px-2 py-1 text-xs rounded-none border border-theme-accent/60 bg-theme-surface text-theme-ink outline-none"
                />
                <button
                  type="button"
                  :disabled="isCreatingCourse || !quickCourseName.trim()"
                  @click="handleQuickCreateCourse"
                  class="px-2.5 py-1 text-xs bg-theme-accent text-theme-on-accent font-bold cursor-pointer disabled:opacity-50"
                >
                  {{ isCreatingCourse ? '保存中' : '创建' }}
                </button>
              </div>
            </div>

            <!-- 章节来源切换 -->
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-theme-ink shrink-0">章节操作</span>
              <div class="flex items-center gap-1 text-xs">
                <button
                  type="button"
                  class="px-2.5 py-0.5 border rounded-none transition-colors cursor-pointer"
                  :class="inputSourceTab === 'upload' ? 'border-theme-accent bg-theme-accent text-theme-on-accent font-bold' : 'border-theme-border text-theme-muted hover:text-theme-ink'"
                  @click="switchSourceTab('upload')"
                >
                  新增章节
                </button>
                <button
                  type="button"
                  class="px-2.5 py-0.5 border rounded-none transition-colors cursor-pointer"
                  :class="inputSourceTab === 'sample' ? 'border-theme-accent bg-theme-accent text-theme-on-accent font-bold' : 'border-theme-border text-theme-muted hover:text-theme-ink'"
                  @click="switchSourceTab('sample')"
                >
                  学术范本
                </button>
                <button
                  v-if="isAuthenticated"
                  type="button"
                  class="px-2.5 py-0.5 border rounded-none transition-colors cursor-pointer"
                  :class="inputSourceTab === 'existing' ? 'border-theme-accent bg-theme-accent text-theme-on-accent font-bold' : 'border-theme-border text-theme-muted hover:text-theme-ink'"
                  @click="switchSourceTab('existing')"
                >
                  本书章节 ({{ courseMaterials.length }})
                </button>
              </div>
            </div>

            <!-- 上传区 -->
            <div v-show="inputSourceTab === 'upload'">
              <MaterialFileUploadZone
                @fileLoaded="handleFileLoaded"
                @fileCleared="handleFileCleared"
              />
            </div>

            <!-- 范本选择 -->
            <div v-show="inputSourceTab === 'sample'" class="flex flex-wrap gap-2">
              <button
                v-for="s in SAMPLE_DOCS"
                :key="s.id"
                type="button"
                @click="handleSelectSample(s)"
                class="px-2.5 py-1 text-xs border rounded-none cursor-pointer transition-colors"
                :class="selectedDocId === s.id && !isPersistedMode ? 'border-theme-accent text-theme-accent font-bold bg-theme-surface' : 'border-theme-border text-theme-muted hover:text-theme-ink'"
              >
                {{ s.name }}
              </button>
            </div>

            <!-- 当前课程下已入库资料选择器 -->
            <div v-show="inputSourceTab === 'existing'" class="space-y-1.5">
              <div v-if="courseMaterials.length > 0" class="flex items-center gap-2">
                <select
                  :value="selectedExistingId ?? ''"
                  @change="handleExistingSelectChange"
                  class="flex-1 px-2.5 py-1.5 text-xs font-serif rounded-none border border-theme-border bg-theme-surface text-theme-ink outline-none focus:border-theme-accent"
                >
                  <option value="">请选择本书已入库章节...</option>
                  <option v-for="(m, idx) in courseMaterials" :key="m.id" :value="m.id">
                    {{ formatChapterNo(idx) }} · {{ formatChapterTitle(m.title) }} ({{ m.knowledgeCount }} 考点)
                  </option>
                </select>
                <button
                  type="button"
                  :disabled="!selectedExistingId || isLoadingDetail"
                  @click="selectedExistingId && loadExistingMaterial(selectedExistingId)"
                  class="px-3 py-1.5 text-xs border border-theme-accent bg-theme-accent/15 text-theme-accent font-bold cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {{ isLoadingDetail ? '载入中' : '刷新' }}
                </button>
              </div>
              <div
                v-else
                class="p-2.5 border border-dashed border-theme-border bg-theme-surface/50 text-xs font-sans text-theme-muted flex items-center justify-between gap-2"
              >
                <span>当前课程「{{ selectedCourse?.name || '未选择' }}」暂无已入库讲义。</span>
                <button
                  type="button"
                  @click="switchSourceTab('upload')"
                  class="text-theme-accent font-bold hover:underline cursor-pointer shrink-0"
                >
                  去上传导入
                </button>
              </div>
              <p v-if="courseMaterials.length > 0" class="text-[11px] font-sans text-theme-muted">
                切换讲义会自动加载数据库原文与考点；可在右侧直接执行新增、编辑、删除和溯源校验。
              </p>
            </div>

            <!-- 文献标题输入 -->
            <div class="space-y-1">
              <label class="text-xs text-theme-muted block">讲义文献书名</label>
              <input
                type="text"
                v-model="docTitleInput"
                @input="handleDraftInput"
                :placeholder="selectedCourse ? `输入归属「${selectedCourse.name}」的讲义书名...` : '输入讲义文献书名...'"
                class="w-full px-2.5 py-1.5 text-xs font-serif rounded-none border border-theme-border bg-theme-surface text-theme-ink outline-none focus:border-theme-accent"
              />
            </div>

            <!-- 正文录入区 -->
            <div class="space-y-1">
              <div class="flex items-center justify-between">
                <label class="text-xs text-theme-muted block">文献正文（Markdown / 文本）</label>
                <div class="flex items-center gap-1 text-[11px]">
                  <button
                    type="button"
                    @click="textPreviewMode = false"
                    class="px-2 py-0.5 rounded-none border transition-colors cursor-pointer"
                    :class="!textPreviewMode ? 'border-theme-accent bg-theme-accent/15 text-theme-accent font-bold' : 'border-theme-border text-theme-muted hover:text-theme-ink'"
                  >
                    源码编辑
                  </button>
                  <button
                    type="button"
                    @click="textPreviewMode = true"
                    class="px-2 py-0.5 rounded-none border transition-colors cursor-pointer"
                    :class="textPreviewMode ? 'border-theme-accent bg-theme-accent/15 text-theme-accent font-bold' : 'border-theme-border text-theme-muted hover:text-theme-ink'"
                  >
                    排版预览
                  </button>
                </div>
              </div>

              <textarea
                v-if="!textPreviewMode"
                v-model="docContentInput"
                @input="handleDraftInput"
                rows="8"
                placeholder="录入或粘贴 Markdown 讲义正文（# / ## 标题会自动映射为段落面包屑与考点）..."
                class="w-full p-2.5 text-xs font-serif leading-relaxed rounded-none border border-theme-border bg-theme-surface text-theme-ink outline-none focus:border-theme-accent resize-none scrollbar-kraft"
              />

              <div
                v-else
                class="w-full h-40 p-2.5 text-xs font-serif leading-relaxed rounded-none border border-theme-border bg-theme-surface/70 text-theme-ink overflow-y-auto scrollbar-kraft space-y-2"
              >
                <template v-if="docContentInput.trim()">
                  <div
                    v-for="(para, pIdx) in docContentInput.split('\n\n')"
                    :key="pIdx"
                    class="text-justify leading-relaxed"
                  >
                    <KaTeXFormula :content="para" :richText="true" />
                  </div>
                </template>
                <p v-else class="text-theme-muted font-sans py-6 text-center">
                  暂无正文内容，请先上传讲义文件或切换至源码编辑输入 Markdown。
                </p>
              </div>
            </div>
          </div>

          <!-- 左页底栏：真实调用 POST /api/materials/import -->
          <div class="pt-3 border-t border-theme-border/40 flex items-center justify-between mt-3">
            <span class="text-xs text-theme-muted truncate pr-2">
              归档至「{{ selectedCourse?.name || '默认课程' }}」并持久化至 MySQL
            </span>
            <button
              type="button"
              @click="handleBackendImport(false)"
              :disabled="isImporting || !docContentInput.trim() || !docTitleInput.trim()"
              class="book-action-btn is-verify shrink-0"
            >
              <span>{{ isImporting ? '后端解析入库中...' : '后端解析并落库' }}</span>
              <ArrowRight class="w-3.5 h-3.5" />
            </button>
          </div>
        </template>

        <!-- 左页脚 -->
        <template #left-footer>
          <span class="book-page-number font-serif font-bold text-xs text-theme-muted tracking-widest">· 01 ·</span>
          <span class="text-[11px] text-theme-muted tracking-wider font-serif">文献录入与课程归档页</span>
        </template>

        <!-- 右页眉 -->
        <template #right-header>
          <span class="text-xs text-theme-muted font-serif tracking-widest">
            {{ isPersistedMode ? '数据库考点管理' : '解构预览' }}
          </span>
          <div class="flex items-center gap-2">
            <button
              v-if="isPersistedMode"
              type="button"
              @click="showAddKpForm = !showAddKpForm"
              class="text-xs font-serif font-bold text-theme-accent hover:underline flex items-center gap-1 cursor-pointer"
            >
              <Plus class="w-3.5 h-3.5" />
              <span>{{ showAddKpForm ? '取消新增' : '新增知识点' }}</span>
            </button>
            <span v-else class="text-xs font-serif font-bold text-theme-ink tracking-wide">解构考点与出处核验</span>
          </div>
        </template>

        <!-- 右页主体 -->
        <template #right>
          <!-- 加载态 -->
          <div v-if="isLoadingDetail" class="py-16 text-center space-y-2 text-xs text-theme-muted">
            <p class="font-bold text-theme-ink">正在从数据库载入讲义与考点...</p>
          </div>

          <!-- 真实入库模式：支持完整知识点 CRUD + 实时溯源校验 -->
          <div v-else-if="isPersistedMode && persistedDetail" class="space-y-3 text-left">
            <!-- 新增知识点内联表单 -->
            <div
              v-if="showAddKpForm"
              class="p-3 border border-theme-accent/60 bg-theme-surface space-y-2 text-xs"
            >
              <div class="font-bold text-theme-accent flex items-center justify-between">
                <span>新增数据库知识点 (POST /api/knowledge-points)</span>
                <button type="button" @click="showAddKpForm = false" class="cursor-pointer text-theme-muted">
                  <X class="w-3.5 h-3.5" />
                </button>
              </div>
              <input
                v-model="newKpName"
                type="text"
                placeholder="知识点名称（必填）"
                class="w-full px-2 py-1 border border-theme-border bg-theme-card text-theme-ink outline-none focus:border-theme-accent"
              />
              <textarea
                v-model="newKpContent"
                rows="2"
                placeholder="知识点精炼描述（可选）"
                class="w-full px-2 py-1 border border-theme-border bg-theme-card text-theme-ink outline-none focus:border-theme-accent resize-none"
              />
              <div class="grid grid-cols-2 gap-2">
                <input
                  v-model="newKpKeywords"
                  type="text"
                  placeholder="关键词（逗号分隔）"
                  class="px-2 py-1 border border-theme-border bg-theme-card text-theme-ink outline-none focus:border-theme-accent"
                />
                <select
                  v-model.number="newKpParaIdx"
                  class="px-2 py-1 border border-theme-border bg-theme-card text-theme-ink outline-none focus:border-theme-accent"
                >
                  <option
                    v-for="para in persistedDetail.paragraphs"
                    :key="para.id"
                    :value="para.paragraphIndex"
                  >
                    锚定第 §{{ para.paragraphIndex + 1 }} 段
                  </option>
                </select>
              </div>
              <input
                v-model="newKpQuote"
                type="text"
                placeholder="原文引用金句（用于原文高亮与溯源核验）"
                class="w-full px-2 py-1 border border-theme-border bg-theme-card text-theme-ink outline-none focus:border-theme-accent"
              />
              <div class="flex justify-end">
                <button
                  type="button"
                  :disabled="isSavingKp || !newKpName.trim()"
                  @click="handleCreateKp"
                  class="px-3 py-1 bg-theme-accent text-theme-on-accent font-bold cursor-pointer disabled:opacity-50"
                >
                  {{ isSavingKp ? '保存中...' : '确认入库' }}
                </button>
              </div>
            </div>

            <!-- 真实知识点列表 -->
            <div
              v-for="(kp, idx) in persistedPoints"
              :key="kp.id"
              :id="`point-card-kp-${kp.id}`"
              class="p-3.5 rounded-none border transition-colors bg-theme-surface/70 space-y-2"
              :class="activePointKey === `kp-${kp.id}` ? 'border-theme-accent' : 'border-theme-border/70'"
            >
              <!-- 编辑态 -->
              <div v-if="editingKpId === kp.id" class="space-y-2 text-xs">
                <input
                  v-model="editKpName"
                  type="text"
                  class="w-full px-2 py-1 border border-theme-accent bg-theme-card text-theme-ink font-bold outline-none"
                />
                <textarea
                  v-model="editKpContent"
                  rows="2"
                  placeholder="知识点精解"
                  class="w-full px-2 py-1 border border-theme-border bg-theme-card text-theme-ink outline-none resize-none"
                />
                <input
                  v-model="editKpQuote"
                  type="text"
                  placeholder="原文溯源引文"
                  class="w-full px-2 py-1 border border-theme-border bg-theme-card text-theme-ink outline-none"
                />
                <div class="flex justify-end gap-2">
                  <button
                    type="button"
                    @click="cancelEditKp"
                    class="px-2.5 py-1 border border-theme-border text-theme-muted hover:text-theme-ink cursor-pointer"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    :disabled="isSavingKp"
                    @click="handleSaveEditKp(kp.id)"
                    class="px-2.5 py-1 bg-theme-accent text-theme-on-accent font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Save class="w-3 h-3" />
                    <span>保存</span>
                  </button>
                </div>
              </div>

              <!-- 展示态 -->
              <template v-else>
                <div class="flex items-start justify-between gap-2 text-xs">
                  <div class="flex items-center gap-1.5 font-bold text-theme-ink min-w-0">
                    <span class="text-theme-accent font-mono shrink-0">§ {{ (kp.paragraphIndex ?? idx) + 1 }}.</span>
                    <span class="truncate">{{ kp.name }}</span>
                  </div>
                  <div class="flex items-center gap-1.5 shrink-0">
                    <span
                      class="px-1.5 py-0.5 text-[11px] font-mono border"
                      :class="kp.mastered ? 'border-ok/40 bg-ok-bg text-ok' : 'border-warn/40 bg-warn-bg text-warn'"
                    >
                      {{ Math.round(Number(kp.masteryScore ?? 0)) }}%
                    </span>
                    <button
                      type="button"
                      @click="handleVerifyKpGrounding(kp)"
                      title="调用后端验证引文出处"
                      class="p-1 text-theme-muted hover:text-ok cursor-pointer"
                    >
                      <ShieldCheck class="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      @click="startEditKp(kp)"
                      title="编辑知识点"
                      class="p-1 text-theme-muted hover:text-theme-accent cursor-pointer"
                    >
                      <Pencil class="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      @click="handleDeleteKp(kp)"
                      title="删除知识点"
                      class="p-1 text-theme-muted hover:text-bad cursor-pointer"
                    >
                      <Trash2 class="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <p v-if="kp.content" class="text-xs font-sans text-theme-secondary leading-relaxed">
                  {{ kp.content }}
                </p>

                <div v-if="kp.keywords && kp.keywords.length > 0" class="flex flex-wrap gap-1">
                  <span
                    v-for="kw in kp.keywords"
                    :key="kw"
                    class="px-1.5 py-0.2 text-[11px] border border-theme-border/60 bg-theme-card text-theme-muted"
                  >
                    {{ kw }}
                  </span>
                </div>

                <div v-if="kp.sourceQuote" class="book-marginalia">
                  <div class="book-marginalia-line" />
                  <div class="book-marginalia-text">
                    <span class="font-bold text-theme-ink">原文引文 (第 §{{ (kp.paragraphIndex ?? 0) + 1 }} 段)：</span>
                    <span class="italic text-theme-secondary">“<KaTeXFormula :content="kp.sourceQuote" />”</span>
                  </div>
                </div>

                <!-- 溯源核验反馈 -->
                <div
                  v-if="kpVerifyMap[kp.id]"
                  class="text-[11px] font-mono flex items-center gap-1.5 pt-1"
                  :class="kpVerifyMap[kp.id].verified ? 'text-ok' : 'text-warn'"
                >
                  <CheckCircle2 v-if="kpVerifyMap[kp.id].verified" class="w-3.5 h-3.5" />
                  <AlertCircle v-else class="w-3.5 h-3.5" />
                  <span>
                    {{ kpVerifyMap[kp.id].verified ? '后端溯源校验通过' : '引文匹配度偏低' }} ·
                    命中第 §{{ kpVerifyMap[kp.id].matchedParagraph + 1 }} 段 ·
                    置信度 {{ kpVerifyMap[kp.id].confidence }}%
                  </span>
                </div>
              </template>
            </div>

            <div
              v-if="persistedPoints.length === 0"
              class="py-10 text-center text-xs text-theme-muted space-y-2 border border-dashed border-theme-border/70 bg-theme-surface/40"
            >
              <p>该讲义暂未提取到知识点，可点击右上角「+ 新增知识点」手动添加。</p>
            </div>
          </div>

          <!-- 尚未入库时的本地预览模式（有内容时） -->
          <div v-else-if="previewPoints.length > 0" class="space-y-3.5 text-left">
            <div class="p-2.5 border border-dashed border-theme-accent/50 bg-theme-surface/60 text-xs font-sans text-theme-secondary">
              当前为归属「{{ selectedCourse?.name || '默认课程' }}」的本地草稿实时预览；点击下方「收录讲义并开始答题」或左侧「后端解析并落库」即可调用后端接口切分段落并持久化。
            </div>

            <div
              v-for="(point, idx) in previewPoints"
              :key="point.id"
              :id="`point-card-${point.id}`"
              class="p-3.5 rounded-none border transition-colors bg-theme-surface/70"
              :class="activePointKey === point.id ? 'border-theme-accent' : 'border-theme-border/70'"
            >
              <div class="flex items-center justify-between text-xs mb-2">
                <div class="flex items-center gap-1.5 font-bold text-theme-ink">
                  <span class="text-theme-accent font-mono">§ {{ idx + 1 }}.</span>
                  <span>{{ point.name.replace(/^§\s*\d+\.?\s*/, '') }}</span>
                </div>
                <span class="text-[11px] text-theme-muted">待落库</span>
              </div>

              <div class="book-marginalia">
                <div class="book-marginalia-line" />
                <div class="book-marginalia-text">
                  <span class="font-bold text-theme-ink">依据段落：</span>
                  <span class="italic text-theme-secondary">“<KaTeXFormula :content="point.quoteSnippet" />”</span>
                </div>
              </div>
            </div>
          </div>

          <!-- 空课程 / 空白草稿就绪态 -->
          <div v-else class="py-14 px-4 text-center space-y-3 border border-dashed border-theme-border/80 bg-theme-surface/40">
            <FileText class="w-8 h-8 mx-auto text-theme-accent/70" />
            <div class="space-y-1">
              <h3 class="text-sm font-serif font-bold text-theme-ink">
                {{ selectedCourse ? `课程「${selectedCourse.name}」等待导入讲义` : '等待录入讲义文献' }}
              </h3>
              <p class="text-xs font-sans text-theme-muted max-w-sm mx-auto leading-relaxed">
                在左侧拖拽上传本地文档（Markdown / TXT / DOCX / PDF）或直接输入正文，右侧将实时生成结构化考点预览；点击落库即可写入 MySQL。
              </p>
            </div>
            <div class="pt-1 flex items-center justify-center gap-2">
              <button
                type="button"
                @click="switchSourceTab('sample')"
                class="px-3 py-1.5 text-xs border border-theme-accent/60 bg-theme-accent/10 text-theme-accent font-bold cursor-pointer hover:bg-theme-accent/20 transition-colors"
              >
                载入学术范本试演
              </button>
            </div>
          </div>

          <!-- 底部确认入库并开始作答 -->
          <div class="pt-3 border-t border-theme-border/40 flex items-center justify-between mt-4">
            <span class="text-xs text-theme-muted">
              {{ isPersistedMode ? '已同步至后端，可直接开卷研答' : '将调用后端解析落库后进入研习页' }}
            </span>
            <button
              type="button"
              :disabled="isImporting || (!isPersistedMode && (!docContentInput.trim() || !docTitleInput.trim()))"
              @click="handleConfirmAndStudy"
              class="book-action-btn is-verify"
            >
              <BookOpen class="w-3.5 h-3.5" />
              <span>{{ isPersistedMode ? '进入研习答题' : isImporting ? '入库中...' : '收录讲义并开始答题' }}</span>
              <ArrowRight class="w-3.5 h-3.5" />
            </button>
          </div>
        </template>

        <!-- 右页脚 -->
        <template #right-footer>
          <span class="text-[11px] text-theme-muted tracking-wider font-serif">考点结构化与 CRUD 管理</span>
          <span class="book-page-number font-serif font-bold text-xs text-theme-muted tracking-widest">· 02 ·</span>
        </template>

        <!-- 侧切口标签（最多展示前 10 个防溢出） -->
        <template #fore-edge>
          <nav class="book-fore-edge-tabs hidden xl:flex" aria-label="考点快速索引">
            <template v-if="isPersistedMode">
              <button
                v-for="(kp, idx) in persistedPoints.slice(0, 10)"
                :key="kp.id"
                type="button"
                @click="scrollToPoint(`kp-${kp.id}`)"
                class="book-fore-edge-tab"
                :class="{ 'is-active': activePointKey === `kp-${kp.id}` }"
                :title="kp.name"
              >
                <span>§{{ idx + 1 }}</span>
              </button>
            </template>
            <template v-else>
              <button
                v-for="(point, idx) in previewPoints.slice(0, 10)"
                :key="point.id"
                type="button"
                @click="scrollToPoint(point.id)"
                class="book-fore-edge-tab"
                :class="{ 'is-active': activePointKey === point.id }"
                :title="point.name"
              >
                <span>§{{ idx + 1 }}</span>
              </button>
            </template>
          </nav>
        </template>
      </StudyBookChassis>
    </div>
  </div>
</template>

<style scoped>
@reference "../../index.css";

.book-page-number {
  font-size: 11px;
  font-family: serif;
  color: var(--text-muted);
  letter-spacing: 0.15em;
}

.book-marginalia {
  display: flex;
  gap: 8px;
  padding: 6px 8px;
  background-color: var(--bg-card-subtle);
  border: 1px solid var(--border-subtle);
  border-radius: 0;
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

.book-action-btn {
  padding: 7px 16px;
  font-size: 12px;
  font-weight: 700;
  border-radius: 0;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  transition: all 0.15s ease;
  border: 1px solid transparent;
}

.book-action-btn.is-verify {
  background-color: var(--color-accent);
  color: var(--on-accent);
}

.book-action-btn.is-verify:hover:not(:disabled) {
  background-color: var(--color-accent-hover);
}

.book-action-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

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
  height: 36px;
  background-color: var(--bg-card-subtle);
  border: 1px solid var(--border-strong);
  border-left: none;
  border-radius: 0;
  font-size: 11px;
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
  color: var(--on-accent);
  transform: translateX(4px);
  box-shadow: 3px 3px 6px rgba(0, 0, 0, 0.2);
}
</style>
