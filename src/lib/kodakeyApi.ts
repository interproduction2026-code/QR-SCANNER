import { supabase } from './supabase'
import { detectDeviceType, normalizeCode } from './codes'
import type {
  AuditLogRecord,
  EntityFileRecord,
  EntityRecord,
  EntityUpsertPayload,
  EntityWithStats,
  FileType,
  ProfileRecord,
  UserRole,
} from '../types/kodakey'

const DEMO_ENTITIES_KEY = 'kodakey_demo_entities_v1'
const DEMO_FILES_KEY = 'kodakey_demo_files_v1'
const DEMO_SCANS_KEY = 'kodakey_demo_scans_v1'
const DEMO_AUDIT_KEY = 'kodakey_demo_audit_v1'
const DEMO_PROFILES_KEY = 'kodakey_demo_profiles_v1'

const FALLBACK_SEED_ENTITIES: EntityRecord[] = [
  {
    id: 'seed-box-101',
    code: 'KK-BOX-101',
    type: 'box',
    title: 'Godown Box #14 — Industrial Brass Valves',
    public_summary: 'Sealed carton containing 24x 1-inch forged brass ball valves ready for dispatch.',
    target_url: null,
    whatsapp_number: null,
    whatsapp_message: null,
    is_private: false,
    metadata: {
      contents: 'Industrial brass valves (1-inch forged)',
      quantity: '24 pcs',
      batch: 'Batch B2',
      location: 'Rack A3, Godown 2',
    },
    status: 'active',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'seed-wa-202',
    code: 'KK-WA-202',
    type: 'whatsapp',
    title: 'KodaKey Support WhatsApp Bot',
    public_summary: 'Instant customer support & warranty registration bot via WhatsApp.',
    target_url: null,
    whatsapp_number: '919876543210',
    whatsapp_message: 'Hi Support! I scanned code KK-WA-202 and need help with my item.',
    is_private: false,
    metadata: {
      department: 'Customer Care',
      hours: 'Mon–Sat, 9 AM – 7 PM IST',
    },
    status: 'active',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: 'seed-id-303',
    code: 'KK-ID-303',
    type: 'id_pass',
    title: 'Aarav Mehta — Visitor & Operations Pass',
    public_summary: 'Authorized floor access for Warehouse & Logistics Operations.',
    target_url: null,
    whatsapp_number: null,
    whatsapp_message: null,
    is_private: false,
    metadata: {
      personName: 'Aarav Mehta',
      role: 'Operations Lead',
      organization: 'KodaKey Logistics',
      validity: 'Valid through Dec 2027',
    },
    status: 'active',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
]

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function writeStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Ignore storage quota errors
  }
}

function getDemoEntities(): EntityRecord[] {
  return readStorage<EntityRecord[]>(DEMO_ENTITIES_KEY, [])
}

function getDemoFiles(): EntityFileRecord[] {
  return readStorage<EntityFileRecord[]>(DEMO_FILES_KEY, [])
}

function getDemoScans(): Record<string, number> {
  return readStorage<Record<string, number>>(DEMO_SCANS_KEY, {})
}

export async function listMyEntities(userId: string): Promise<EntityWithStats[]> {
  if (!userId) return []

  const localEntities = getDemoEntities().filter((e) => e.created_by === userId)
  const localFiles = getDemoFiles()
  const localScans = getDemoScans()

  let remoteEntities: EntityRecord[] = []
  let remoteFiles: EntityFileRecord[] = []
  const remoteScans: Record<string, number> = {}

  if (supabase && !userId.startsWith('local-')) {
    const { data: entData, error } = await supabase
      .from('entities')
      .select('*')
      .eq('created_by', userId)
      .order('updated_at', { ascending: false })

    if (!error && entData && entData.length > 0) {
      remoteEntities = entData as EntityRecord[]
      const ids = remoteEntities.map((e) => e.id)

      const [{ data: fileData }, { data: scanData }] = await Promise.all([
        supabase.from('entity_files').select('*').in('entity_id', ids),
        supabase.from('scan_logs').select('entity_id').in('entity_id', ids),
      ])

      remoteFiles = (fileData as EntityFileRecord[]) ?? []
      for (const row of (scanData as { entity_id: string }[]) ?? []) {
        remoteScans[row.entity_id] = (remoteScans[row.entity_id] ?? 0) + 1
      }
    }
  }

  const byCode = new Map<string, EntityRecord>()
  for (const r of remoteEntities) byCode.set(r.code.toUpperCase(), r)
  for (const l of localEntities) byCode.set(l.code.toUpperCase(), l)

  const allFiles = [...remoteFiles, ...localFiles]
  return Array.from(byCode.values())
    .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
    .map((entity) => ({
      ...entity,
      files: allFiles.filter((f) => f.entity_id === entity.id),
      scan_count: (remoteScans[entity.id] ?? 0) + (localScans[entity.id] ?? 0),
    }))
}

