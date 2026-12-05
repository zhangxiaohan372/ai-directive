/**
 * 课程管理 API
 * 对接 Spring Boot CourseController (/api/courses)
 */

import { request, type StandardApiResponse } from '../utils/request';

export interface CourseItem {
  id: number;
  userId: number;
  name: string;
  description?: string | null;
  coverUrl?: string | null;
  createTime?: string;
}

export interface CourseCreatePayload {
  name: string;
  description?: string;
  coverUrl?: string;
}

/**
 * 查询当前学员课程列表
 * GET /api/courses
 */
export async function listCourses(): Promise<CourseItem[]> {
  const res = await request.get<StandardApiResponse<CourseItem[]>>('/courses');
  return Array.isArray(res?.data) ? res.data : [];
}

/**
 * 创建新课程
 * POST /api/courses
 */
export async function createCourse(payload: CourseCreatePayload): Promise<CourseItem> {
  const res = await request.post<StandardApiResponse<CourseItem>>('/courses', payload);
  return res.data;
}
