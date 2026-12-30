import { useEffect, useMemo, useState } from 'react'
import {
  Download,
  ChevronDown,
  ChevronRight,
  ShieldAlert,
  Cpu,
  Truck,
  Radio,
  Bot,
  Box,
} from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { INDUSTRIES, getIndustryBySlug } from '../data/industries'
import {
  listAuditLogs,
  listEntities,
  listProfiles,
  updateProfileRecord,
} from '../lib/kodakeyApi'
import type {
  AuditLogRecord,
  EntityWithStats,
  ProfileRecord,
  UserRole,
} from '../types/kodakey'

const ROLES: UserRole[] = [
  'super_admin',
  'org_admin',
  'industry_admin',
  'creator',
  'operator',
  'viewer',
]

const ROADMAP_ITEMS = [
  {
    title: 'CMMS & Preventive Maintenance',
    summary: 'Scheduled work orders, spare-part BOMs, and technician sign-offs.',
    icon: Cpu,
  },
  {
    title: 'Fleet & Dispatch Telemetry',
    summary: 'Live trip manifests, driver handoffs, and checkpoint scans.',
    icon: Truck,
  },
  {
    title: 'IoT Sensor Telemetry',
    summary: 'Cold-chain temperature & humidity streams bound to carton QRs.',
    icon: Radio,
  },
  {
    title: 'Autonomous AI Agents',
    summary: 'Automated anomaly triage and WhatsApp escalation workflows.',
    icon: Bot,
  },
  {
    title: '3D Spatial & Twin Views',
    summary: 'Interactive rack & facility digital twins for warehouse bays.',
    icon: Box,
  },
]