export async function listEntities(isAuthenticated: boolean): Promise<EntityWithStats[]> {
  let remoteEntities: EntityRecord[] = []
  let remoteFiles: EntityFileRecord[] = []
  const remoteScanCounts: Record<string, number> = {}

  if (supabase) {
    const { data: entData, error: entErr } = await supabase
      .from('entities')
      .select('*')
      .order('created_at', { ascending: false })

    if (!entErr && entData) {
      remoteEntities = entData as EntityRecord[]
      const ids = remoteEntities.map((e) => e.id)

      if (ids.length > 0) {
        const [{ data: fileData }, { data: scanData }] = await Promise.all([
          supabase.from('entity_files').select('*').in('entity_id', ids),
          supabase.from('scan_logs').select('entity_id').in('entity_id', ids),
        ])

        if (fileData) {
          remoteFiles = fileData as EntityFileRecord[]
        }
        if (scanData) {
          for (const row of scanData as { entity_id: string }[]) {
            remoteScanCounts[row.entity_id] = (remoteScanCounts[row.entity_id] ?? 0) + 1
          }
        }
      }
    }
  }

  const demoEntities = isAuthenticated ? [] : getDemoEntities()
  const demoFiles = isAuthenticated ? [] : getDemoFiles()
  const demoScans = getDemoScans()

  // Merge remote entities with demo overrides (by code) if unauthenticated
  const byCode = new Map<string, EntityRecord>()
  const baseList = remoteEntities.length > 0 ? remoteEntities : FALLBACK_SEED_ENTITIES

  for (const item of baseList) {
    byCode.set(item.code.toUpperCase(), item)
  }
  for (const demoItem of demoEntities) {
    byCode.set(demoItem.code.toUpperCase(), demoItem)
  }

  const allFiles = [...remoteFiles, ...demoFiles]

  return Array.from(byCode.values())
    .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
    .map((entity) => ({
      ...entity,
      files: allFiles.filter((f) => f.entity_id === entity.id),
      scan_count: (remoteScanCounts[entity.id] ?? 0) + (demoScans[entity.id] ?? 0),
    }))
}

