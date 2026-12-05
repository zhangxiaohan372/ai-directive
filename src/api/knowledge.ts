/**
 * 知识点管理 API
 * 对接 Spring Boot KnowledgePointController (/api/knowledge-points)
 */

import { request, type StandardApiResponse } from '../utils/request';

export interface KnowledgePointItem {
  id: number;
  materialId: number;
  name: string;
  content?: string | null;
  keywords: string[];
  /** 0-based 锚定原文段落序号 */
  paragraphIndex?: number | null;
  sourceQuote?: string | null;
  masteryScore: number;
  mastered: boolean;
  createTime?: string;
}

export interface KnowledgePointCreatePayload {
  materialId: number;
  name: string;
  content?: string;
  keywords?: string[];
  paragraphIndex?: number | null;
  sourceQuote?: string;
}

export interface KnowledgePointUpdatePayload {
  name?: string;
  content?: string;
  keywords?: string[];
  paragraphIndex?: number | null;
  sourceQuote?: string;
}

/**
 * 查询某资料下的知识点列表（附带当前学员最新掌握度）
 * GET /api/knowledge-points?materialId=
 */
export async function listKnowledgePoints(materialId: number): Promise<KnowledgePointItem[]> {
  const res = await request.get<StandardApiResponse<KnowledgePointItem[]>>('/knowledge-points', {
    materialId,
  });
  return Array.isArray(res?.data) ? res.data : [];
}

/**
 * 获取单个知识点详情
 * GET /api/knowledge-points/{id}
 */
export async function getKnowledgePointDetail(id: number): Promise<KnowledgePointItem> {
  const res = await request.get<StandardApiResponse<KnowledgePointItem>>(
    `/knowledge-points/${id}`
  );
  return res.data;
}

/**
 * 创建单个知识点
 * POST /api/knowledge-points
 */
export async function createKnowledgePoint(
  payload: KnowledgePointCreatePayload
): Promise<KnowledgePointItem> {
  const res = await request.post<StandardApiResponse<KnowledgePointItem>>(
    '/knowledge-points',
    payload
  );
  return res.data;
}

/**
 * 批量幂等覆盖某资料下的全部知识点
 * POST /api/knowledge-points/material/{materialId}/batch
 */
export async function replaceKnowledgePoints(
  materialId: number,
  items: KnowledgePointCreatePayload[]
): Promise<KnowledgePointItem[]> {
  const res = await request.post<StandardApiResponse<KnowledgePointItem[]>>(
    `/knowledge-points/material/${materialId}/batch`,
    items
  );
  return Array.isArray(res?.data) ? res.data : [];
}

/**
 * 更新知识点信息与原文引用锚点
 * PUT /api/knowledge-points/{id}
 */
export async function updateKnowledgePoint(
  id: number,
  payload: KnowledgePointUpdatePayload
): Promise<KnowledgePointItem> {
  const res = await request.put<StandardApiResponse<KnowledgePointItem>>(
    `/knowledge-points/${id}`,
    payload
  );
  return res.data;
}

/**
 * 删除知识点（后端自动级联清理掌握度记录）
 * DELETE /api/knowledge-points/{id}
 */
export async function deleteKnowledgePoint(id: number): Promise<void> {
  await request.delete<StandardApiResponse<null>>(`/knowledge-points/${id}`);
}
