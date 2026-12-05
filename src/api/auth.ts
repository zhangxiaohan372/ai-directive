/**
 * 用户认证与账户 API
 * 对接 Spring Boot UserController (/api/users)
 */

import { request, type RequestConfig, type StandardApiResponse } from '../utils/request';

export interface LoginParams {
  username: string;
  password: string;
}

export interface RegisterParams {
  username: string;
  password: string;
  nickname?: string;
  email?: string;
}

export interface UserData {
  id?: number | string;
  username?: string;
  userName?: string;
  nickname?: string;
  nickName?: string;
  name?: string;
  email?: string;
  status?: number;
  token?: string;
  accessToken?: string;
  createTime?: string;
  updateTime?: string;
  [key: string]: any;
}

export interface LoginPayload {
  token: string;
  user: UserData;
}

export interface LoginResponse {
  code: number;
  msg?: string;
  data: LoginPayload | UserData | string | null;
  [key: string]: any;
}

export interface HealthCheckResult {
  status: string;
  geminiConfigured: boolean;
  roomsCount: number;
  timestamp: string;
}

/**
 * 用户登录接口
 * POST /api/users/login
 */
export function login(params: LoginParams): Promise<LoginResponse> {
  return request.post<LoginResponse>('/users/login', params, { skipAuth: true });
}

/**
 * 用户注册接口
 * POST /api/users/register
 */
export function register(params: RegisterParams): Promise<LoginResponse> {
  return request.post<LoginResponse>('/users/register', params, { skipAuth: true });
}

/**
 * 获取当前登录用户脱敏信息
 * GET /api/users/me
 */
export async function getCurrentUser(config?: RequestConfig): Promise<UserData> {
  const res = await request.get<StandardApiResponse<UserData>>('/users/me', config);
  return res.data;
}

/**
 * 按 ID 查询用户脱敏信息
 * GET /api/users/{id}
 */
export async function getUserById(id: number): Promise<UserData> {
  const res = await request.get<StandardApiResponse<UserData>>(`/users/${id}`);
  return res.data;
}

/**
 * 兼容别名导出
 */
export const loginApi = login;
export const registerApi = register;

/**
 * 触发 401 鉴权测试接口
 */
export function test401Api(): Promise<any> {
  return request.get('/mastery/overview', { skipAuth: true });
}

/**
 * 兼容旧版健康检查调用
 */
export function checkHealthApi(): Promise<HealthCheckResult> {
  return request.get<HealthCheckResult>('/health', undefined, { skipAuth: true });
}
