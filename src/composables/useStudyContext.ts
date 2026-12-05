import { ref, computed } from 'vue';
import { listCourses, type CourseItem } from '../api/courses';
import { listMaterials, type MaterialSummary } from '../api/materials';

export const STUDY_CONTEXT_STORAGE_PREFIX = 'doculearn_study_context_v1';
const MAX_RECENT_MATERIALS = 12;

export interface PersistedStudyContext {
  userId: string;
  activeCourseId: number | null;
  activeMaterialId: number | null;
  activeKnowledgeId: number | null;
  recentMaterialIds: number[];
  updatedAt: number;
}

/**
 * 书籍聚合模型（前端概念：一门课程 t_course = 一本书，其下多份 t_material = 书内章节）
 */
export interface StudyBookSummary {
  id: number;
  title: string;
  description: string;
  /** 按 id 正序排列的有序章节目录 */
  chapters: MaterialSummary[];
  chapterCount: number;
  totalWordCount: number;
  totalKnowledgeCount: number;
  /** 按各章考点数加权计算的整书综合掌握度 (0-100) */
  masteryRate: number;
}

/**
 * 清洗书内章节短标题：去掉书名号及重复课件前缀，让书内目录更像教材目录
 */
export function formatChapterTitle(rawTitle: string): string {
  const cleaned = String(rawTitle || '')
    .trim()
    .replace(/^《+/, '')
    .replace(/》+$/, '')
    .replace(/^设计模式课件\s*[·・\-—]\s*/, '')
    .replace(/^软件体系结构与设计模式\s*[·・\-—]\s*/, '')
    .trim();
  return cleaned || String(rawTitle || '').trim();
}

export function formatChapterNo(index: number): string {
  return String(index + 1).padStart(2, '0');
}

// ── 模块级全局单例状态 ──
const boundUserId = ref<string | null>(null);
const courses = ref<CourseItem[]>([]);
const materials = ref<MaterialSummary[]>([]);
const catalogLoaded = ref(false);
const isCatalogLoading = ref(false);
const catalogError = ref<string | null>(null);

const activeCourseId = ref<number | null>(null);
const activeMaterialId = ref<number | null>(null);
const activeKnowledgeId = ref<number | null>(null);
const recentMaterialIds = ref<number[]>([]);

let inflightCatalogPromise: Promise<void> | null = null;

function storageKeyFor(userId: string): string {
  return `${STUDY_CONTEXT_STORAGE_PREFIX}:${userId}`;
}

function sortChaptersNaturally(list: MaterialSummary[]): MaterialSummary[] {
  return [...list].sort((a, b) => a.id - b.id);
}

