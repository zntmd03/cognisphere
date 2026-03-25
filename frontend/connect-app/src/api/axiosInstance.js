// services/axiosInstance.js
import axios from 'axios';

const axiosInstance = axios.create({
  baseURL: process.env.REACT_APP_API_BASE_URL || "http://127.0.0.1:5000/api",
  withCredentials: true,
});

// Add a request interceptor to include the token in headers
axiosInstance.interceptors.request.use(
  (config) => {
    // Get token from sessionStorage and add to headers
    const token = sessionStorage.getItem('authToken');
    const url = String(config.url || '');
    const isLogout = url.startsWith('/auth/account/logout');
    const isAuthAccount = url.startsWith('/auth/account');

    // 토큰이 있으면 Authorization 헤더 부착
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    /**
     * IMPORTANT:
     * - 계정 전환 시 쿠키 세션이 섞이면 서버가 "이전 세션"으로 인식할 수 있음.
     * - 특히 /auth/account는 "서버가 어떤 유저로 인식하는지"의 기준이 되므로,
     *   logout을 제외하고는 쿠키를 강제로 차단하여 토큰 기반으로만 동작하는지 검증/운영한다.
     *
     * NOTE:
     * - 교차 출처 요청일 때 withCredentials=false면 쿠키가 안 붙는다.
     * - 만약 프록시로 same-origin이 되어버리면 쿠키는 withCredentials와 무관하게 붙을 수 있음
     *   (그 경우 DevTools Network에서 Cookie 헤더로 최종 확인 필요).
     */
    if (isAuthAccount && !isLogout) {
      config.withCredentials = false; // ✅ /auth/account는 항상 쿠키 차단
    } else if (token && !isLogout) {
      config.withCredentials = false; // ✅ 토큰이 있는 일반 요청도 쿠키 차단(로그아웃 제외)
    }

    // fullURL 계산 (로깅/디버깅용)
    const baseURL = config.baseURL || '';
    const fullURL = `${baseURL}${url}`;
    let isCrossSite = undefined;
    try {
      const reqOrigin = new URL(fullURL, window.location.href).origin;
      isCrossSite = reqOrigin !== window.location.origin;
    } catch {
      // ignore
    }
    
    // Debug: Log headers and URL before request is sent
    console.log('Axios Request:', {
      method: config.method?.toUpperCase(),
      url: config.url,
      baseURL: config.baseURL,
      fullURL,
      hasToken: !!token,
      authHeader: config.headers?.Authorization ? 'yes' : 'no',
      withCredentials: config.withCredentials,
      isAuthAccount,
      isLogout,
      isCrossSite,
      headers: config.headers,
      data: config.data
    });
    
    return config;
  },
  (error) => {
    console.error('Axios Request Error:', error);
    return Promise.reject(error);
  }
);

// Add a response interceptor to handle errors
axiosInstance.interceptors.response.use(
  (response) => {
    // /auth/account는 서버가 어떤 유저로 인식하는지 핵심이므로 요약 로그를 추가로 남김
    try {
      const url = String(response?.config?.url || '');
      if (url.startsWith('/auth/account')) {
        const returnedId =
          response?.data?.id ||
          response?.data?.uid ||
          response?.data?.user?.id ||
          response?.data?.user?.uid ||
          null;
        console.log('AUTH/account returned id:', returnedId, {
          url,
          status: response?.status,
          withCredentials: response?.config?.withCredentials,
          authHeader: response?.config?.headers?.Authorization ? 'yes' : 'no',
        });
      }
    } catch {
      // ignore
    }

    // Debug: Log successful response
    console.log('Axios Response Success:', {
      status: response.status,
      statusText: response.statusText,
      url: response.config?.url,
      data: response.data
    });
    return response;
  },
  (error) => {
    // 🔇 정상 취소는 에러 로그 찍지 않기
    const isCanceled =
      error?.code === 'ERR_CANCELED' ||
      error?.name === 'CanceledError' ||
      error?.message === 'canceled';

    if (isCanceled) {
      // 정상 취소: 로그도 최소화하고 재시도/토스트 트리거 금지
      return Promise.reject(error);
    }

    // Debug: Detailed error response logging
    console.error('Axios Response Error:', {
      message: error?.message,
      status: error?.response?.status,
      statusText: error?.response?.statusText,
      data: error?.response?.data,
      url: error?.config?.url
    });
    
    if (error.response && error.response.status === 401) {
      // Handle unauthorized errors globally
      console.error('Unauthorized (401) Response:', error.response.data);
      // Don't show alert here - let individual components handle 401 errors gracefully
      // Components can provide fallback behavior (e.g., default recommendations)
      // Only log for debugging purposes
    }
    // Important: Reject the promise so individual calls can still catch errors
    return Promise.reject(error);
  }
);

export default axiosInstance;
