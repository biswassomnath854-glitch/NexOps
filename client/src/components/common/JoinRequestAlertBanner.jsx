import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { UserCheck, ArrowRight, X } from 'lucide-react'
import { usersApi } from '@/api/endpoints/users'
import { useAuth } from '@/hooks/useAuth'
import { ROLES } from '@/constants/roles'
import { ROUTES } from '@/constants/routes'

const POLL_INTERVAL_MS = 15_000

/**
 * Live workspace banner alerting Admins when new registration requests arrive.
 */
export function JoinRequestAlertBanner() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [pendingRequests, setPendingRequests] = useState([])
  const [dismissedCount, setDismissedCount] = useState(0)

  const isAdmin =
    user?.role && [ROLES.SUPER_ADMIN, ROLES.ADMIN].includes(user.role)

  const loadPending = useCallback(async () => {
    if (!isAdmin) return
    try {
      const res = await usersApi.getJoinRequests({ status: 'PENDING' })
      const requests = res?.data?.joinRequests || []
      setPendingRequests(requests)
      if (requests.length === 0) {
        setDismissedCount(0)
      }
    } catch {
      // Silently ignore polling errors
    }
  }, [isAdmin])

  useEffect(() => {
    if (!isAdmin) return
    let active = true

    async function fetchInitial() {
      try {
        const res = await usersApi.getJoinRequests({ status: 'PENDING' })
        if (!active) return
        const requests = res?.data?.joinRequests || []
        setPendingRequests(requests)
      } catch {
        // Ignore
      }
    }

    fetchInitial()
    const timer = setInterval(loadPending, POLL_INTERVAL_MS)
    const handleUpdated = () => {
      setDismissedCount(0)
      loadPending()
    }
    window.addEventListener('nexops:join-requests-updated', handleUpdated)

    return () => {
      active = false
      clearInterval(timer)
      window.removeEventListener('nexops:join-requests-updated', handleUpdated)
    }
  }, [isAdmin, loadPending])

  if (!isAdmin || pendingRequests.length === 0 || pendingRequests.length <= dismissedCount) {
    return null
  }

  const latest = pendingRequests[0]
  const applicantName = `${latest.user?.firstName || ''} ${latest.user?.lastName || ''}`.trim() || latest.user?.email
  const extraCount = pendingRequests.length - 1

  return (
    <div
      role="status"
      className="bg-indigo-600 text-white px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs shadow-xs"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="p-1.5 rounded-lg bg-white/15 shrink-0">
          <UserCheck className="w-4 h-4" />
        </span>
        <p className="font-medium truncate">
          <strong className="font-semibold">New Registration Request:</strong>{' '}
          {applicantName} ({latest.user?.email}) wants to join{' '}
          <strong className="font-semibold">{latest.organization?.name || 'your organization'}</strong>
          {extraCount > 0 ? ` (+${extraCount} more waiting)` : ''}.
        </p>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => navigate(`${ROUTES.USERS}?tab=requests`)}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white text-indigo-700 hover:bg-indigo-50 font-semibold transition-colors"
        >
          Review &amp; Confirm
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setDismissedCount(pendingRequests.length)}
          className="p-1 rounded-md text-indigo-100 hover:text-white hover:bg-white/10 transition-colors"
          aria-label="Dismiss registration alert"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  )
}
