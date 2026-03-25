/**
 * Auth routing utilities: single place for role-based home route and capability checks.
 * Use resolveHomeRoute(user) for redirects; use active_role for both accounts.
 */

export function resolveHomeRoute(user) {
  if (!user) return "/landing";

  const { is_primary, is_support, active_role } = user;

  if (active_role === "support" && is_support) {
    return "/supporthomepage";
  }

  if (active_role === "primary" && is_primary) {
    return "/primaryhomepage";
  }

  if (is_primary) return "/primaryhomepage";
  if (is_support) return "/supporthomepage";

  return "/landing";
}

export function canAccessPrimary(user) {
  return Boolean(user?.is_primary);
}

export function canAccessSupport(user) {
  return Boolean(user?.is_support);
}

export function isDualRole(user) {
  return Boolean(user?.is_primary && user?.is_support);
}
