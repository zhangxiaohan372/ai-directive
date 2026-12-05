import test from 'node:test';
import assert from 'node:assert/strict';
import { useStudyContext, STUDY_CONTEXT_STORAGE_PREFIX } from './useStudyContext';
import type { CourseItem } from '../api/courses';
import type { MaterialSummary } from '../api/materials';

// 在 Node 环境提供轻量内存 localStorage
function installMockLocalStorage() {
  const store = new Map<string, string>();
  const mock = {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, val: string) => {
      store.set(key, String(val));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => store.clear(),
  };
  (globalThis as any).localStorage = mock;
  return store;
}

const MOCK_COURSES: CourseItem[] = [
  { id: 24, userId: 1, name: '软件体系结构与设计模式', description: '', coverUrl: null, createTime: '' },
  { id: 25, userId: 1, name: 'Java 全栈架构', description: '', coverUrl: null, createTime: '' },
  { id: 26, userId: 1, name: '计算机网络', description: '', coverUrl: null, createTime: '' },
];

const MOCK_MATERIALS: MaterialSummary[] = [
  {
    id: 5,
    courseId: 24,
    title: '《设计模式期末复习总笔记》',
    wordCount: 15000,
    knowledgeCount: 30,
    masteryRate: 15,
    status: 'READY',
  },
  {
    id: 1,
    courseId: 25,
    title: 'Java 并发编程核心笔记',
    wordCount: 6000,
    knowledgeCount: 3,
    masteryRate: 83,
    status: 'READY',
  },
  {
    id: 3,
    courseId: 25,
    title: 'Spring Boot 3 实战精要',
    wordCount: 8600,
    knowledgeCount: 2,
    masteryRate: 100,
    status: 'READY',
  },
];

test('setActiveMaterial syncs activeCourseId, recentMaterialIds and persists per userId', () => {
  const store = installMockLocalStorage();
  const ctx = useStudyContext();
  ctx.resetStudyContext();
  ctx.bindUser('1');
  ctx.setCatalogSnapshot(MOCK_COURSES, MOCK_MATERIALS);

  // 首次默认挑中进行中的讲义 (#5)
  assert.equal(ctx.activeMaterialId.value, 5);
  assert.equal(ctx.activeCourseId.value, 24);

  // 切换到另一门课程的讲义 (#1)
  ctx.setActiveMaterial(1, { knowledgeId: 99 });
  assert.equal(ctx.activeMaterialId.value, 1);
  assert.equal(ctx.activeCourseId.value, 25);
  assert.equal(ctx.activeKnowledgeId.value, 99);
  assert.deepEqual(ctx.recentMaterialIds.value.slice(0, 2), [1, 5]);

  // 校验持久化内容
  const savedRaw = store.get(`${STUDY_CONTEXT_STORAGE_PREFIX}:1`);
  assert.ok(savedRaw);
  const saved = JSON.parse(savedRaw!);
  assert.equal(saved.activeMaterialId, 1);
  assert.equal(saved.activeCourseId, 25);

  // 模拟刷新页面后重新绑定同一用户，能够恢复同一本讲义
  ctx.resetStudyContext();
  ctx.bindUser('1');
  ctx.setCatalogSnapshot(MOCK_COURSES, MOCK_MATERIALS);
  assert.equal(ctx.activeMaterialId.value, 1);
  assert.equal(ctx.activeCourseId.value, 25);
});

test('setActiveCourse switches to course material or clears activeMaterialId on empty course', () => {
  installMockLocalStorage();
  const ctx = useStudyContext();
  ctx.resetStudyContext();
  ctx.bindUser('2');
  ctx.setCatalogSnapshot(MOCK_COURSES, MOCK_MATERIALS);

  // 切换到空课程 (#26 计算机网络)
  ctx.setActiveCourse(26);
  assert.equal(ctx.activeCourseId.value, 26);
  assert.equal(ctx.activeMaterialId.value, null);
  assert.equal(ctx.activeMaterial.value, null);

  // 切回有资料的课程 (#25)
  ctx.setActiveCourse(25);
  assert.equal(ctx.activeCourseId.value, 25);
  assert.equal(ctx.activeMaterialId.value, 1);
});

test('reconcileActiveSelection recovers cleanly when stored materialId no longer exists', () => {
  const store = installMockLocalStorage();
  store.set(
    `${STUDY_CONTEXT_STORAGE_PREFIX}:3`,
    JSON.stringify({
      userId: '3',
      activeCourseId: 999,
      activeMaterialId: 9999,
      activeKnowledgeId: null,
      recentMaterialIds: [9999, 1],
      updatedAt: Date.now(),
    })
  );

  const ctx = useStudyContext();
  ctx.resetStudyContext();
  ctx.bindUser('3');
  ctx.setCatalogSnapshot(MOCK_COURSES, MOCK_MATERIALS);

  // 9999 已删除，应自动回退到最近记录中有效的 #1
  assert.equal(ctx.activeMaterialId.value, 1);
  assert.equal(ctx.activeCourseId.value, 25);
  assert.deepEqual(ctx.recentMaterialIds.value, [1]);
});
