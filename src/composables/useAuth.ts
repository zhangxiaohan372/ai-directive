import { ref, computed } from 'vue';
import { sound } from '../utils/audio';
import {
  AUTH_TOKEN_KEY,
  AUTH_USER_KEY,
  LEGACY_AUTH_TOKEN_KEY,
  LEGACY_AUTH_USER_KEY,
  getStoredAuthToken,
  onUnauthorized,
} from '../utils/request';
import { login, register, getCurrentUser, type LoginResponse, type UserData } from '../api/auth';

export interface StudentUser {
  id: string;
  badgeNo: string;
  name: string;
  title: string;
  clearanceLevel: string;
  station: string;
  initials: string;
}

export type DetectiveUser = StudentUser;

function parseStoredUser(): StudentUser | null {
  if (typeof localStorage === 'undefined') return null;
  const raw = localStorage.getItem(AUTH_USER_KEY) || localStorage.getItem(LEGACY_AUTH_USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StudentUser;
  } catch {
    return null;
  }
}

const token = ref<string | null>(getStoredAuthToken());
const currentUser = ref<StudentUser | null>(parseStoredUser());

export type AuthStatus = 'authenticated' | 'expired_401' | 'unauthenticated';

const authStatus = ref<AuthStatus>(
  token.value && currentUser.value ? 'authenticated' : 'unauthenticated'
);

const expiredReason = ref<string>('');
const isLoginModalOpen = ref<boolean>(false);

function buildStudentUser(userObj: UserData, fallbackUsername: string): StudentUser {
  const resolvedId = String(userObj.id ?? userObj.userId ?? userObj.uid ?? Date.now());
  const resolvedBadgeNo = String(
    userObj.username || userObj.userName || userObj.account || userObj.badgeNo || fallbackUsername
  );
  const resolvedName = String(
    userObj.nickname ||
      userObj.nickName ||
      userObj.name ||
      userObj.realName ||
      userObj.username ||
      userObj.userName ||
      fallbackUsername
  );
  const resolvedEmail = String(
    userObj.email || userObj.mail || userObj.dept || userObj.department || '墨简学社 · 研习本部'
  );
  const statusVal = userObj.status;
  const isSenior = statusVal === 1 || statusVal === undefined || statusVal === null;
  const safeInitials = (
    resolvedName.trim().charAt(0) ||
    fallbackUsername.charAt(0) ||
    '学'
  ).toUpperCase();

  return {
    id: resolvedId,
    badgeNo: resolvedBadgeNo,
    name: resolvedName,
    title: isSenior ? '特约学者 / 高级研修员' : '研读学员',
    clearanceLevel: isSenior ? 'LEVEL-IV [全权研阅]' : 'LEVEL-II [常规讲义研习]',
    station: resolvedEmail,
    initials: safeInitials,
  };
}

function applyAuthResponse(res: LoginResponse, fallbackUsername: string): boolean {
  const rawData = res.data;
  const nestedUser =
    rawData && typeof rawData === 'object'
      ? (rawData as any).user || (rawData as any).userInfo || (rawData as any).principal
      : null;

  const userObj: UserData =
    nestedUser && typeof nestedUser === 'object'
      ? nestedUser
      : rawData && typeof rawData === 'object'
        ? (rawData as UserData)
        : {};

  let authToken = '';
  if (typeof rawData === 'string' && rawData.trim()) {
    authToken = rawData.trim();
  } else if (rawData && typeof rawData === 'object') {
    authToken =
      (rawData as any).token ||
      (rawData as any).accessToken ||
      (rawData as any).jwt ||
      (rawData as any).tokenValue ||
      (nestedUser && ((nestedUser as any).token || (nestedUser as any).accessToken)) ||
      '';
  }

  if (!authToken) {
    return false;
  }

  const customUser = buildStudentUser(userObj, fallbackUsername);
  token.value = authToken;
  currentUser.value = customUser;
  authStatus.value = 'authenticated';
  expiredReason.value = '';
  localStorage.setItem(AUTH_TOKEN_KEY, authToken);
  localStorage.setItem(AUTH_USER_KEY, JSON.stringify(customUser));
  localStorage.removeItem(LEGACY_AUTH_TOKEN_KEY);
  localStorage.removeItem(LEGACY_AUTH_USER_KEY);
  isLoginModalOpen.value = false;
  return true;
}

const trigger401 = (reason?: string) => {
  sound.playHeartbeatTick();
  authStatus.value = 'expired_401';
  expiredReason.value = reason || '研学身份认证凭证已过期，请重新核验登录 (HTTP 401 Unauthorized)。';
  token.value = null;
  currentUser.value = null;
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(AUTH_USER_KEY);
  localStorage.removeItem(LEGACY_AUTH_TOKEN_KEY);
  localStorage.removeItem(LEGACY_AUTH_USER_KEY);
  isLoginModalOpen.value = true;
};