function readPersistedContext(userId: string): PersistedStudyContext | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(storageKeyFor(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedStudyContext>;
    return {
      userId,
      activeCourseId:
        typeof parsed.activeCourseId === 'number' && Number.isFinite(parsed.activeCourseId)
          ? parsed.activeCourseId
          : null,
      activeMaterialId:
        typeof parsed.activeMaterialId === 'number' && Number.isFinite(parsed.activeMaterialId)
          ? parsed.activeMaterialId
          : null,
      activeKnowledgeId:
        typeof parsed.activeKnowledgeId === 'number' && Number.isFinite(parsed.activeKnowledgeId)
          ? parsed.activeKnowledgeId
          : null,
      recentMaterialIds: Array.isArray(parsed.recentMaterialIds)
        ? parsed.recentMaterialIds.filter((n): n is number => typeof n === 'number' && n > 0)
        : [],
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

function persistContext() {
  if (typeof localStorage === 'undefined' || !boundUserId.value) return;
  const payload: PersistedStudyContext = {
    userId: boundUserId.value,
    activeCourseId: activeCourseId.value,
    activeMaterialId: activeMaterialId.value,
    activeKnowledgeId: activeKnowledgeId.value,
    recentMaterialIds: recentMaterialIds.value.slice(0, MAX_RECENT_MATERIALS),
    updatedAt: Date.now(),
  };
  try {
    localStorage.setItem(storageKeyFor(boundUserId.value), JSON.stringify(payload));
  } catch {
    // 忽略隐私模式配额异常
  }
}

export function pickDefaultMaterial(list: MaterialSummary[]): MaterialSummary | null {
  if (list.length === 0) return null;
  const ordered = sortChaptersNaturally(list);
  const inProgress = ordered.find(
    (m) => m.knowledgeCount > 0 && Number(m.masteryRate ?? 0) > 0 && Number(m.masteryRate ?? 0) < 100
  );
  if (inProgress) return inProgress;
  return ordered.find((m) => m.knowledgeCount > 0) || ordered[0] || null;
}

function reconcileActiveSelection() {
  const matMap = new Map(materials.value.map((m) => [m.id, m]));
  const courseSet = new Set(courses.value.map((c) => c.id));

  recentMaterialIds.value = recentMaterialIds.value
    .filter((id) => matMap.has(id))
    .slice(0, MAX_RECENT_MATERIALS);

  // 1. 当前章节仍有效 -> 强制对齐其所属书籍
  if (activeMaterialId.value !== null && matMap.has(activeMaterialId.value)) {
    const matched = matMap.get(activeMaterialId.value)!;
    activeCourseId.value = matched.courseId;
    if (!recentMaterialIds.value.includes(matched.id)) {
      recentMaterialIds.value = [matched.id, ...recentMaterialIds.value].slice(0, MAX_RECENT_MATERIALS);
    }
    persistContext();
    return;
  }

  // 2. 当前书籍仍存在（含空书如计算机网络）
  if (activeCourseId.value !== null && courseSet.has(activeCourseId.value)) {
    const inBook = sortChaptersNaturally(
      materials.value.filter((m) => m.courseId === activeCourseId.value)
    );
    if (inBook.length > 0) {
      const recentInBook = recentMaterialIds.value.find(
        (id) => matMap.get(id)?.courseId === activeCourseId.value
      );
      activeMaterialId.value = recentInBook ?? inBook[0].id;
    } else {
      activeMaterialId.value = null;
    }
    activeKnowledgeId.value = null;
    persistContext();
    return;
  }

  // 3. 尝试从最近阅读历史恢复
  if (recentMaterialIds.value.length > 0) {
    const recentMat = matMap.get(recentMaterialIds.value[0])!;
    activeMaterialId.value = recentMat.id;
    activeCourseId.value = recentMat.courseId;
    activeKnowledgeId.value = null;
    persistContext();
    return;
  }

  // 4. 首次访问兜底：优先选中第一章（自然正序）
  const fallback = pickDefaultMaterial(materials.value);
  if (fallback) {
    activeMaterialId.value = fallback.id;
    activeCourseId.value = fallback.courseId;
    recentMaterialIds.value = [fallback.id];
  } else {
    activeMaterialId.value = null;
    activeCourseId.value = courses.value[0]?.id ?? null;
  }
  activeKnowledgeId.value = null;
  persistContext();
}

function bindUser(userId: string | null) {
  const normalized = userId ? String(userId) : null;
  if (boundUserId.value === normalized) return;

  boundUserId.value = normalized;
  courses.value = [];
  materials.value = [];
  catalogLoaded.value = false;
  catalogError.value = null;
  inflightCatalogPromise = null;

  if (!normalized) {
    activeCourseId.value = null;
    activeMaterialId.value = null;
    activeKnowledgeId.value = null;
    recentMaterialIds.value = [];
    return;
  }

  const saved = readPersistedContext(normalized);
  if (saved) {
    activeCourseId.value = saved.activeCourseId;
    activeMaterialId.value = saved.activeMaterialId;
    activeKnowledgeId.value = saved.activeKnowledgeId;
    recentMaterialIds.value = saved.recentMaterialIds;
  } else {
    activeCourseId.value = null;
    activeMaterialId.value = null;
    activeKnowledgeId.value = null;
    recentMaterialIds.value = [];
  }
}

function setCatalogSnapshot(courseList: CourseItem[], materialList: MaterialSummary[]) {
  courses.value = courseList;
  materials.value = materialList;
  catalogLoaded.value = true;
  catalogError.value = null;
  reconcileActiveSelection();
}

async function ensureCatalog(force = false): Promise<void> {
  if (!force && catalogLoaded.value) return;
  if (inflightCatalogPromise) return inflightCatalogPromise;

  isCatalogLoading.value = true;
  catalogError.value = null;

  inflightCatalogPromise = Promise.all([listCourses(), listMaterials()])
    .then(([courseList, materialList]) => {
      setCatalogSnapshot(courseList, materialList);
    })
    .catch((err: any) => {
      catalogError.value = err?.message || '同步全局书籍与章节目录失败';
      throw err;
    })
    .finally(() => {
      isCatalogLoading.value = false;
      inflightCatalogPromise = null;
    });

  return inflightCatalogPromise;
}

function setActiveMaterial(
  materialId: number | null,
  options?: { courseId?: number | null; knowledgeId?: number | null }
) {
  if (materialId === null || !Number.isFinite(materialId) || materialId <= 0) {
    activeMaterialId.value = null;
    activeKnowledgeId.value = null;
    if (options?.courseId !== undefined) {
      activeCourseId.value = options.courseId;
    }
    persistContext();
    return;
  }

  const found = materials.value.find((m) => m.id === materialId);
  activeMaterialId.value = materialId;

  if (options?.courseId !== undefined && options.courseId !== null) {
    activeCourseId.value = options.courseId;
  } else if (found) {
    activeCourseId.value = found.courseId;
  }

  if (options?.knowledgeId !== undefined) {
    activeKnowledgeId.value = options.knowledgeId;
  } else {
    activeKnowledgeId.value = null;
  }

  recentMaterialIds.value = [
    materialId,
    ...recentMaterialIds.value.filter((id) => id !== materialId),
  ].slice(0, MAX_RECENT_MATERIALS);

  persistContext();
}

function setActiveCourse(
  courseId: number | null,
  options?: { autoSelectFirstMaterial?: boolean }
) {
  activeCourseId.value = courseId;
  activeKnowledgeId.value = null;

  if (courseId === null) {
    persistContext();
    return;
  }

  const currentMat = materials.value.find((m) => m.id === activeMaterialId.value);
  if (currentMat && currentMat.courseId === courseId) {
    persistContext();
    return;
  }

  const autoSelect = options?.autoSelectFirstMaterial !== false;
  if (autoSelect) {
    const chaptersInBook = sortChaptersNaturally(
      materials.value.filter((m) => m.courseId === courseId)
    );
    if (chaptersInBook.length > 0) {
      const recentMatch = recentMaterialIds.value.find((id) =>
        chaptersInBook.some((m) => m.id === id)
      );
      const nextId = recentMatch ?? chaptersInBook[0].id;
      activeMaterialId.value = nextId;
      recentMaterialIds.value = [
        nextId,
        ...recentMaterialIds.value.filter((id) => id !== nextId),
      ].slice(0, MAX_RECENT_MATERIALS);
    } else {
      activeMaterialId.value = null;
    }
  }

  persistContext();
}

function upsertCourse(course: CourseItem) {
  const idx = courses.value.findIndex((c) => c.id === course.id);
  if (idx >= 0) {
    courses.value = courses.value.map((c) => (c.id === course.id ? course : c));
  } else {
    courses.value = [course, ...courses.value];
  }
}

function upsertMaterial(summary: MaterialSummary) {
  const idx = materials.value.findIndex((m) => m.id === summary.id);
  if (idx >= 0) {
    materials.value = materials.value.map((m) => (m.id === summary.id ? summary : m));
  } else {
    materials.value = [...materials.value, summary];
  }
}

function resetStudyContext() {
  bindUser(null);
}

export function useStudyContext() {
  // 聚合为以「书（Course）」为单位的实体藏书列表，每本书内部按自然章节序（id ASC）排列
  const books = computed<StudyBookSummary[]>(() => {
    const grouped = new Map<number, MaterialSummary[]>();
    for (const m of materials.value) {
      const arr = grouped.get(m.courseId);
      if (arr) arr.push(m);
      else grouped.set(m.courseId, [m]);
    }

    return courses.value
      .map((c) => {
        const chapters = sortChaptersNaturally(grouped.get(c.id) || []);
        const totalWordCount = chapters.reduce((sum, m) => sum + Number(m.wordCount || 0), 0);
        const totalKnowledgeCount = chapters.reduce(
          (sum, m) => sum + Number(m.knowledgeCount || 0),
          0
        );
        let masteryRate = 0;
        if (totalKnowledgeCount > 0) {
          const weightedSum = chapters.reduce(
            (sum, m) => sum + Number(m.masteryRate || 0) * Number(m.knowledgeCount || 0),
            0
          );
          masteryRate = Math.round(weightedSum / totalKnowledgeCount);
        } else if (chapters.length > 0) {
          masteryRate = Math.round(
            chapters.reduce((sum, m) => sum + Number(m.masteryRate || 0), 0) / chapters.length
          );
        }

        return {
          id: c.id,
          title: c.name,
          description: c.description || '',
          chapters,
          chapterCount: chapters.length,
          totalWordCount,
          totalKnowledgeCount,
          masteryRate,
        };
      })
      .sort(
        (a, b) =>
          b.chapterCount - a.chapterCount ||
          b.totalKnowledgeCount - a.totalKnowledgeCount ||
          a.id - b.id
      );
  });

  const activeMaterial = computed<MaterialSummary | null>(() => {
    if (activeMaterialId.value === null) return null;
    return materials.value.find((m) => m.id === activeMaterialId.value) || null;
  });

  const activeCourse = computed<CourseItem | null>(() => {
    const resolvedCourseId = activeMaterial.value?.courseId ?? activeCourseId.value;
    if (resolvedCourseId === null) return null;
    return courses.value.find((c) => c.id === resolvedCourseId) || null;
  });

  const activeBook = computed<StudyBookSummary | null>(() => {
    const resolvedId = activeMaterial.value?.courseId ?? activeCourseId.value;
    if (resolvedId === null) return null;
    return books.value.find((b) => b.id === resolvedId) || null;
  });

  const chaptersInActiveBook = computed<MaterialSummary[]>(() => {
    return activeBook.value?.chapters || [];
  });

  const activeChapterIndex = computed<number>(() => {
    if (!activeMaterialId.value) return -1;
    return chaptersInActiveBook.value.findIndex((c) => c.id === activeMaterialId.value);
  });

  const prevChapter = computed<MaterialSummary | null>(() => {
    const idx = activeChapterIndex.value;
    return idx > 0 ? chaptersInActiveBook.value[idx - 1] : null;
  });

  const nextChapter = computed<MaterialSummary | null>(() => {
    const idx = activeChapterIndex.value;
    if (idx < 0 || idx >= chaptersInActiveBook.value.length - 1) return null;
    return chaptersInActiveBook.value[idx + 1];
  });

  const recentMaterials = computed<MaterialSummary[]>(() => {
    const matMap = new Map(materials.value.map((m) => [m.id, m]));
    return recentMaterialIds.value
      .map((id) => matMap.get(id))
      .filter((m): m is MaterialSummary => Boolean(m));
  });

  const courseNameMap = computed<Map<number, string>>(() => {
    const map = new Map<number, string>();
    for (const c of courses.value) {
      map.set(c.id, c.name);
    }
    return map;
  });

  return {
    boundUserId,
    courses,
    materials,
    books,
    catalogLoaded,
    isCatalogLoading,
    catalogError,
    // 兼容旧字段名
    activeCourseId,
    activeMaterialId,
    activeKnowledgeId,
    recentMaterialIds,
    activeMaterial,
    activeCourse,
    materialsInActiveCourse: chaptersInActiveBook,
    // 书籍 -> 章节 语义化别名
    activeBookId: activeCourseId,
    activeBook,
    activeChapterId: activeMaterialId,
    activeChapter: activeMaterial,
    chaptersInActiveBook,
    activeChapterIndex,
    prevChapter,
    nextChapter,
    recentMaterials,
    courseNameMap,
    bindUser,
    ensureCatalog,
    refreshCatalog: () => ensureCatalog(true),
    setCatalogSnapshot,
    setActiveMaterial,
    setActiveCourse,
    setActiveBook: setActiveCourse,
    setActiveChapter: setActiveMaterial,
    upsertCourse,
    upsertMaterial,
    resetStudyContext,
  };
}
