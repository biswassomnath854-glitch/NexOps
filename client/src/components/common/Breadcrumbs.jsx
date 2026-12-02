import { Link, useLocation } from 'react-router-dom'
import { ChevronRight, Home } from 'lucide-react'
import { ROUTES } from '@/constants/routes'
import { cn } from '@/utils/cn'
import { useBreadcrumbLabels } from '@/utils/breadcrumbLabels'

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const DYNAMIC_SEGMENT_FALLBACKS = {
  projects: 'Project Workspace',
  tasks: 'Task Details',
  users: 'User Details',
  'project-health': 'Project Health',
}

const ROUTE_LABELS = {
  tasks: 'Tasks',
  overdue: 'Overdue Tasks',
  projects: 'Projects',
  'project-health': 'Project Health',
  health: 'Health',
  workload: 'Workload',
  analytics: 'Analytics',
  notifications: 'Notifications',
  preferences: 'Preferences',
  users: 'Users',
  organizations: 'Organizations',
  departments: 'Departments',
  settings: 'Settings',
  showcase: 'UI Showcase',
  unauthorized: 'Access Restricted',
}

export function Breadcrumbs({ items, className }) {
  const location = useLocation()
  const dynamicLabels = useBreadcrumbLabels()

  // Generate breadcrumb items automatically if not explicitly provided
  const breadcrumbList =
    items ||
    (() => {
      const pathSegments = location.pathname.split('/').filter(Boolean)

      if (pathSegments.length === 0 || (pathSegments.length === 1 && pathSegments[0] === 'dashboard')) {
        return [{ label: 'Workspace Overview', href: ROUTES.DASHBOARD }]
      }

      const list = [{ label: 'Workspace', href: ROUTES.DASHBOARD }]
      let currentPath = ''

      pathSegments.forEach((segment, index) => {
        currentPath += `/${segment}`
        const lower = segment.toLowerCase()

        let resolvedLabel
        if (UUID_REGEX.test(segment)) {
          const parentSegment = pathSegments[index - 1]?.toLowerCase()
          resolvedLabel =
            dynamicLabels.get(lower) ||
            DYNAMIC_SEGMENT_FALLBACKS[parentSegment] ||
            'Details'
        } else {
          const label = ROUTE_LABELS[lower] || segment.replace(/-/g, ' ')
          resolvedLabel = label.charAt(0).toUpperCase() + label.slice(1)
        }

        list.push({
          label: resolvedLabel,
          href: currentPath,
        })
      })

      return list
    })()

  return (
    <nav
      aria-label="Breadcrumb"
      className={cn('flex items-center text-xs font-medium text-slate-500 overflow-x-auto py-1', className)}
    >
      <ol className="flex items-center space-x-1.5 whitespace-nowrap">
        {breadcrumbList.map((crumb, idx) => {
          const isLast = idx === breadcrumbList.length - 1
          const isFirst = idx === 0

          return (
            <li key={crumb.href || crumb.label || idx} className="flex items-center space-x-1.5">
              {idx > 0 && (
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
              )}

              {isLast ? (
                <span className="font-semibold text-slate-800" aria-current="page">
                  {crumb.label}
                </span>
              ) : (
                <Link
                  to={crumb.href}
                  className="flex items-center gap-1 hover:text-indigo-600 transition-colors"
                >
                  {isFirst && <Home className="w-3.5 h-3.5" aria-hidden="true" />}
                  <span>{crumb.label}</span>
                </Link>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