export async function getEntityByCode(code: string): Promise<{
  entity: EntityWithStats | null
  source: 'supabase' | 'demo' | 'none'
}> {
  const cleanCode = normalizeCode(code)
  if (!cleanCode) return { entity: null, source: 'none' }

  // Check demo overrides first when in demo/local mode
  const demoEntities = getDemoEntities()
  const demoMatch = demoEntities.find((e) => e.code.toUpperCase() === cleanCode)

  if (supabase) {
    const { data: entData, error } = await supabase
      .from('entities')
      .select('*')
      .ilike('code', cleanCode)
      .maybeSingle()

    if (!error && entData) {
      const entity = entData as EntityRecord
      const [{ data: fileData }, { count }] = await Promise.all([
        supabase
          .from('entity_files')
          .select('*')
          .eq('entity_id', entity.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('scan_logs')
          .select('id', { count: 'exact', head: true })
          .eq('entity_id', entity.id),
      ])

      const demoFiles = getDemoFiles().filter((f) => f.entity_id === entity.id)
      const merged = demoMatch ?? entity

      return {
        entity: {
          ...merged,
          files: [...((fileData as EntityFileRecord[]) ?? []), ...demoFiles],
          scan_count: (count ?? 0) + (getDemoScans()[entity.id] ?? 0),
        },
        source: demoMatch ? 'demo' : 'supabase',
      }
    }
  }

  if (demoMatch) {
    const demoFiles = getDemoFiles().filter((f) => f.entity_id === demoMatch.id)
    return {
      entity: {
        ...demoMatch,
        files: demoFiles,
        scan_count: getDemoScans()[demoMatch.id] ?? 0,
      },
      source: 'demo',
    }
  }

  const fallback = FALLBACK_SEED_ENTITIES.find((e) => e.code.toUpperCase() === cleanCode)
  if (fallback) {
    return {
      entity: {
        ...fallback,
        files: [],
        scan_count: getDemoScans()[fallback.id] ?? 0,
      },
      source: 'demo',
    }
  }

  return { entity: null, source: 'none' }
}

export async function upsertEntity(
  payload: EntityUpsertPayload,
  isAuthenticated: boolean
): Promise<{ entity: EntityRecord; savedTo: 'supabase' | 'demo' }> {
  const cleanCode = normalizeCode(payload.code)
  const now = new Date().toISOString()

  if (supabase && isAuthenticated) {
    const dbPayload = {
      code: cleanCode,
      type: payload.type,
      title: payload.title.trim(),
      public_summary: payload.public_summary.trim(),
      target_url: payload.target_url?.trim() || null,
      whatsapp_number: payload.whatsapp_number?.trim() || null,
      whatsapp_message: payload.whatsapp_message?.trim() || null,
      is_private: payload.is_private,
      metadata: payload.metadata,
      status: payload.status,
      org_id: payload.org_id ?? null,
      industry_slug: payload.industry_slug ?? 'warehousing-storage',
      created_by: payload.created_by ?? null,
      created_by_name: payload.created_by_name ?? null,
      purpose: payload.purpose?.trim() ?? '',
      parent_entity_id: payload.parent_entity_id ?? null,
      visibility: payload.visibility ?? (payload.is_private ? 'private' : 'public_summary'),
      access_pin_hash: payload.access_pin_hash ?? null,
    }

    if (payload.id && !payload.id.startsWith('demo-') && !payload.id.startsWith('seed-')) {
      const { data, error } = await supabase
        .from('entities')
        .update(dbPayload)
        .eq('id', payload.id)
        .select('*')
        .single()

      if (error) throw new Error(error.message)
      return { entity: data as EntityRecord, savedTo: 'supabase' }
    } else {
      const { data, error } = await supabase
        .from('entities')
        .upsert(dbPayload, { onConflict: 'code' })
        .select('*')
        .single()

      if (error) throw new Error(error.message)
      return { entity: data as EntityRecord, savedTo: 'supabase' }
    }
  }

  // Demo Mode local persistence
  const existing = getDemoEntities()
  const matchIdx = existing.findIndex(
    (e) => (payload.id && e.id === payload.id) || e.code.toUpperCase() === cleanCode
  )

  const demoEntity: EntityRecord = {
    id:
      matchIdx >= 0
        ? existing[matchIdx].id
        : payload.id || `demo-${crypto.randomUUID().slice(0, 8)}`,
    code: cleanCode,
    type: payload.type,
    title: payload.title.trim(),
    public_summary: payload.public_summary.trim(),
    target_url: payload.target_url?.trim() || null,
    whatsapp_number: payload.whatsapp_number?.trim() || null,
    whatsapp_message: payload.whatsapp_message?.trim() || null,
    is_private: payload.is_private,
    metadata: payload.metadata,
    status: payload.status,
    org_id: payload.org_id ?? null,
    industry_slug: payload.industry_slug ?? 'warehousing-storage',
    created_by: payload.created_by ?? 'demo-user',
    created_by_name: payload.created_by_name ?? 'Demo Creator',
    purpose: payload.purpose?.trim() ?? '',
    parent_entity_id: payload.parent_entity_id ?? null,
    visibility: payload.visibility ?? (payload.is_private ? 'private' : 'public_summary'),
    access_pin_hash: payload.access_pin_hash ?? null,
    created_at: matchIdx >= 0 ? existing[matchIdx].created_at : now,
    updated_at: now,
  }

  if (matchIdx >= 0) {
    existing[matchIdx] = demoEntity
  } else {
    existing.unshift(demoEntity)
  }

  writeStorage(DEMO_ENTITIES_KEY, existing)

  const demoAudit = readStorage<AuditLogRecord[]>(DEMO_AUDIT_KEY, [])
  demoAudit.unshift({
    id: `demo-audit-${crypto.randomUUID().slice(0, 8)}`,
    org_id: null,
    actor_id: 'demo-user',
    actor_name: demoEntity.created_by_name ?? 'Demo Creator',
    actor_role: 'creator',
    action: matchIdx >= 0 ? (demoEntity.status === 'revoked' ? 'revoked' : 'updated') : 'created',
    entity_id: demoEntity.id,
    entity_code: demoEntity.code,
    industry_slug: demoEntity.industry_slug ?? 'warehousing-storage',
    details: { title: demoEntity.title, purpose: demoEntity.purpose ?? '' },
    created_at: now,
  })
  writeStorage(DEMO_AUDIT_KEY, demoAudit.slice(0, 100))

  return { entity: demoEntity, savedTo: 'demo' }
}

export async function deleteEntity(id: string, isAuthenticated: boolean): Promise<void> {
  if (supabase && isAuthenticated && !id.startsWith('demo-') && !id.startsWith('seed-')) {
    const { error } = await supabase.from('entities').delete().eq('id', id)
    if (error) throw new Error(error.message)
    return
  }

  const nextEntities = getDemoEntities().filter((e) => e.id !== id)
  const nextFiles = getDemoFiles().filter((f) => f.entity_id !== id)
  writeStorage(DEMO_ENTITIES_KEY, nextEntities)
  writeStorage(DEMO_FILES_KEY, nextFiles)
}

export async function uploadEntityFile(
  entityId: string,
  file: File,
  isAuthenticated: boolean
): Promise<EntityFileRecord> {
  const fileType: FileType = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
    ? 'pdf'
    : 'image'

  if (supabase && isAuthenticated && !entityId.startsWith('demo-') && !entityId.startsWith('seed-')) {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
    const storagePath = `${entityId}/${Date.now()}-${safeName}`

    const { error: uploadError } = await supabase.storage
      .from('entity-docs')
      .upload(storagePath, file, { upsert: true })

    if (uploadError) throw new Error(uploadError.message)

    const { data: pubData } = supabase.storage.from('entity-docs').getPublicUrl(storagePath)

    const { data: fileRow, error: dbError } = await supabase
      .from('entity_files')
      .insert({
        entity_id: entityId,
        file_name: file.name,
        file_type: fileType,
        file_url: pubData.publicUrl,
      })
      .select('*')
      .single()

    if (dbError) throw new Error(dbError.message)
    return fileRow as EntityFileRecord
  }

  // Demo mode: convert small file to Data URL
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Failed to read file'))
    reader.readAsDataURL(file)
  })

  const demoFile: EntityFileRecord = {
    id: `demo-file-${crypto.randomUUID().slice(0, 8)}`,
    entity_id: entityId,
    file_name: file.name,
    file_type: fileType,
    file_url: dataUrl,
    created_at: new Date().toISOString(),
  }

  const files = getDemoFiles()
  files.unshift(demoFile)
  writeStorage(DEMO_FILES_KEY, files)
  return demoFile
}

