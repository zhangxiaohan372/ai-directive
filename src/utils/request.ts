/**
 * DocuLearn 全局网络请求层 (基于 Axios)
 * 1. 统一配置 Axios 实例 (BaseURL=/api 走 Vite 代理，15s 超时熔断)
 * 2. 请求拦截器：自动读取共用常量 AUTH_TOKEN_KEY 并注入 Authorization: Bearer <JWT>
 * 3. 响应拦截器：解包 response.data，同时兼容 HTTP 401 与 Spring Boot Result.code !== 200 业务异常
 * 4. 401 权限失效机制：自动广播 triggerUnauthorized 调起重新登录弹窗
 * 5. TypeScript 全量泛型支持
 */

import axios, {
  type AxiosInstance,
  type AxiosRequestConfig,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
  AxiosError,
} from 'axios';

export const AUTH_TOKEN_KEY = 'doculearn_auth_token';
export const AUTH_USER_KEY = 'doculearn_auth_user';
export const LEGACY_AUTH_TOKEN_KEY = 'ai_detective_auth_token';
export const LEGACY_AUTH_USER_KEY = 'ai_detective_auth_user';

export function getStoredAuthToken(): string | null {
  if (typeof localStorage === 'undefined') return null;
  return localStorage.getItem(AUTH_TOKEN_KEY) || localStorage.getItem(LEGACY_AUTH_TOKEN_KEY);
}

// 扩展 Axios 配置参数
export interface RequestConfig<D = any> extends AxiosRequestConfig<D> {
  skipAuth?: boolean;
  skipErrorHandler?: boolean;
}

export interface StandardApiResponse<T = any> {
  success?: boolean;
  code?: number;
  msg?: string;
  data: T;
  error?: string;
  message?: string;
  [key: string]: any;
}

// 统一业务错误模型
export class ApiError extends Error {
  public status: number;
  public code?: number | string;
  public details?: any;

  constructor(message: string, status = 500, code?: number | string, details?: any) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// 全局 401 授权失败侦听器
type UnauthorizedHandler = (reason: string) => void;
const unauthorizedHandlers: Set<UnauthorizedHandler> = new Set();

export function onUnauthorized(handler: UnauthorizedHandler): () => void {
  unauthorizedHandlers.add(handler);
  return () => {
    unauthorizedHandlers.delete(handler);
  };
}

export function triggerUnauthorized(reason = '研学身份认证凭证已过期，请重新核验登录 (HTTP 401 Unauthorized)'): void {
  unauthorizedHandlers.forEach((handler) => {
    try {
      handler(reason);
    } catch (e) {
      console.error('[Axios Request Layer] 401 联动处理失败:', e);
    }
  });
}

// 获取默认 API BaseURL
const defaultBaseUrl =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) || '/api';