export function AdminPortalPage() {
  const { user, canAccessAdmin } = useAuth()
  const isAuthenticated = Boolean(user)

  const [entities, setEntities] = useState<EntityWithStats[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([])
  const [profiles, setProfiles] = useState<ProfileRecord[]>([])
  const [loading, setLoading] = useState(true)

  const [creatorFilter, setCreatorFilter] = useState('all')
  const [industryFilter, setIndustryFilter] = useState('all')
  const [actionFilter, setActionFilter] = useState('all')
  const [roadmapOpen, setRoadmapOpen] = useState(false)

  useEffect(() => {
    let active = true
    Promise.all([
      listEntities(isAuthenticated),
      listAuditLogs(isAuthenticated),
      listProfiles(isAuthenticated),
    ])
      .then(([entRows, logRows, profRows]) => {
        if (!active) return
        setEntities(entRows)
        setAuditLogs(logRows)
        setProfiles(profRows)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [isAuthenticated])

  const kpis = useMemo(() => {
    const totalScans = entities.reduce((sum, e) => sum + e.scan_count, 0)
    const revokedOrLocked = entities.filter(
      (e) =>
        e.status === 'revoked' ||
        e.is_private ||
        e.visibility === 'private' ||
        e.visibility === 'pin_protected'
    ).length
    const creatorNames = new Set(
      entities.map((e) => e.created_by_name).filter(Boolean)
    )
    return {
      entities: entities.length,
      activeScans: totalScans,
      creators: Math.max(profiles.length, creatorNames.size),
      revokedLocked: revokedOrLocked,
    }
  }, [entities, profiles])

  const creatorOptions = useMemo(
    () =>
      Array.from(
        new Set(auditLogs.map((l) => l.actor_name || 'System'))
      ).sort(),
    [auditLogs]
  )

  const filteredLogs = useMemo(
    () =>
      auditLogs.filter((log) => {
        if (
          creatorFilter !== 'all' &&
          (log.actor_name || 'System') !== creatorFilter
        ) {
          return false
        }
        if (
          industryFilter !== 'all' &&
          (log.industry_slug || 'warehousing-storage') !== industryFilter
        ) {
          return false
        }
        if (actionFilter !== 'all' && log.action !== actionFilter) {
          return false
        }
        return true
      }),
    [auditLogs, creatorFilter, industryFilter, actionFilter]
  )

  const handleExportCsv = () => {
    const header = ['Timestamp', 'Actor', 'Role', 'Action', 'Code', 'Industry', 'Purpose']
    const rows = filteredLogs.map((log) => [
      log.created_at,
      log.actor_name || 'System',
      log.actor_role || 'creator',
      log.action,
      log.entity_code || '',
      log.industry_slug || '',
      String((log.details as Record<string, unknown>)?.purpose ?? ''),
    ])
    const csv = [header, ...rows]
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n')

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `kodakey-audit-log-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const handleProfileChange = async (
    id: string,
    updates: { role?: UserRole; active_industry?: string }
  ) => {
    const updated = await updateProfileRecord(id, updates, isAuthenticated)
    if (updated) {
      setProfiles((prev) => prev.map((p) => (p.id === id ? updated : p)))
    }
  }

  if (!canAccessAdmin) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
          <ShieldAlert className="h-5 w-5" />
        </div>
        <h1 className="mt-4 text-lg font-bold text-slate-900">
          Admin Access Restricted
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
          This workspace is restricted to authenticated <code className="font-mono">org_admin</code>{' '}
          or <code className="font-mono">super_admin</code> accounts.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Admin Governance Portal
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Organization KPIs, creator audit trail, and team role assignments.
        </p>
      </div>

      {/* 4 KPI Cards */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Entities', value: kpis.entities },
          { label: 'Active Scans', value: kpis.activeScans },
          { label: 'Creators', value: kpis.creators },
          { label: 'Revoked / Locked', value: kpis.revokedLocked },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-2xl border border-[#E2E8F0] bg-white p-5"
          >
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {kpi.label}
            </div>
            <div className="mt-2 text-3xl font-bold tabular-nums text-slate-900">
              {loading ? '—' : kpi.value}
            </div>
          </div>
        ))}
      </section>

      {/* Creator Audit Log */}
      <section className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Creator Audit Log
            </h2>
            <p className="text-xs text-slate-500">
              Who created, updated, or revoked each KodaKey and for what purpose.
            </p>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-white"
          >
            <Download className="h-3.5 w-3.5 text-[#0F766E]" />
            Export CSV
          </button>
        </div>

        <div className="flex flex-wrap gap-3 border-b border-[#E2E8F0] bg-[#F8FAFC] px-6 py-3">
          <select
            value={creatorFilter}
            onChange={(e) => setCreatorFilter(e.target.value)}
            className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-slate-700 outline-hidden"
          >
            <option value="all">All Creators</option>
            {creatorOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={industryFilter}
            onChange={(e) => setIndustryFilter(e.target.value)}
            className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-slate-700 outline-hidden"
          >
            <option value="all">All Industries</option>
            {INDUSTRIES.map((ind) => (
              <option key={ind.slug} value={ind.slug}>
                {ind.name}
              </option>
            ))}
          </select>

          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-slate-700 outline-hidden"
          >
            <option value="all">All Actions</option>
            <option value="created">Created</option>
            <option value="updated">Updated</option>
            <option value="revoked">Revoked</option>
            <option value="deleted">Deleted</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Time</th>
                <th className="px-5 py-3">Creator</th>
                <th className="px-5 py-3">Action</th>
                <th className="px-5 py-3">Code</th>
                <th className="px-5 py-3">Industry</th>
                <th className="px-5 py-3">Purpose / Title</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-xs text-slate-500">
                    No matching audit records.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => {
                  const ind = getIndustryBySlug(log.industry_slug)
                  const details = (log.details ?? {}) as Record<string, unknown>
                  return (
                    <tr key={log.id} className="hover:bg-[#F8FAFC]/70">
                      <td className="whitespace-nowrap px-5 py-3 font-mono text-xs tabular-nums text-slate-500">
                        {new Date(log.created_at).toLocaleString()}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-xs font-semibold text-slate-900">
                        {log.actor_name || 'System'}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3">
                        <span className="rounded-full bg-[#F8FAFC] px-2.5 py-0.5 text-[11px] font-semibold capitalize text-slate-700">
                          {log.action}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 font-mono text-xs font-semibold tabular-nums text-[#0F766E]">
                        {log.entity_code || '—'}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-xs text-slate-600">
                        {ind?.name ?? log.industry_slug ?? '—'}
                      </td>
                      <td className="max-w-[260px] truncate px-5 py-3 text-xs text-slate-600">
                        {String(details.purpose || details.title || '—')}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Team & Role Table */}
      <section className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white">
        <div className="border-b border-[#E2E8F0] px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Team &amp; Role Management
          </h2>
          <p className="text-xs text-slate-500">
            Assign active industry portals, set RBAC roles, and toggle scan-only operator mode.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Member</th>
                <th className="px-5 py-3">Assigned Industry</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3 text-right">QRs</th>
                <th className="px-5 py-3 text-right">Scan-Only</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {profiles.map((member) => {
                const isScanOnly = member.role === 'operator'
                return (
                  <tr key={member.id} className="hover:bg-[#F8FAFC]/70">
                    <td className="px-5 py-3.5">
                      <div className="text-xs font-semibold text-slate-900">
                        {member.full_name || member.email || 'Member'}
                      </div>
                      <div className="text-[11px] text-slate-500">{member.email}</div>
                    </td>
                    <td className="px-5 py-3.5">
                      <select
                        value={member.active_industry}
                        onChange={(e) =>
                          void handleProfileChange(member.id, {
                            active_industry: e.target.value,
                          })
                        }
                        className="rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-hidden"
                      >
                        {INDUSTRIES.map((ind) => (
                          <option key={ind.slug} value={ind.slug}>
                            {ind.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-5 py-3.5">
                      <select
                        value={member.role}
                        onChange={(e) =>
                          void handleProfileChange(member.id, {
                            role: e.target.value as UserRole,
                          })
                        }
                        className="rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium capitalize text-slate-700 outline-hidden"
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r.replace('_', ' ')}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs font-semibold tabular-nums text-slate-900">
                      {member.qr_created_count}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          void handleProfileChange(member.id, {
                            role: isScanOnly ? 'creator' : 'operator',
                          })
                        }
                        className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                          isScanOnly
                            ? 'border-[#0F766E] bg-[#0F766E] text-white'
                            : 'border-[#E2E8F0] bg-[#F8FAFC] text-slate-600 hover:bg-white'
                        }`}
                      >
                        {isScanOnly ? 'Scan-Only On' : 'Off'}
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* PRD Roadmap Drawer (collapsed by default) */}
      <section className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white">
        <button
          type="button"
          onClick={() => setRoadmapOpen((prev) => !prev)}
          className="flex w-full items-center justify-between px-6 py-4 text-left transition hover:bg-[#F8FAFC]"
        >
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              PRD Roadmap (v3+ Preview)
            </h2>
            <p className="text-xs text-slate-500">
              Read-only architectural placeholders kept out of v2 core workflows.
            </p>
          </div>
          {roadmapOpen ? (
            <ChevronDown className="h-4 w-4 text-slate-500" />
          ) : (
            <ChevronRight className="h-4 w-4 text-slate-500" />
          )}
        </button>

        {roadmapOpen && (
          <div className="grid gap-4 border-t border-[#E2E8F0] bg-[#F8FAFC] p-6 sm:grid-cols-2 lg:grid-cols-3">
            {ROADMAP_ITEMS.map((item) => {
              const Icon = item.icon
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-[#E2E8F0] bg-white p-4 opacity-85"
                >
                  <div className="flex items-center justify-between">
                    <Icon className="h-4 w-4 text-[#0F766E]" />
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      Planned
                    </span>
                  </div>
                  <h3 className="mt-3 text-sm font-semibold text-slate-900">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    {item.summary}
                  </p>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
