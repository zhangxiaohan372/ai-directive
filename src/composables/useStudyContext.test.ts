import test from 'node:test';
import assert from 'node:assert/strict';
import {
  useStudyContext,
  STUDY_CONTEXT_STORAGE_PREFIX,
  formatChapterTitle,
} from './useStudyContext';
import type { CourseItem } from '../api/courses';
import type { MaterialSummary } from '../api/materials';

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
  { id: 24, userId: 1, name: '软件体系结构与设计模式（期末复习）', description: '', coverUrl: null, createTime: '' },
  { id: 26, userId: 1, name: '计算机网络', description: '', coverUrl: null, createTime: '' },
];

// 故意按 id DESC 传入（模拟后端默认返回顺序），验证前端按 id ASC 排成自然章节序
const MOCK_MATERIALS: MaterialSummary[] = [
  {
    id: 36,
    courseId: 24,
    title: '《设计模式课件 · 26_习题》',
    wordCount: 976,
    knowledgeCount: 3,
    masteryRate: 0,
    status: 'READY',
  },
  {
    id: 7,
    courseId: 24,
    title: '《设计模式课件 · 1-1 引言》',
    wordCount: 4305,
    knowledgeCount: 8,
    masteryRate: 50,
    status: 'READY',
  },
  {
    id: 5,
    courseId: 24,
    title: '《设计模式期末复习总笔记》',
    wordCount: 15385,
    knowledgeCount: 30,
    masteryRate: 20,
    status: 'READY',
  },
];

test('books aggregates chapters in natural id ASC order with weighted mastery and clean titles', () => {
  installMockLocalStorage();
  const ctx = useStudyContext();
  ctx.resetStudyContext();
  ctx.bindUser('1');
  ctx.setCatalogSnapshot(MOCK_COURSES, MOCK_MATERIALS);

  assert.equal(ctx.books.value.length, 2);
  const dpBook = ctx.books.value[0];
  assert.equal(dpBook.id, 24);
  assert.equal(dpBook.chapterCount, 3);
  assert.deepEqual(
    dpBook.chapters.map((c) => c.id),
    [5, 7, 36]
  );
  // 加权掌握度：(30*20 + 8*50 + 3*0) / 41 = 1000 / 41 ≈ 24
  assert.equal(dpBook.masteryRate, 24);
  assert.equal(dpBook.totalKnowledgeCount, 41);

  assert.equal(formatChapterTitle('《设计模式课件 · 1-1 引言》'), '1-1 引言');
  assert.equal(formatChapterTitle('《设计模式期末复习总笔记》'), '设计模式期末复习总笔记');
});

test('setActiveChapter and prev/next chapter navigation work seamlessly and persist per user', () => {
  const store = installMockLocalStorage();
  const ctx = useStudyContext();
  ctx.resetStudyContext();
  ctx.bindUser('1');
  ctx.setCatalogSnapshot(MOCK_COURSES, MOCK_MATERIALS);

  // 默认选中按正序排第一的进行中章节 (#5)
  assert.equal(ctx.activeBookId.value, 24);
  assert.equal(ctx.activeChapterId.value, 5);
  assert.equal(ctx.prevChapter.value, null);
  assert.equal(ctx.nextChapter.value?.id, 7);

  // 翻到下一章 (#7)
  ctx.setActiveChapter(7, { knowledgeId: 471 });
  assert.equal(ctx.activeChapterId.value, 7);
  assert.equal(ctx.prevChapter.value?.id, 5);
  assert.equal(ctx.nextChapter.value?.id, 36);

  const saved = JSON.parse(store.get(`${STUDY_CONTEXT_STORAGE_PREFIX}:1`)!);
  assert.equal(saved.activeMaterialId, 7);

  // 模拟刷新页面后恢复到同一本书的同一章 (#7)
  ctx.resetStudyContext();
  ctx.bindUser('1');
  ctx.setCatalogSnapshot(MOCK_COURSES, MOCK_MATERIALS);
  assert.equal(ctx.activeBookId.value, 24);
  assert.equal(ctx.activeChapterId.value, 7);
});

test('setActiveBook switches to empty book cleanly and restores last chapter when switching back', () => {
  installMockLocalStorage();
  const ctx = useStudyContext();
  ctx.resetStudyContext();
  ctx.bindUser('2');
  ctx.setCatalogSnapshot(MOCK_COURSES, MOCK_MATERIALS);

  ctx.setActiveChapter(7);
  // 切到空书 (#26 计算机网络)
  ctx.setActiveBook(26);
  assert.equal(ctx.activeBookId.value, 26);
  assert.equal(ctx.activeChapterId.value, null);
  assert.equal(ctx.chaptersInActiveBook.value.length, 0);

  // 切回 #24，应恢复上次在读的 #7 章节
  ctx.setActiveBook(24);
  assert.equal(ctx.activeBookId.value, 24);
  assert.equal(ctx.activeChapterId.value, 7);
});

test('reconcileActiveSelection recovers cleanly when stored chapter was deleted', () => {
  const store = installMockLocalStorage();
  store.set(
    `${STUDY_CONTEXT_STORAGE_PREFIX}:3`,
    JSON.stringify({
      userId: '3',
      activeCourseId: 999,
      activeMaterialId: 9999,
      activeKnowledgeId: null,
      recentMaterialIds: [9999, 7],
      updatedAt: Date.now(),
    })
  );

  const ctx = useStudyContext();
  ctx.resetStudyContext();
  ctx.bindUser('3');
  ctx.setCatalogSnapshot(MOCK_COURSES, MOCK_MATERIALS);

  assert.equal(ctx.activeChapterId.value, 7);
  assert.equal(ctx.activeBookId.value, 24);
});
