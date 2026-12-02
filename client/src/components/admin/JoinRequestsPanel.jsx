import { useState, useEffect, useCallback } from 'react'
import { CheckCircle2, XCircle, Clock, UserCheck, RotateCw, Mail } from 'lucide-react'
import { usersApi } from '@/api/endpoints/users'
import { ROLES } from '@/constants/roles'
import { formatRole } from '@/utils/formatters'
import { Card, CardContent } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Select } from '@/components/forms/Select'
import { EmptyState } from '@/components/feedback/EmptyState'
import { useAuth } from '@/hooks/useAuth'

const ASSIGNABLE_ROLES = [
  ROLES.EMPLOYEE,
  ROLES.MANAGER,
  ROLES.TEAM_LEAD,
  ROLES.VIEWER,
  ROLES.ADMIN,
]

/**
 * Admin panel for reviewing, confirming, or declining organization join requests.
 */
export function JoinRequestsPanel({ onApproved, onPendingCountChange, showFeedback }) {
  const { user: currentUser } = useAuth()
  const [requests, setRequests] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('PENDING')
  const [selectedRoles, setSelectedRoles] = useState({})
  const [processingId, setProcessingId] = useState(null)

  const roleOptions = currentUser?.role === ROLES.SUPER_ADMIN
    ? [...ASSIGNABLE_ROLES, ROLES.SUPER_ADMIN]
    : ASSIGNABLE_ROLES

  const fetchRequests = useCallback(async (filter = statusFilter) => {
    try {
      const params = filter === 'ALL' ? {} : { status: filter }
      const res = await usersApi.getJoinRequests(params)
      const list = res?.data?.joinRequests || []
      const pendingCount = res?.data?.pendingCount ?? 0
      setRequests(list)
      if (onPendingCountChange) {
        onPendingCountChange(pendingCount)
      }
    } catch (err) {
      showFeedback?.(err.message || 'Failed to load join requests.', 'error')
    } finally {
      setIsLoading(false)
    }
  }, [statusFilter, onPendingCountChange, showFeedback])

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const params = statusFilter === 'ALL' ? {} : { status: statusFilter }
        const res = await usersApi.getJoinRequests(params)
        if (!active) return
        const list = res?.data?.joinRequests || []
        const pendingCount = res?.data?.pendingCount ?? 0
        setRequests(list)
        if (onPendingCountChange) {
          onPendingCountChange(pendingCount)
        }
      } catch (err) {
        if (active) showFeedback?.(err.message || 'Failed to load join requests.', 'error')
      } finally {
        if (active) setIsLoading(false)
      }
    }
    load()
    return () => {
      active = false
    }
  }, [statusFilter, onPendingCountChange, showFeedback])

  const handleApprove = async (req) => {
    setProcessingId(req.id)
    try {
      const role = selectedRoles[req.id] || ROLES.EMPLOYEE
      await usersApi.approveJoinRequest(req.id, { role })
      showFeedback?.(
        `${req.user?.firstName || 'User'} confirmed as ${formatRole(role)} and added to your organization.`
      )
      window.dispatchEvent(new CustomEvent('nexops:join-requests-updated'))
      await fetchRequests(statusFilter)
      if (onApproved) {
        await onApproved()
      }
    } catch (err) {
      showFeedback?.(err.message || 'Failed to confirm user.', 'error')
    } finally {
      setProcessingId(null)
    }
  }

  const handleReject = async (req) => {
    setProcessingId(req.id)
    try {
      await usersApi.rejectJoinRequest(req.id)
      showFeedback?.(`Declined registration request from ${req.user?.email || 'user'}.`)
      window.dispatchEvent(new CustomEvent('nexops:join-requests-updated'))
      await fetchRequests(statusFilter)
    } catch (err) {
      showFeedback?.(err.message || 'Failed to decline request.', 'error')
    } finally {
      setProcessingId(null)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {['PENDING', 'APPROVED', 'REJECTED', 'ALL'].map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => {
                setIsLoading(true)
                setStatusFilter(status)
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                statusFilter === status
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {status === 'ALL' ? 'All Requests' : status.charAt(0) + status.slice(1).toLowerCase()}
            </button>
          ))}
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setIsLoading(true)
            fetchRequests(statusFilter)
          }}
          isLoading={isLoading}
          className="text-xs flex items-center gap-1.5"
        >
          <RotateCw className="w-3.5 h-3.5" />
          Refresh Requests
        </Button>
      </div>

      {isLoading ? (
        <Card className="border-slate-200/80">
          <CardContent className="p-8 text-center text-xs text-slate-500">
            Loading registration requests...
          </CardContent>
        </Card>
      ) : requests.length === 0 ? (
        <Card className="border-slate-200/80">
          <CardContent className="p-6">
            <EmptyState
              icon={UserCheck}
              title={
                statusFilter === 'PENDING'
                  ? 'No Pending Registration Requests'
                  : 'No Join Requests Found'
              }
              description="When someone registers from another device requesting to join your organization, their request appears here for confirmation."
            />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {requests.map((req) => {
            const fullName = `${req.user?.firstName || ''} ${req.user?.lastName || ''}`.trim()
            const isPending = req.status === 'PENDING'
            const isBusy = processingId === req.id

            return (
              <Card key={req.id} className="border-slate-200/90 shadow-2xs">
                <CardContent className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        {fullName || 'Applicant'}
                      </span>
                      <Badge
                        variant={
                          req.status === 'APPROVED'
                            ? 'success'
                            : req.status === 'REJECTED'
                              ? 'danger'
                              : 'warning'
                        }
                        size="sm"
                      >
                        {req.status}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Mail className="w-3.5 h-3.5 text-slate-400" />
                        {req.user?.email}
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-400">
                        <Clock className="w-3.5 h-3.5" />
                        Requested {new Date(req.createdAt).toLocaleString()}
                      </span>
                    </div>

                    {req.note && (
                      <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200/70 rounded-lg px-2.5 py-1.5 mt-1">
                        &ldquo;{req.note}&rdquo;
                      </p>
                    )}
                  </div>

                  {isPending ? (
                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <div className="w-40">
                        <Select
                          value={selectedRoles[req.id] || ROLES.EMPLOYEE}
                          onChange={(e) =>
                            setSelectedRoles((prev) => ({ ...prev, [req.id]: e.target.value }))
                          }
                          options={roleOptions.map((r) => ({
                            value: r,
                            label: formatRole(r),
                          }))}
                          className="py-1.5 text-xs bg-white"
                        />
                      </div>

                      <Button
                        variant="primary"
                        size="sm"
                        isLoading={isBusy}
                        disabled={Boolean(processingId)}
                        onClick={() => handleApprove(req)}
                        className="text-xs flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Confirm &amp; Add
                      </Button>

                      <Button
                        variant="outline"
                        size="sm"
                        disabled={Boolean(processingId)}
                        onClick={() => handleReject(req)}
                        className="text-xs text-rose-600 border-rose-200 hover:bg-rose-50 flex items-center gap-1.5"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Decline
                      </Button>
                    </div>
                  ) : (
                    <div className="text-xs text-slate-500 shrink-0">
                      {req.reviewer
                        ? `Reviewed by ${req.reviewer.firstName} ${req.reviewer.lastName}`
                        : 'Processed'}
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
