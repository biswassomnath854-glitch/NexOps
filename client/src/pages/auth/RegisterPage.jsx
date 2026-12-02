import { useState, useEffect, useCallback } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Mail,
  Lock,
  User,
  Building2,
  AlertCircle,
  ShieldAlert,
  Clock,
  CheckCircle2,
  XCircle,
  RotateCw,
} from 'lucide-react'
import { Input } from '@/components/forms/Input'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card'
import { useAuth } from '@/hooks/useAuth'
import { authApi } from '@/api/endpoints/auth'
import { ROUTES } from '@/constants/routes'

export function RegisterPage() {
  const [mode, setMode] = useState('join') // 'join' | 'create'
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    organizationName: '',
    note: '',
  })
  const [isLoading, setIsLoading] = useState(false)
  const [formError, setFormError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [pendingRequest, setPendingRequest] = useState(null)
  const [approvalStatus, setApprovalStatus] = useState('PENDING')
  const [isCheckingStatus, setIsCheckingStatus] = useState(false)

  const { register } = useAuth()
  const navigate = useNavigate()

  const checkRequestStatus = useCallback(async (requestId) => {
    if (!requestId) return
    setIsCheckingStatus(true)
    try {
      const res = await authApi.getJoinRequestStatus(requestId)
      const status = res?.data?.status
      if (status) {
        setApprovalStatus(status)
      }
    } catch {
      // Ignore transient poll errors
    } finally {
      setIsCheckingStatus(false)
    }
  }, [])

  useEffect(() => {
    if (!pendingRequest?.requestId || approvalStatus !== 'PENDING') return
    const timer = setInterval(() => {
      checkRequestStatus(pendingRequest.requestId)
    }, 5000)
    return () => clearInterval(timer)
  }, [pendingRequest, approvalStatus, checkRequestStatus])

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))
    if (fieldErrors[name]) {
      setFieldErrors((prev) => ({ ...prev, [name]: undefined }))
    }
    if (formError) setFormError('')
  }

  const handleModeSwitch = (nextMode) => {
    setMode(nextMode)
    setFormError('')
    setFieldErrors({})
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setFormError('')
    setFieldErrors({})

    const errors = {}
    if (!formData.firstName?.trim()) {
      errors.firstName = 'First name is required.'
    }
    if (!formData.lastName?.trim()) {
      errors.lastName = 'Last name is required.'
    }
    if (!formData.email?.trim()) {
      errors.email = 'Work email is required.'
    }
    if (!formData.organizationName?.trim()) {
      errors.organizationName =
        mode === 'join'
          ? 'Organization name or code is required.'
          : 'Organization / company name is required.'
    } else if (formData.organizationName.trim().length < 2) {
      errors.organizationName = 'Organization name must be at least 2 characters long.'
    }
    if (!formData.password || formData.password.length < 8) {
      errors.password = 'Password must be at least 8 characters long.'
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      return
    }

    setIsLoading(true)
    try {
      if (mode === 'join') {
        const res = await authApi.submitJoinRequest({
          firstName: formData.firstName.trim(),
          lastName: formData.lastName.trim(),
          email: formData.email.trim().toLowerCase(),
          password: formData.password,
          organizationIdentifier: formData.organizationName.trim(),
          note: formData.note?.trim() || '',
        })
        const data = res?.data || res
        setPendingRequest({
          requestId: data.requestId,
          organizationName: data.organization?.name || formData.organizationName.trim(),
          email: data.user?.email || formData.email.trim(),
        })
        setApprovalStatus('PENDING')
      } else {
        await register({
          firstName: formData.firstName.trim(),
          lastName: formData.lastName.trim(),
          email: formData.email.trim().toLowerCase(),
          password: formData.password,
          organizationName: formData.organizationName.trim(),
        })
        navigate(ROUTES.DASHBOARD, { replace: true })
      }
    } catch (err) {
      setFormError(err.message || 'Registration failed. Please review the inputs.')
      if (err.fieldErrors) {
        setFieldErrors(err.fieldErrors)
      }
    } finally {
      setIsLoading(false)
    }
  }

  if (pendingRequest) {
    return (
      <Card className="shadow-lg border-slate-200/90 max-w-lg mx-auto">
        <CardHeader className="text-center pb-3">
          <div className="w-12 h-12 rounded-2xl mx-auto mb-3 flex items-center justify-center bg-indigo-50 text-indigo-600 border border-indigo-100">
            {approvalStatus === 'APPROVED' ? (
              <CheckCircle2 className="w-6 h-6 text-emerald-600" />
            ) : approvalStatus === 'REJECTED' ? (
              <XCircle className="w-6 h-6 text-rose-600" />
            ) : (
              <Clock className="w-6 h-6 text-indigo-600" />
            )}
          </div>
          <CardTitle className="text-xl font-bold">
            {approvalStatus === 'APPROVED'
              ? 'Registration Confirmed!'
              : approvalStatus === 'REJECTED'
                ? 'Request Declined'
                : 'Waiting for Admin Confirmation'}
          </CardTitle>
          <CardDescription>
            {approvalStatus === 'APPROVED'
              ? `Your account has been approved by ${pendingRequest.organizationName}. You can now sign in and access your workspace.`
              : approvalStatus === 'REJECTED'
                ? `An administrator at ${pendingRequest.organizationName} declined this registration request.`
                : `Your request for ${pendingRequest.email} has been sent to ${pendingRequest.organizationName} administrators. Once confirmed, you will appear as an employee and can sign in.`}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-3">
          {approvalStatus === 'PENDING' && (
            <Button
              type="button"
              variant="outline"
              size="md"
              fullWidth
              isLoading={isCheckingStatus}
              onClick={() => checkRequestStatus(pendingRequest.requestId)}
              className="flex items-center justify-center gap-2"
            >
              <RotateCw className="w-4 h-4" />
              Check Confirmation Status
            </Button>
          )}

          <Button
            type="button"
            variant={approvalStatus === 'APPROVED' ? 'primary' : 'secondary'}
            size="md"
            fullWidth
            onClick={() => navigate(ROUTES.LOGIN)}
          >
            {approvalStatus === 'APPROVED' ? 'Sign In Now' : 'Go to Sign In'}
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="shadow-lg border-slate-200/90 max-w-lg mx-auto">
      <CardHeader className="text-left pb-3">
        <CardTitle className="text-xl font-bold">Create SB Pvt. Ltd. Account</CardTitle>
        <CardDescription>
          Request to join an existing organization workspace or create a new company workspace.
        </CardDescription>
      </CardHeader>

      <CardContent>
        {/* Registration Mode Switcher */}
        <div className="grid grid-cols-2 gap-1.5 p-1 mb-4 rounded-xl bg-slate-100 border border-slate-200/80">
          <button
            type="button"
            onClick={() => handleModeSwitch('join')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all ${
              mode === 'join'
                ? 'bg-white text-indigo-600 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Join Existing Team
          </button>
          <button
            type="button"
            onClick={() => handleModeSwitch('create')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all ${
              mode === 'create'
                ? 'bg-white text-indigo-600 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Create New Workspace
          </button>
        </div>

        {formError && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-rose-700 text-xs"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <p>{formError}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="First Name"
              name="firstName"
              placeholder="Jane"
              value={formData.firstName}
              onChange={handleChange}
              error={fieldErrors.firstName}
              leftIcon={User}
              required
            />
            <Input
              label="Last Name"
              name="lastName"
              placeholder="Doe"
              value={formData.lastName}
              onChange={handleChange}
              error={fieldErrors.lastName}
              leftIcon={User}
              required
            />
          </div>

          <Input
            label="Work Email"
            name="email"
            type="email"
            placeholder="jane@company.com"
            value={formData.email}
            onChange={handleChange}
            error={fieldErrors.email}
            leftIcon={Mail}
            required
            autoComplete="email"
          />

          <Input
            label={mode === 'join' ? 'Organization Name or Code' : 'Organization / Company'}
            name="organizationName"
            placeholder={mode === 'join' ? 'e.g. SB PVT LTD' : 'e.g. Acme Operations'}
            value={formData.organizationName}
            onChange={handleChange}
            error={fieldErrors.organizationName}
            leftIcon={Building2}
            required
            helperText={
              mode === 'join'
                ? 'Sends a join request to that organization’s Admin for confirmation.'
                : 'Creates a brand-new standalone workspace for your organization.'
            }
          />

          {mode === 'join' && (
            <Input
              label="Message to Admin (Optional)"
              name="note"
              placeholder="e.g. Joining as Frontend Developer"
              value={formData.note}
              onChange={handleChange}
              error={fieldErrors.note}
            />
          )}

          <Input
            label="Password"
            name="password"
            type="password"
            placeholder="Minimum 8 characters"
            value={formData.password}
            onChange={handleChange}
            error={fieldErrors.password}
            leftIcon={Lock}
            required
            autoComplete="new-password"
          />

          <Button
            type="submit"
            variant="primary"
            size="md"
            fullWidth
            isLoading={isLoading}
            className="mt-3"
          >
            {mode === 'join' ? 'Send Join Request' : 'Create Account'}
          </Button>
        </form>

        {/* Security & Role Policy Notice */}
        <div className="mt-4 p-3 rounded-lg bg-slate-50 border border-slate-200/80 text-[11px] text-slate-600 flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
          <p>
            <strong>Role &amp; Security Policy:</strong>{' '}
            {mode === 'join'
              ? 'Your account stays pending until a Workspace Admin confirms your request, after which you can access projects and tasks.'
              : 'New registrations create standard user accounts. Administrative privileges are managed by Workspace Admins.'}
          </p>
        </div>

        <div className="mt-5 pt-4 border-t border-slate-100 text-center text-xs text-slate-500">
          Already have an account?{' '}
          <Link
            to={ROUTES.LOGIN}
            className="font-semibold text-indigo-600 hover:text-indigo-700"
          >
            Sign in
          </Link>
        </div>
      </CardContent>
    </Card>
  )
}
