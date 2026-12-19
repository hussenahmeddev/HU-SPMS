import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { registerUnauthorizedHandler } from '@/api/client';
import { ACTOR_ROLES, DEFAULT_PERMISSION_MATRIX } from '@/constants/roles';
import { spmsService } from '@/services/spmsService';
import {
  ActorRole,
  PermissionAction,
  ResourceType,
  RolePermissionMatrix,
  UserAccount,
} from '@/types/domain';

interface AuthContextValue {
  user: UserAccount | null;
  permissions: RolePermissionMatrix | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<UserAccount>;
  loginAsRole: (role: ActorRole) => Promise<UserAccount>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  hasPermission: (resource: ResourceType, action: PermissionAction) => boolean;
  canView: (resource: ResourceType) => boolean;
  canCreate: (resource: ResourceType) => boolean;
  canUpdate: (resource: ResourceType) => boolean;
  canDelete: (resource: ResourceType) => boolean;
  canSubmit: (resource: ResourceType) => boolean;
  canReview: (resource: ResourceType) => boolean;
  canApprove: (resource: ResourceType) => boolean;
  canExport: (resource: ResourceType) => boolean;
  getHomePath: () => string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserAccount | null>(null);
  const [permissions, setPermissions] = useState<RolePermissionMatrix | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const clearSession = useCallback(() => {
    setUser(null);
    setPermissions(null);
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      clearSession();
    });

    spmsService
      .restoreSession()
      .then((session) => {
        if (session) {
          setUser(session.user);
          setPermissions(session.permissions);
        }
      })
      .finally(() => setIsLoading(false));
  }, [clearSession]);

  const login = useCallback(async (email: string, password: string) => {
    setIsLoading(true);
    try {
      const session = await spmsService.login(email, password);
      setUser(session.user);
      setPermissions(session.permissions);
      return session.user;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loginAsRole = useCallback(async (role: ActorRole) => {
    setIsLoading(true);
    try {
      const session = await spmsService.loginAsRole(role);
      setUser(session.user);
      setPermissions(session.permissions);
      return session.user;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    await spmsService.logout();
    clearSession();
  }, [clearSession]);

  const refreshUser = useCallback(async () => {
    const session = await spmsService.restoreSession();
    if (session) {
      setUser(session.user);
      setPermissions(session.permissions);
    }
  }, []);

  const hasPermission = useCallback(
    (resource: ResourceType, action: PermissionAction) => {
      if (!user) return false;
      const matrix = permissions || DEFAULT_PERMISSION_MATRIX[user.role];
      return Boolean(matrix?.[resource]?.includes(action));
    },
    [permissions, user]
  );

  const canView = useCallback((r: ResourceType) => hasPermission(r, 'view'), [hasPermission]);
  const canCreate = useCallback((r: ResourceType) => hasPermission(r, 'create'), [hasPermission]);
  const canUpdate = useCallback((r: ResourceType) => hasPermission(r, 'update'), [hasPermission]);
  const canDelete = useCallback((r: ResourceType) => hasPermission(r, 'delete'), [hasPermission]);
  const canSubmit = useCallback((r: ResourceType) => hasPermission(r, 'submit'), [hasPermission]);
  const canReview = useCallback((r: ResourceType) => hasPermission(r, 'review'), [hasPermission]);
  const canApprove = useCallback((r: ResourceType) => hasPermission(r, 'approve'), [hasPermission]);
  const canExport = useCallback((r: ResourceType) => hasPermission(r, 'export'), [hasPermission]);

  const getHomePath = useCallback(() => {
    if (!user) return '/login';
    if (user.status === 'pending') return '/account-pending';
    if (user.status === 'suspended') return '/account-suspended';
    return ACTOR_ROLES[user.role].basePath;
  }, [user]);

  return (
    <AuthContext.Provider
      value={{
        user,
        permissions,
        isLoading,
        isAuthenticated: Boolean(user && user.status === 'active'),
        login,
        loginAsRole,
        logout,
        refreshUser,
        hasPermission,
        canView,
        canCreate,
        canUpdate,
        canDelete,
        canSubmit,
        canReview,
        canApprove,
        canExport,
        getHomePath,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
