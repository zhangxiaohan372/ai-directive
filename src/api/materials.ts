/**
 * 学习资料、原文段落与出处溯源校验 API
 * 对接 Spring Boot MaterialController & MaterialParagraphController (/api/materials)
 */

import { request, type StandardApiResponse } from '../utils/request';
import type { KnowledgePointItem } from './knowledge';

export interface MaterialSummary {
  id: number;
  courseId: number;
  title: string;
  status: 'UPLOADED' | 'EXTRACTING' | 'READY' | 'FAILED' | string;
  wordCount: number;
  knowledgeCount: number;
  masteryRate: number;
}

export interface MaterialParagraphItem {
  id: number;
  materialId: number;
  /** 0-based 段落序号 */
  paragraphIndex: number;
  content: string;
  wordCount: number;
  titlePath: string[];
  createTime?: string;
}

export interface MaterialDetail {
  id: number;
  userId: number;
  courseId: number;
  title: string;
  fileName?: string | null;
  wordCount: number;
  status: string;
  fileUrl?: string | null;
  paragraphCount: number;
  knowledgeCount: number;
  masteryRate: number;
  createTime?: string;
  paragraphs: MaterialParagraphItem[];
  knowledgePoints: KnowledgePointItem[];
}

export interface MaterialImportPayload {
  courseId?: number;
  title: string;
  fileName?: string;
  fileUrl?: string;
  content: string;
  initializeMastery?: boolean;
}

export interface MaterialParagraphCreatePayload {
  paragraphIndex?: number;
  content: string;
  wordCount?: number;
  titlePath?: string[];
}

/**
 * 获取当前学员学习资料列表（可按课程 ID 筛选）
 * GET /api/materials?courseId=
 */
export async function listMaterials(courseId?: number): Promise<MaterialSummary[]> {
  const params = courseId !== undefined && courseId !== null ? { courseId } : undefined;
  const res = await request.get<StandardApiResponse<MaterialSummary[]>>('/materials', params);
  return Array.isArray(res?.data) ? res.data : [];
}

/**
 * 获取单份资料完整详情（含原文段落 + 知识点 + 当前学员掌握度）
 * GET /api/materials/{id}
 */
export async function getMaterialDetail(id: number): Promise<MaterialDetail> {
  const res = await request.get<StandardApiResponse<MaterialDetail>>(`/materials/${id}`);
  return res.data;
}

/**
 * 导入 Markdown / 纯文本讲义并自动切分段落、提取溯源知识点入库
 * POST /api/materials/import
 */
export async function importMarkdownMaterial(
  payload: MaterialImportPayload
): Promise<MaterialDetail> {
  const res = await request.post<StandardApiResponse<MaterialDetail>>(
    '/materials/import',
    payload
  );
  return res.data;
}

/**
 * 按段落序号升序获取资料原文段落
 * GET /api/materials/{materialId}/paragraphs
 */
export async function listParagraphs(materialId: number): Promise<MaterialParagraphItem[]> {
  const res = await request.get<StandardApiResponse<MaterialParagraphItem[]>>(
    `/materials/${materialId}/paragraphs`
  );
  return Array.isArray(res?.data) ? res.data : [];
}

/**
 * 按 0-based 序号获取单条原文段落
 * GET /api/materials/{materialId}/paragraphs/{paragraphIndex}
 */
export async function getParagraphByIndex(
  materialId: number,
  paragraphIndex: number
): Promise<MaterialParagraphItem> {
  const res = await request.get<StandardApiResponse<MaterialParagraphItem>>(
    `/materials/${materialId}/paragraphs/${paragraphIndex}`
  );
  return res.data;
}

/**
 * 批量覆盖资料段落
 * POST /api/materials/{materialId}/paragraphs/batch
 */
export async function replaceParagraphs(
  materialId: number,
  paragraphs: MaterialParagraphCreatePayload[]
): Promise<MaterialParagraphItem[]> {
  const res = await request.post<StandardApiResponse<MaterialParagraphItem[]>>(
    `/materials/${materialId}/paragraphs/batch`,
    paragraphs
  );
  return Array.isArray(res?.data) ? res.data : [];
}

/**
 * 清空资料段落
 * DELETE /api/materials/{materialId}/paragraphs
 */
export async function deleteParagraphs(materialId: number): Promise<void> {
  await request.delete<StandardApiResponse<null>>(`/materials/${materialId}/paragraphs`);
}
