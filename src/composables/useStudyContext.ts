import { ref, computed } from 'vue';
import { listCourses, type CourseItem } from '../api/courses';
import { listMaterials, type MaterialSummary } from '../api/materials';

export const STUDY_CONTEXT_STORAGE_PREFIX = 'doculearn_study_context_v1';
const MAX_RECENT_MATERIALS = 6;

export interface PersistedStudyContext {
  userId: string;
  activeCourseId: number | null;
  activeMaterialId: number | null;
  activeKnowledgeId: number | null;
  recentMaterialIds: number[];
  updatedAt: number;
}

// ── 模块级全局单例状态（与 useAuth / useTheme 保持一致架构） ──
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
    // 忽略浏览器隐私模式配额异常
  }
}

export function pickDefaultMaterial(list: MaterialSummary[]): MaterialSummary | null {
  if (list.length === 0) return null;
  const inProgress = list.find(
    (m) => m.knowledgeCount > 0 && Number(m.masteryRate ?? 0) > 0 && Number(m.masteryRate ?? 0) < 100
  );
  if (inProgress) return inProgress;

  const sortedByDensity = [...list].sort(
    (a, b) => (b.knowledgeCount || 0) - (a.knowledgeCount || 0) || (b.wordCount || 0) - (a.wordCount || 0)
  );
  return sortedByDensity[0] || list[0] || null;
}

function reconcileActiveSelection() {
  const matMap = new Map(materials.value.map((m) => [m.id, m]));
  const courseSet = new Set(courses.value.map((c) => c.id));

  // 清理已失效的历史最近记录
  recentMaterialIds.value = recentMaterialIds.value
    .filter((id) => matMap.has(id))
    .slice(0, MAX_RECENT_MATERIALS);

  // 1. 当前讲义仍有效 -> 强制对齐其所属课程
  if (activeMaterialId.value !== null && matMap.has(activeMaterialId.value)) {
    const matched = matMap.get(activeMaterialId.value)!;
    activeCourseId.value = matched.courseId;
    if (!recentMaterialIds.value.includes(matched.id)) {
      recentMaterialIds.value = [matched.id, ...recentMaterialIds.value].slice(0, MAX_RECENT_MATERIALS);
    }
    persistContext();
    return;
  }

  // 2. 当前讲义已失效，但当前课程仍存在（包括用户主动切到了空课程如计算机网络）
  if (activeCourseId.value !== null && courseSet.has(activeCourseId.value)) {
    const inCourse = materials.value.filter((m) => m.courseId === activeCourseId.value);
    if (inCourse.length > 0) {
      const recentInCourse = recentMaterialIds.value.find((id) => matMap.get(id)?.courseId === activeCourseId.value);
      activeMaterialId.value = recentInCourse ?? inCourse[0].id;
    } else {
      activeMaterialId.value = null;
    }
    activeKnowledgeId.value = null;
    persistContext();
    return;
  }

  // 3. 若历史最近列表仍有有效讲义，优先恢复最近一本
  if (recentMaterialIds.value.length > 0) {
    const recentMat = matMap.get(recentMaterialIds.value[0])!;
    activeMaterialId.value = recentMat.id;
    activeCourseId.value = recentMat.courseId;
    activeKnowledgeId.value = null;
    persistContext();
    return;
  }

  // 4. 首次访问或数据重置 -> 兜底挑选推荐默认讲义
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
      catalogError.value = err?.message || '同步全局课程与讲义目录失败';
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
    const matsInCourse = materials.value.filter((m) => m.courseId === courseId);
    if (matsInCourse.length > 0) {
      const recentMatch = recentMaterialIds.value.find((id) =>
        matsInCourse.some((m) => m.id === id)
      );
      const nextId = recentMatch ?? matsInCourse[0].id;
      activeMaterialId.value = nextId;
      recentMaterialIds.value = [
        nextId,
        ...recentMaterialIds.value.filter((id) => id !== nextId),
      ].slice(0, MAX_RECENT_MATERIALS);
    } else {
      // 目标课程为空（如刚创建的空课程），显式置空当前讲义，避免跨课错位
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
    materials.value = [summary, ...materials.value];
  }
}

function resetStudyContext() {
  bindUser(null);
}

export function useStudyContext() {
  const activeMaterial = computed<MaterialSummary | null>(() => {
    if (activeMaterialId.value === null) return null;
    return materials.value.find((m) => m.id === activeMaterialId.value) || null;
  });

  const activeCourse = computed<CourseItem | null>(() => {
    const resolvedCourseId = activeMaterial.value?.courseId ?? activeCourseId.value;
    if (resolvedCourseId === null) return null;
    return courses.value.find((c) => c.id === resolvedCourseId) || null;
  });

  const materialsInActiveCourse = computed<MaterialSummary[]>(() => {
    const cid = activeCourse.value?.id ?? activeCourseId.value;
    if (cid === null) return materials.value;
    return materials.value.filter((m) => m.courseId === cid);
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
    catalogLoaded,
    isCatalogLoading,
    catalogError,
    activeCourseId,
    activeMaterialId,
    activeKnowledgeId,
    recentMaterialIds,
    activeMaterial,
    activeCourse,
    materialsInActiveCourse,
    recentMaterials,
    courseNameMap,
    bindUser,
    ensureCatalog,
    refreshCatalog: () => ensureCatalog(true),
    setCatalogSnapshot,
    setActiveMaterial,
    setActiveCourse,
    upsertCourse,
    upsertMaterial,
    resetStudyContext,
  };
}
