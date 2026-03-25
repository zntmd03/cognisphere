// src/context/AuthContext.js
import React, { createContext, useState, useContext, useEffect, useRef } from 'react';
import axiosInstance from '../api/axiosInstance';
import {
  updateActiveRole as updateActiveRoleApi,
  getUserInfo,
} from '../api/auth';

const AuthContext = createContext(null);

// 유틸 함수: userData 정규화 및 검증 (role 필드 보존)
const normalizeUser = (u) => {
  if (!u || typeof u !== 'object') return null;
  const id = u.id || u.uid || u.userId;
  if (!id) return null;
  const base = { ...u, id };
  // Ensure role fields for routing
  if (base.active_role !== 'primary' && base.active_role !== 'support') {
    if (base.is_primary) base.active_role = base.active_role || 'primary';
    else if (base.is_support) base.active_role = base.active_role || 'support';
  }
  if (!base.account_type && (base.is_primary || base.is_support)) {
    base.account_type = base.is_primary && base.is_support ? 'both' : base.is_primary ? 'primary' : 'support';
  }
  return base;
};

// userData를 sessionStorage에 안전하게 저장
const saveUserToStorage = (u) => {
  try {
    sessionStorage.setItem('userData', JSON.stringify(u));
  } catch (e) {
    console.warn('AuthContext: failed to write userData', e);
  }
};

// userData를 sessionStorage에서 제거
const clearUserStorage = () => {
  try {
    sessionStorage.removeItem('userData');
  } catch (e) {
    console.warn('AuthContext: failed to clear userData', e);
  }
};

// Helper function to get initial token and user data
const getInitialAuth = () => {
  try {
    const token = sessionStorage.getItem('authToken');
    const userData = sessionStorage.getItem('userData');
    
    // 빈 객체 "{}" 체크
    if (userData === '{}' || userData === 'null') {
      console.warn('AuthContext: Invalid userData in storage (empty object), clearing...');
      clearUserStorage();
      return { token, user: null };
    }
    
    const user = userData ? JSON.parse(userData) : null;
    
    // 파싱된 user도 검증
    const normalized = normalizeUser(user);
    if (user && !normalized) {
      console.warn('AuthContext: Invalid userData in storage (no id), clearing...');
      clearUserStorage();
      return { token, user: null };
    }
    
    console.log('AuthContext: Initial token from storage:', token ? 'Available' : 'Not available');
    console.log('AuthContext: Initial user data from storage:', normalized ? 'Available' : 'Not available');
    
    return { token, user: normalized };
  } catch (e) {
    console.error("Error reading sessionStorage:", e);
    clearUserStorage(); // 파싱 오류 시 storage 정리
    return { token: null, user: null };
  }
};