// 自动侦听全局 HTTP 请求层 401 拦截器
onUnauthorized((reason) => {
  trigger401(reason);
});

let sessionVerifiedOnce = false;

export function useAuth() {
  const isAuthenticated = computed(
    () => authStatus.value === 'authenticated' && !!currentUser.value && !!token.value
  );
  const is401Expired = computed(() => authStatus.value === 'expired_401');

  const verifySession = async (): Promise<boolean> => {
    if (!token.value) {
      authStatus.value = 'unauthenticated';
      return false;
    }
    if (sessionVerifiedOnce && currentUser.value) {
      return true;
    }
    try {
      const userData = await getCurrentUser({ skipErrorHandler: true });
      if (userData && (userData.id || userData.username)) {
        const refreshed = buildStudentUser(userData, currentUser.value?.badgeNo || 'student');
        currentUser.value = refreshed;
        authStatus.value = 'authenticated';
        localStorage.setItem(AUTH_USER_KEY, JSON.stringify(refreshed));
        sessionVerifiedOnce = true;
        return true;
      }
      return false;
    } catch {
      // Token 失效或已过期，静默清理本地缓存，由页面按需引导登录
      token.value = null;
      currentUser.value = null;
      authStatus.value = 'unauthenticated';
      localStorage.removeItem(AUTH_TOKEN_KEY);
      localStorage.removeItem(AUTH_USER_KEY);
      localStorage.removeItem(LEGACY_AUTH_TOKEN_KEY);
      localStorage.removeItem(LEGACY_AUTH_USER_KEY);
      sessionVerifiedOnce = false;
      return false;
    }
  };

  const loginWithCredentials = async (
    username: string,
    passcode: string
  ): Promise<{ success: boolean; message: string }> => {
    sound.playPaperRustle();

    const cleanUsername = username.trim();
    const cleanPassword = passcode.trim();

    if (!cleanUsername) {
      return { success: false, message: '请输入用户名 / 账号' };
    }
    if (!cleanPassword) {
      return { success: false, message: '请输入登录口令' };
    }

    try {
      const res = await login({ username: cleanUsername, password: cleanPassword });
      const isSuccess = Boolean(
        res && (res.code === 200 || res.code === 0 || (res as any).success === true)
      );

      if (isSuccess && applyAuthResponse(res, cleanUsername)) {
        sessionVerifiedOnce = true;
        sound.playClueFound();
        return { success: true, message: res.msg || '身份核验通过，欢迎登录！' };
      }
      return { success: false, message: res?.msg || '用户名或密码错误' };
    } catch (apiErr: any) {
      return { success: false, message: apiErr.message || '登录请求失败，请检查后端服务连接' };
    }
  };

  const registerUser = async (
    username: string,
    passcode: string,
    nickname?: string
  ): Promise<{ success: boolean; message: string }> => {
    sound.playPaperRustle();
    const cleanUser = username.trim();
    const cleanPass = passcode.trim();
    if (!cleanUser || cleanPass.length < 4) {
      return { success: false, message: '通行口令长度至少需为 4 位。' };
    }
    try {
      const res = await register({
        username: cleanUser,
        password: cleanPass,
        nickname: nickname?.trim() || undefined,
      });
      if (res && (res.code === 200 || res.code === 0 || (res as any).success === true)) {
        // 后端注册直接签发 JWT 时自动登录并关闭弹窗
        if (applyAuthResponse(res, cleanUser)) {
          sessionVerifiedOnce = true;
          sound.playClueFound();
          return { success: true, message: '学籍登记成功，已自动登录并同步讲义库！' };
        }
        return { success: true, message: res.msg || '学籍凭证登记成功，请立即核验登录！' };
      }
      return { success: false, message: res?.msg || '登记失败，请核对输入信息' };
    } catch (e: any) {
      return { success: false, message: e.message || '注册请求失败，请检查服务连接。' };
    }
  };

  const logout = () => {
    sound.playPaperRustle();
    token.value = null;
    currentUser.value = null;
    authStatus.value = 'unauthenticated';
    sessionVerifiedOnce = false;
    expiredReason.value = '您已安全封存研习讲义档案并主动注销学籍会话。';
    localStorage.removeItem(AUTH_TOKEN_KEY);
    localStorage.removeItem(AUTH_USER_KEY);
    localStorage.removeItem(LEGACY_AUTH_TOKEN_KEY);
    localStorage.removeItem(LEGACY_AUTH_USER_KEY);
    isLoginModalOpen.value = true;
  };

  const openLogin = () => {
    sound.playPaperRustle();
    isLoginModalOpen.value = true;
  };

  const closeLogin = () => {
    isLoginModalOpen.value = false;
  };

  return {
    currentUser,
    token,
    authStatus,
    isAuthenticated,
    is401Expired,
    expiredReason,
    isLoginModalOpen,
    trigger401,
    verifySession,
    loginWithCredentials,
    registerUser,
    logout,
    openLogin,
    closeLogin,
  };
}
