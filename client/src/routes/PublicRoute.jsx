import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'
import { FullPageLoader } from '@/components/feedback/Loading'
import { ROUTES } from '@/constants/routes'
import { ROLES, USER_STATUS } from '@/constants/roles'

export function PublicRoute() {
  const { user, isAuthenticated, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return <FullPageLoader message="Verifying session..." />
  }

  if (isAuthenticated) {
    if (user?.status && user.status !== USER_STATUS.ACTIVE) {
      return <Navigate to={ROUTES.UNAUTHORIZED} replace />
    }

    const isClient = user?.role === ROLES.CLIENT
    const defaultDestination = isClient ? ROUTES.CLIENT_PROJECTS : ROUTES.DASHBOARD
    const requestedPath = location.state?.from?.pathname
    const isClientRequestedPath =
      typeof requestedPath === 'string' && requestedPath.startsWith('/client')

    const canHonorRequestedPath =
      Boolean(requestedPath) &&
      ((isClient && isClientRequestedPath) || (!isClient && !isClientRequestedPath))

    return <Navigate to={canHonorRequestedPath ? requestedPath : defaultDestination} replace />
  }

  return <Outlet />
}