export const AuthProvider = ({ children }) => {
  const initialAuth = getInitialAuth();
  const [token, setToken] = useState(initialAuth.token);
  const [user, setUser] = useState(initialAuth.user);
  const [isLoading, setIsLoading] = useState(true);
  const prevUserIdRef = useRef(null); // 이전 user ID 추적용

  // Fetch user data from API
  const fetchUserData = async () => {
    try {
      console.log('AuthContext: Fetching user data from API...');
      const response = await axiosInstance.get('/auth/account');
      
      console.log('AuthContext: Full API response:', response);
      console.log('AuthContext: Response data:', response.data);
      
      let userDataFromApi = null;
      
      if (response.data && response.data.user) {
        // API가 {user: {...}} 형식으로 응답하는 경우
        userDataFromApi = response.data.user;
        console.log('AuthContext: User data fetched from API (nested):', userDataFromApi);
      } else if (response.data && (response.data.id || response.data.uid || response.data.userId || response.data.first_name)) {
        // API가 직접 사용자 정보를 반환하는 경우
        userDataFromApi = response.data;
        console.log('AuthContext: User data (direct response):', userDataFromApi);
      } else {
        console.warn('AuthContext: No user data in API response:', response.data);
        // 빈 응답이면 storage 정리
        clearUserStorage();
        setUser(null);
        return;
      }
      
      // userData 검증 및 정규화
      const normalized = normalizeUser(userDataFromApi);
      
      if (!normalized) {
        console.warn('AuthContext: ⚠️ Invalid userData from API/storage. Clearing userData.');
        console.warn('AuthContext: userDataFromApi:', userDataFromApi);
        clearUserStorage();
        setUser(null);
        return;
      }
      
      // 정규화된 userData 저장
      setUser(normalized);
      saveUserToStorage(normalized);
      console.log('AuthContext: ✅ Valid user data saved:', normalized.id);
    } catch (error) {
      console.error('AuthContext: Error fetching user data:', error);
      console.error('AuthContext: Error details:', error.response?.data);
      // Don't clear token on error, just log it
    }
  };

  // User 변경 감지 및 RL 세션 키 정리
  useEffect(() => {
    const currentUserId = user?.id || user?.uid || user?.userId;
    const prevUserId = prevUserIdRef.current;
    
    // User가 변경되었을 때 (이전 user가 있고, 현재 user가 다를 때)
    if (prevUserId && currentUserId && prevUserId !== currentUserId) {
      console.log('[AuthContext] ⚠️ User 변경 감지:', prevUserId, '→', currentUserId);
      console.log('[AuthContext] 이전 계정의 RL 세션 데이터 정리 중...');
      
      // 이전 user의 RL 캐시 정리
      try {
        import('../api/difficultyOrderingService').then(({ default: DifficultyOrderingService }) => {
          DifficultyOrderingService.clearCache(prevUserId);
          console.log('[AuthContext] 이전 계정의 RL 캐시 정리 완료:', prevUserId);
        }).catch(err => {
          console.warn('[AuthContext] RL 캐시 정리 실패:', err);
        });
      } catch (e) {
        console.warn('[AuthContext] DifficultyOrderingService import 실패:', e);
      }
      
      // RL 세션 데이터 정리
      try {
        sessionStorage.removeItem('rl_global_prev');
        sessionStorage.removeItem('rlParams');
        console.log('[AuthContext] RL 세션 데이터 정리 완료');
      } catch (e) {
        console.warn('[AuthContext] 세션 데이터 정리 실패:', e);
      }
    }
    
    // 현재 user ID 저장
    prevUserIdRef.current = currentUserId;
  }, [user]);

  useEffect(() => {
    console.log('AuthContext: useEffect triggered, token:', token ? 'Available' : 'Not available');
    console.log('AuthContext: Current user data:', user);
    
    if (token) {
      // Token exists, set default header for subsequent requests
      console.log('AuthContext: Setting Authorization header with token');
      axiosInstance.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      
      // Persist token in sessionStorage for refresh resilience
      try {
        sessionStorage.setItem('authToken', token);
        console.log('AuthContext: Token saved to sessionStorage');
      } catch (e) {
         console.error("Error writing to sessionStorage:", e);
      }
      
      // Verify header was set correctly
      console.log('AuthContext: Current axios headers:', axiosInstance.defaults.headers.common);
      
      // Fetch user data if token exists but no user data
      if (token && (!user || Object.keys(user).length === 0)) {
        console.log('AuthContext: Token exists but no user data, fetching...');
        fetchUserData();
      } else if (token && user) {
        console.log('AuthContext: Token and user data both exist');
      } else {
        console.log('AuthContext: No token available');
      }
    } else {
      // No token, remove default header and clear storage
      console.log('AuthContext: Removing Authorization header');
      delete axiosInstance.defaults.headers.common['Authorization'];
      
       try {
        sessionStorage.removeItem('authToken');
        sessionStorage.removeItem('userData');
        console.log('AuthContext: Token and user data removed from sessionStorage');
      } catch (e) {
         console.error("Error removing from sessionStorage:", e);
      }
      
      // Verify header was removed
      console.log('AuthContext: Current axios headers after removal:', axiosInstance.defaults.headers.common);
    }
    setIsLoading(false); // Initial check complete
    console.log('AuthContext: Initialization complete');
  }, [token, user]); // Run this effect whenever the token or user state changes

  const login = (newToken, userData = null) => {
    console.log('AuthContext: Login called with token:', newToken ? 'Available' : 'Not available');
    console.log('AuthContext: Login called with user data:', userData);
    
    const normalizedUser = userData ? normalizeUser({
      ...userData,
      is_primary: Boolean(userData.is_primary),
      is_support: Boolean(userData.is_support),
      account_type: userData.account_type ?? (userData.is_primary && userData.is_support ? 'both' : userData.is_primary ? 'primary' : userData.is_support ? 'support' : null),
      active_role: (userData.active_role === 'primary' || userData.active_role === 'support') ? userData.active_role : (userData.is_primary ? 'primary' : userData.is_support ? 'support' : null),
    }) : null;
    
    if (userData && !normalizedUser) {
      console.warn('AuthContext: ⚠️ Invalid userData in login. Clearing userData.');
      console.warn('AuthContext: userData:', userData);
      clearUserStorage();
      setUser(null);
    } else {
      setUser(normalizedUser);
      if (normalizedUser) {
        saveUserToStorage(normalizedUser);
        console.log('AuthContext: ✅ Valid user data saved in login:', normalizedUser.id);
      }
    }
    
    setToken(newToken); // Update state, useEffect will handle header/storage
  };

  const switchActiveRole = async (nextRole) => {
    if (!user) return false;
    if (nextRole !== 'primary' && nextRole !== 'support') return false;
    if (nextRole === 'primary' && !user.is_primary) return false;
    if (nextRole === 'support' && !user.is_support) return false;

    try {
      const response = await updateActiveRoleApi(nextRole);

      const responseData = response?.data ?? {};
      const mergedUser = normalizeUser({
        ...user,
        ...responseData,
        active_role: responseData.active_role || nextRole,
      });

      if (!mergedUser) {
        throw new Error('Invalid user payload returned from active role update.');
      }

      setUser(mergedUser);
      saveUserToStorage(mergedUser);
      return true;
    } catch (err) {
      console.error('AuthContext: Failed to persist active role:', err);

      // 서버 상태 기준으로 한 번 더 맞춰본다.
      try {
        const me = await getUserInfo();
        const refreshedUser = normalizeUser(me?.data);
        if (refreshedUser) {
          setUser(refreshedUser);
          saveUserToStorage(refreshedUser);
        }
      } catch (refreshErr) {
        console.error('AuthContext: Failed to refresh user after active role update failure:', refreshErr);
      }

      return false;
    }
  };

  const logout = async () => {
    console.log('AuthContext: Logout called');
    
    // Clear RL difficulty ordering cache for current user
    if (user) {
      const userId = user.id || user.uid || user.userId;
      if (userId) {
        try {
          // Dynamic import to avoid circular dependency
          import('../api/difficultyOrderingService').then(({ default: DifficultyOrderingService }) => {
            DifficultyOrderingService.clearCache(userId);
            console.log('AuthContext: RL cache cleared for user:', userId);
          }).catch(err => {
            console.warn('AuthContext: Failed to clear RL cache:', err);
          });
        } catch (e) {
          console.warn('AuthContext: Error importing DifficultyOrderingService:', e);
        }
      }
    }
    
    // Clear RL global prev state (Q-Learning session data)
    try {
      sessionStorage.removeItem('rl_global_prev');
      console.log('AuthContext: RL global prev state cleared');
    } catch (e) {
      console.warn('AuthContext: Error clearing RL global prev:', e);
    }
    
    // Clear RL params from sessionStorage (계정 전환 시 오염 방지)
    try {
      sessionStorage.removeItem('rlParams');
      console.log('AuthContext: RL params cleared from sessionStorage');
    } catch (e) {
      console.warn('AuthContext: Error clearing RL params:', e);
    }
    
    // ✅ 서버 세션(쿠키)도 반드시 종료 (계정 전환 시 A세션 고착 방지)
    try {
      await axiosInstance.post('/auth/account/logout', null, { withCredentials: true });
      console.log('AuthContext: Backend logout succeeded (cookie session invalidated if any)');
    } catch (err) {
      console.warn('AuthContext: Backend logout failed (continuing local logout):', err);
    }
    setToken(null); // Update state, useEffect will handle header/storage removal
    setUser(null);
  };

  // Prevent rendering children until initial token check is done
  if (isLoading) {
    return <div>Loading authentication...</div>; // Or a spinner component
  }

  return (
    <AuthContext.Provider value={{ token, user, login, logout, switchActiveRole, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
};

// Custom hook to easily access the context
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