export async function deleteEntityFile(fileId: string, isAuthenticated: boolean): Promise<void> {
  if (supabase && isAuthenticated && !fileId.startsWith('demo-file-')) {
    const { error } = await supabase.from('entity_files').delete().eq('id', fileId)
    if (error) throw new Error(error.message)
    return
  }

  const next = getDemoFiles().filter((f) => f.id !== fileId)
  writeStorage(DEMO_FILES_KEY, next)
}

const recentScanTimestamps = new Map<string, number>()

export async function logEntityScan(entity: EntityRecord): Promise<number | null> {
  if (entity.status !== 'active') return null

  const now = Date.now()
  const prev = recentScanTimestamps.get(entity.id) ?? 0
  if (now - prev < 2000) {
    return null
  }
  recentScanTimestamps.set(entity.id, now)

  if (
    supabase &&
    !entity.id.startsWith('demo-') &&
    !entity.id.startsWith('seed-')
  ) {
    try {
      await supabase.from('scan_logs').insert({
        entity_id: entity.id,
        device_type: detectDeviceType(),
      })
      const { count } = await supabase
        .from('scan_logs')
        .select('id', { count: 'exact', head: true })
        .eq('entity_id', entity.id)
      return count ?? null
    } catch {
      return null
    }
  }

  const scans = getDemoScans()
  const nextCount = (scans[entity.id] ?? 0) + 1
  scans[entity.id] = nextCount
  writeStorage(DEMO_SCANS_KEY, scans)
  return nextCount
}

const DEMO_TEAM_SEED: ProfileRecord[] = [
  {
    id: 'demo-admin-1',
    full_name: 'Aarav Mehta',
    email: 'aarav@kodakey.io',
    org_id: null,
    role: 'org_admin',
    active_industry: 'warehousing-storage',
    qr_created_count: 14,
    created_at: new Date().toISOString(),
  },
  {
    id: 'demo-creator-2',
    full_name: 'Priya Nair',
    email: 'priya@kodakey.io',
    org_id: null,
    role: 'creator',
    active_industry: 'dental-clinic',
    qr_created_count: 9,
    created_at: new Date().toISOString(),
  },
  {
    id: 'demo-operator-3',
    full_name: 'Vikram Singh',
    email: 'vikram@kodakey.io',
    org_id: null,
    role: 'operator',
    active_industry: 'warehousing-storage',
    qr_created_count: 0,
    created_at: new Date().toISOString(),
  },
]

