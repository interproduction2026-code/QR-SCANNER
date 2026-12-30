export type EntityType =
  | 'box'
  | 'id_pass'
  | 'warranty'
  | 'whatsapp'
  | 'link'
  | 'document'

export type EntityStatus = 'active' | 'revoked'

export type EntityVisibility = 'public_summary' | 'pin_protected' | 'private'

export type UserRole =
  | 'super_admin'
  | 'org_admin'
  | 'industry_admin'
  | 'creator'
  | 'operator'
  | 'viewer'

export type FileType = 'pdf' | 'image'

export interface OrganizationRecord {
  id: string
  name: string
  slug: string
  plan: string
  created_at: string
}

export interface ProfileRecord {
  id: string
  full_name: string | null
  email: string | null
  org_id: string | null
  role: UserRole
  active_industry: string
  qr_created_count: number
  created_at: string
}

export interface IndustryTemplateRecord {
  slug: string
  name: string
  group_name: string
  scan_only_default: boolean
  is_primary: boolean
  enabled_types: EntityType[]
  schema_hint: string
}

export interface EntityRelationshipRecord {
  id: string
  parent_entity_id: string
  child_entity_id: string
  relation_type: string
  created_at: string
}

export interface AuditLogRecord {
  id: string
  org_id: string | null
  actor_id: string | null
  actor_name: string | null
  actor_role: string | null
  action: string
  entity_id: string | null
  entity_code: string | null
  industry_slug: string | null
  details: Record<string, unknown>
  created_at: string
}

export interface EntityMetadata {
  // Box / Godown Inventory
  contents?: string
  quantity?: string
  batch?: string
  location?: string
  // Digital ID Pass
  personName?: string
  role?: string
  organization?: string
  validity?: string
  // Warranty / Product
  modelSerial?: string
  purchaseDate?: string
  expiryDate?: string
  // WhatsApp / Extra
  department?: string
  hours?: string
  [key: string]: string | undefined
}

export interface EntityRecord {
  id: string
  code: string
  type: EntityType
  title: string
  public_summary: string
  target_url: string | null
  whatsapp_number: string | null
  whatsapp_message: string | null
  is_private: boolean
  metadata: EntityMetadata
  status: EntityStatus
  org_id?: string | null
  industry_slug?: string
  created_by?: string | null
  created_by_name?: string | null
  purpose?: string
  parent_entity_id?: string | null
  visibility?: EntityVisibility
  access_pin_hash?: string | null
  created_at: string
  updated_at: string
}

export interface EntityFileRecord {
  id: string
  entity_id: string
  file_name: string
  file_type: FileType
  file_url: string
  created_at: string
}

export interface ScanLogRecord {
  id: string
  entity_id: string
  device_type: string
  scanned_at: string
}

export interface EntityWithStats extends EntityRecord {
  files: EntityFileRecord[]
  scan_count: number
}

export interface EntityUpsertPayload {
  id?: string
  code: string
  type: EntityType
  title: string
  public_summary: string
  target_url: string | null
  whatsapp_number: string | null
  whatsapp_message: string | null
  is_private: boolean
  metadata: EntityMetadata
  status: EntityStatus
  org_id?: string | null
  industry_slug?: string
  created_by?: string | null
  created_by_name?: string | null
  purpose?: string
  parent_entity_id?: string | null
  visibility?: EntityVisibility
  access_pin_hash?: string | null
}