// 创建全局底层 Axios 实例
const service: AxiosInstance = axios.create({
  baseURL: defaultBaseUrl,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// 请求拦截器
service.interceptors.request.use(
  (config: InternalAxiosRequestConfig & { skipAuth?: boolean }) => {
    // 规范化 URL 路径，避免 BaseURL 已含 /api 时出现重复 /api/api
    const currentBase = (config.baseURL || service.defaults.baseURL || '').toString().replace(/\/+$/, '');
    if (currentBase.endsWith('/api') && config.url?.startsWith('/api/')) {
      config.url = config.url.replace(/^\/api/, '');
    }

    // 自动挂载 JWT Bearer Token（优先读取 doculearn_auth_token，兼容旧键）
    if (!config.skipAuth) {
      const token = getStoredAuthToken();
      if (token && config.headers) {
        config.headers.set('Authorization', `Bearer ${token}`);
      }
    }
    return config;
  },
  (error: AxiosError) => {
    return Promise.reject(error);
  }
);

// 响应拦截器
service.interceptors.response.use(
  (response: AxiosResponse) => {
    const res = response.data;
    const reqConfig = response.config as RequestConfig | undefined;

    // 兼容 Spring Boot 后端统一 Result<T> 包装（HTTP 200 + 业务 code=401/400/404/409/500）
    if (res && typeof res === 'object' && 'code' in res && res.code !== 200 && res.code !== 0) {
      const bizCode = Number(res.code) || 500;
      const message = res.msg || res.message || res.error || '业务请求失败';

      if (bizCode === 401 && !reqConfig?.skipErrorHandler) {
        triggerUnauthorized(message || '研学身份认证凭证已过期，请重新登录');
      }

      return Promise.reject(new ApiError(message, bizCode, bizCode, res));
    }

    // 自动解包 response.data，方便调用方直接获取业务结果
    return res;
  },
  (error: AxiosError<any>) => {
    const reqConfig = error.config as RequestConfig | undefined;
    const status = error.response?.status || (error.code === 'ECONNABORTED' ? 408 : 500);
    const responseData = error.response?.data;
    const message =
      responseData?.msg ||
      responseData?.error ||
      responseData?.message ||
      (error.code === 'ECONNABORTED' ? '请求超时 (15000ms)，请检查网络连接' : error.message) ||
      '网络请求异常，无法连接至后端服务';

    // HTTP 401 自动触发全局身份失效机制
    if (status === 401 && !reqConfig?.skipErrorHandler) {
      triggerUnauthorized(message || '研学身份核验失效，请重新登录');
    }

    const apiError = new ApiError(
      message,
      status,
      responseData?.code || error.code || status,
      responseData
    );

    return Promise.reject(apiError);
  }
);

// 包装具有泛型返回能力的 request 全局函数
export interface HttpRequestFunction {
  <T = any>(config: RequestConfig): Promise<T>;
  <T = any>(url: string, config?: RequestConfig): Promise<T>;
  get<T = any>(url: string, config?: RequestConfig): Promise<T>;
  get<T = any>(url: string, params?: Record<string, any>, config?: RequestConfig): Promise<T>;
  post<T = any>(url: string, data?: any, config?: RequestConfig): Promise<T>;
  put<T = any>(url: string, data?: any, config?: RequestConfig): Promise<T>;
  delete<T = any>(url: string, config?: RequestConfig): Promise<T>;
  patch<T = any>(url: string, data?: any, config?: RequestConfig): Promise<T>;
  getBaseURL(): string;
  setBaseURL(url: string): void;
  interceptors: typeof service.interceptors;
  axiosInstance: AxiosInstance;
}

const requestHandler = function <T = any>(
  urlOrConfig: string | RequestConfig,
  config?: RequestConfig
): Promise<T> {
  if (typeof urlOrConfig === 'string') {
    return service.request<any, T>({ url: urlOrConfig, ...config }) as unknown as Promise<T>;
  }
  return service.request<any, T>(urlOrConfig) as unknown as Promise<T>;
} as HttpRequestFunction;

// 挂载快捷方法
requestHandler.get = function <T = any>(
  url: string,
  paramsOrConfig?: Record<string, any> | RequestConfig,
  customConfig?: RequestConfig
): Promise<T> {
  if (
    paramsOrConfig &&
    ('params' in paramsOrConfig ||
      'headers' in paramsOrConfig ||
      'skipAuth' in paramsOrConfig ||
      'skipErrorHandler' in paramsOrConfig)
  ) {
    return service.get<any, T>(url, paramsOrConfig as AxiosRequestConfig) as unknown as Promise<T>;
  }
  return service.get<any, T>(url, {
    params: paramsOrConfig,
    ...customConfig,
  }) as unknown as Promise<T>;
};

requestHandler.post = function <T = any>(
  url: string,
  data?: any,
  config?: RequestConfig
): Promise<T> {
  return service.post<any, T>(url, data, config) as unknown as Promise<T>;
};

requestHandler.put = function <T = any>(
  url: string,
  data?: any,
  config?: RequestConfig
): Promise<T> {
  return service.put<any, T>(url, data, config) as unknown as Promise<T>;
};

requestHandler.delete = function <T = any>(url: string, config?: RequestConfig): Promise<T> {
  return service.delete<any, T>(url, config) as unknown as Promise<T>;
};

requestHandler.patch = function <T = any>(
  url: string,
  data?: any,
  config?: RequestConfig
): Promise<T> {
  return service.patch<any, T>(url, data, config) as unknown as Promise<T>;
};

requestHandler.getBaseURL = function (): string {
  return (service.defaults.baseURL as string) || '';
};

requestHandler.setBaseURL = function (url: string): void {
  service.defaults.baseURL = url;
};

requestHandler.interceptors = service.interceptors;
requestHandler.axiosInstance = service;

// 导出单例与兼容默认导出
export const request = requestHandler;
export default request;