export async function listAuditLogs(isAuthenticated: boolean): Promise<AuditLogRecord[]> {
  if (supabase && isAuthenticated) {
    const { data, error } = await supabase
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200)
    if (!error && data) {
      return data as AuditLogRecord[]
    }
  }

  const demoAudit = readStorage<AuditLogRecord[]>(DEMO_AUDIT_KEY, [])
  if (demoAudit.length > 0) return demoAudit

  return [
    {
      id: 'seed-audit-1',
      org_id: null,
      actor_id: 'demo-admin-1',
      actor_name: 'Aarav Mehta',
      actor_role: 'org_admin',
      action: 'created',
      entity_id: 'seed-box-101',
      entity_code: 'KK-BOX-101',
      industry_slug: 'warehousing-storage',
      details: { title: 'Godown Box #14 — Industrial Brass Valves', purpose: 'Rack A3 inventory tracking' },
      created_at: new Date().toISOString(),
    },
    {
      id: 'seed-audit-2',
      org_id: null,
      actor_id: 'demo-creator-2',
      actor_name: 'Priya Nair',
      actor_role: 'creator',
      action: 'created',
      entity_id: 'seed-wa-202',
      entity_code: 'KK-WA-202',
      industry_slug: 'dental-clinic',
      details: { title: 'KodaKey Support WhatsApp Bot', purpose: 'Patient & warranty WhatsApp triage' },
      created_at: new Date().toISOString(),
    },
  ]
}

export async function listProfiles(isAuthenticated: boolean): Promise<ProfileRecord[]> {
  if (supabase && isAuthenticated) {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: true })
    if (!error && data && data.length > 0) {
      return data as ProfileRecord[]
    }
  }

  const stored = readStorage<ProfileRecord[]>(DEMO_PROFILES_KEY, [])
  if (stored.length > 0) return stored
  writeStorage(DEMO_PROFILES_KEY, DEMO_TEAM_SEED)
  return DEMO_TEAM_SEED
}

export async function updateProfileRecord(
  id: string,
  updates: { role?: UserRole; active_industry?: string },
  isAuthenticated: boolean
): Promise<ProfileRecord | null> {
  if (supabase && isAuthenticated && !id.startsWith('demo-')) {
    const { data, error } = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', id)
      .select('*')
      .maybeSingle()
    if (!error && data) return data as ProfileRecord
  }

  const current = readStorage<ProfileRecord[]>(DEMO_PROFILES_KEY, DEMO_TEAM_SEED)
  const next = current.map((p) => (p.id === id ? { ...p, ...updates } : p))
  writeStorage(DEMO_PROFILES_KEY, next)
  return next.find((p) => p.id === id) ?? null
}

export interface LinkedEntitySummary {
  id: string
  code: string
  title: string
  relation: 'parent' | 'child'
}

export async function getEntityRelationships(
  entityId: string,
  parentEntityId?: string | null
): Promise<LinkedEntitySummary[]> {
  if (!supabase || entityId.startsWith('demo-') || entityId.startsWith('seed-')) {
    return []
  }

  const linked: LinkedEntitySummary[] = []
  const seen = new Set<string>()

  if (parentEntityId) {
    const { data: parentRow } = await supabase
      .from('entities')
      .select('id, code, title')
      .eq('id', parentEntityId)
      .maybeSingle()
    if (parentRow && !seen.has(parentRow.id)) {
      seen.add(parentRow.id)
      linked.push({
        id: parentRow.id,
        code: parentRow.code,
        title: parentRow.title,
        relation: 'parent',
      })
    }
  }

  const { data: childRels } = await supabase
    .from('entity_relationships')
    .select('child_entity_id')
    .eq('parent_entity_id', entityId)

  const childIds = (childRels ?? []).map((r) => r.child_entity_id)
  if (childIds.length > 0) {
    const { data: children } = await supabase
      .from('entities')
      .select('id, code, title')
      .in('id', childIds)
    for (const c of children ?? []) {
      if (!seen.has(c.id)) {
        seen.add(c.id)
        linked.push({ id: c.id, code: c.code, title: c.title, relation: 'child' })
      }
    }
  }

  const { data: parentRels } = await supabase
    .from('entity_relationships')
    .select('parent_entity_id')
    .eq('child_entity_id', entityId)

  const parentIds = (parentRels ?? []).map((r) => r.parent_entity_id)
  if (parentIds.length > 0) {
    const { data: parents } = await supabase
      .from('entities')
      .select('id, code, title')
      .in('id', parentIds)
    for (const p of parents ?? []) {
      if (!seen.has(p.id)) {
        seen.add(p.id)
        linked.push({ id: p.id, code: p.code, title: p.title, relation: 'parent' })
      }
    }
  }

  return linked
}
