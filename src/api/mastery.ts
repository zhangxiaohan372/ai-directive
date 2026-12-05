/**
 * 学员知识点掌握度分析与记分 API
 * 对接 Spring Boot StudentMasteryController (/api/mastery)
 */

import { request, type StandardApiResponse } from '../utils/request';

export interface MasteryDetailItem {
  masteryId?: number | null;
  userId: number;
  knowledgeId: number;
  knowledgeName: string;
  materialId: number;
  materialTitle: string;
  courseId: number;
  /** 0-based 锚定原文段落序号 */
  paragraphIndex?: number | null;
  sourceQuote?: string | null;
  masteryScore: number;
  mastered: boolean;
  updateTime?: string | null;
}

export interface MasteryOverview {
  totalKnowledgeCount: number;
  masteredCount: number;
  weakCount: number;
  averageMasteryScore: number;
  passRate: number;
  items: MasteryDetailItem[];
  weakPoints: MasteryDetailItem[];
}

export interface StudentMasteryRecord {
  id: number;
  userId: number;
  knowledgeId: number;
  masteryScore: number;
  updateTime?: string;
}

export interface MasteryFilterParams {
  materialId?: number;
  courseId?: number;
  threshold?: number;
}

export interface MasteryUpsertPayload {
  knowledgeId: number;
  masteryScore?: number;
  isCorrect?: boolean;
}

/**
 * 查询当前学员知识点掌握度明细
 * GET /api/mastery?materialId=&courseId=
 */
export async function listMasteryDetails(
  params?: Pick<MasteryFilterParams, 'materialId' | 'courseId'>
): Promise<MasteryDetailItem[]> {
  const cleanParams: Record<string, number> = {};
  if (params?.materialId !== undefined) cleanParams.materialId = params.materialId;
  if (params?.courseId !== undefined) cleanParams.courseId = params.courseId;
  const res = await request.get<StandardApiResponse<MasteryDetailItem[]>>('/mastery', cleanParams);
  return Array.isArray(res?.data) ? res.data : [];
}

/**
 * 查询掌握度分析总览（驱动首页进度环与分析看板）
 * GET /api/mastery/overview?materialId=&courseId=
 */
export async function getMasteryOverview(
  params?: Pick<MasteryFilterParams, 'materialId' | 'courseId'>
): Promise<MasteryOverview> {
  const cleanParams: Record<string, number> = {};
  if (params?.materialId !== undefined) cleanParams.materialId = params.materialId;
  if (params?.courseId !== undefined) cleanParams.courseId = params.courseId;
  const res = await request.get<StandardApiResponse<MasteryOverview>>(
    '/mastery/overview',
    cleanParams
  );
  return (
    res?.data || {
      totalKnowledgeCount: 0,
      masteredCount: 0,
      weakCount: 0,
      averageMasteryScore: 0,
      passRate: 0,
      items: [],
      weakPoints: [],
    }
  );
}

/**
 * 查询低于阈值的薄弱知识点（按掌握度升序）
 * GET /api/mastery/weak?threshold=80&materialId=&courseId=
 */
export async function listWeakPoints(params?: MasteryFilterParams): Promise<MasteryDetailItem[]> {
  const cleanParams: Record<string, number> = {};
  if (params?.threshold !== undefined) cleanParams.threshold = params.threshold;
  if (params?.materialId !== undefined) cleanParams.materialId = params.materialId;
  if (params?.courseId !== undefined) cleanParams.courseId = params.courseId;
  const res = await request.get<StandardApiResponse<MasteryDetailItem[]>>(
    '/mastery/weak',
    cleanParams
  );
  return Array.isArray(res?.data) ? res.data : [];
}

/**
 * 直接更新或按答题结果结算掌握度
 * PUT /api/mastery
 */
export async function upsertMastery(
  payload: MasteryUpsertPayload
): Promise<StudentMasteryRecord> {
  const res = await request.put<StandardApiResponse<StudentMasteryRecord>>('/mastery', payload);
  return res.data;
}

/**
 * 提交答题核验结果并自动加减掌握度
 * POST /api/mastery/record
 */
export async function recordQuizMastery(
  knowledgeId: number,
  isCorrect: boolean
): Promise<StudentMasteryRecord> {
  const res = await request.post<StandardApiResponse<StudentMasteryRecord>>('/mastery/record', {
    knowledgeId,
    isCorrect,
  });
  return res.data;
}

/**
 * 重置当前学员在指定知识点上的掌握度记录
 * DELETE /api/mastery/{knowledgeId}
 */
export async function deleteMastery(knowledgeId: number): Promise<void> {
  await request.delete<StandardApiResponse<null>>(`/mastery/${knowledgeId}`);
}
