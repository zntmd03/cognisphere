import React from "react";
import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import {
  canAccessPrimary,
  canAccessSupport,
  resolveHomeRoute,
} from "../../utils/authRouting";

function RequirePrimary() {
  const { token, user, isLoading } = useAuth();

  if (isLoading) return null;
  if (!token) return <Navigate to="/landing" replace />;
  if (!user) return <Navigate to="/landing" replace />;
  if (!canAccessPrimary(user)) {
    return <Navigate to={resolveHomeRoute(user)} replace />;
  }

  return <Outlet />;
}

function RequireSupport() {
  const { token, user, isLoading } = useAuth();

  if (isLoading) return null;
  if (!token) return <Navigate to="/landing" replace />;
  if (!user) return <Navigate to="/landing" replace />;
  if (!canAccessSupport(user)) {
    return <Navigate to={resolveHomeRoute(user)} replace />;
  }

  return <Outlet />;
}

export { RequirePrimary, RequireSupport };
