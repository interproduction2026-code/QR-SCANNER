import type { EntityMetadata, EntityType } from '../types/kodakey'

export interface MetadataFieldDef {
  key: keyof EntityMetadata
  label: string
  placeholder: string
  type?: 'text' | 'date'
}

export interface TemplateConfig {
  type: EntityType
  label: string
  shortLabel: string
  prefix: string
  description: string
  badgeClass: string
  fields: MetadataFieldDef[]
  showTargetUrl?: boolean
  showWhatsApp?: boolean
  showFiles?: boolean
}

export const TEMPLATES: TemplateConfig[] = [
  {
    type: 'box',
    label: 'Box / Godown Inventory',
    shortLabel: 'Box / Inventory',
    prefix: 'KK-BOX',
    description: 'Track carton contents, quantity, batch, and rack location.',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    fields: [
      { key: 'contents', label: 'Box Contents', placeholder: 'e.g. Industrial brass valves (1-inch)' },
      { key: 'quantity', label: 'Quantity', placeholder: 'e.g. 24 pcs' },
      { key: 'batch', label: 'Batch / Lot', placeholder: 'e.g. Batch B2' },
      { key: 'location', label: 'Shelf / Rack Location', placeholder: 'e.g. Rack A3, Godown 2' },
    ],
    showFiles: true,
  },
  {
    type: 'id_pass',
    label: 'Digital ID Pass',
    shortLabel: 'ID Pass',
    prefix: 'KK-ID',
    description: 'Staff, visitor, or contractor badge with role & validity.',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    fields: [
      { key: 'personName', label: 'Person Name', placeholder: 'e.g. Aarav Mehta' },
      { key: 'role', label: 'Role / Title', placeholder: 'e.g. Operations Lead' },
      { key: 'organization', label: 'Organization / Dept', placeholder: 'e.g. KodaKey Logistics' },
      { key: 'validity', label: 'Validity', placeholder: 'e.g. Valid through Dec 2027' },
    ],
    showFiles: true,
  },
  {
    type: 'warranty',
    label: 'Warranty / Product',
    shortLabel: 'Warranty',
    prefix: 'KK-WR',
    description: 'Product serial, purchase date, and warranty expiry.',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    fields: [
      { key: 'modelSerial', label: 'Model / Serial No.', placeholder: 'e.g. KX-400 / SN-882910' },
      { key: 'purchaseDate', label: 'Purchase Date', placeholder: 'YYYY-MM-DD', type: 'date' },
      { key: 'expiryDate', label: 'Warranty Expiry', placeholder: 'YYYY-MM-DD', type: 'date' },
    ],
    showTargetUrl: true,
    showFiles: true,
  },
  {
    type: 'whatsapp',
    label: 'WhatsApp Bot',
    shortLabel: 'WhatsApp Bot',
    prefix: 'KK-WA',
    description: 'Launch WhatsApp with a pre-filled bot trigger & code.',
    badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
    fields: [
      { key: 'department', label: 'Bot / Department', placeholder: 'e.g. Customer Care' },
      { key: 'hours', label: 'Support Hours', placeholder: 'e.g. Mon–Sat, 9 AM – 7 PM' },
    ],
    showWhatsApp: true,
  },
  {
    type: 'link',
    label: 'App / Web Link',
    shortLabel: 'App / Link',
    prefix: 'KK-LN',
    description: 'Direct HTTP/HTTPS URL or mobile app deep link.',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    fields: [],
    showTargetUrl: true,
  },
  {
    type: 'document',
    label: 'Document Vault',
    shortLabel: 'Document',
    prefix: 'KK-DOC',
    description: 'Attach live-updatable PDFs, manuals, or images.',
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
    fields: [],
    showTargetUrl: true,
    showFiles: true,
  },
]

export function getTemplateByType(type: EntityType): TemplateConfig {
  return TEMPLATES.find((t) => t.type === type) ?? TEMPLATES[0]
}

export function generateCodeForType(type: EntityType): string {
  const tpl = getTemplateByType(type)
  const num = Math.floor(100 + Math.random() * 900)
  return `${tpl.prefix}-${num}`
}

export const METADATA_LABELS: Record<string, string> = {
  contents: 'Contents',
  quantity: 'Quantity',
  batch: 'Batch',
  location: 'Location',
  personName: 'Person',
  role: 'Role',
  organization: 'Organization',
  validity: 'Validity',
  modelSerial: 'Model / Serial',
  purchaseDate: 'Purchase Date',
  expiryDate: 'Warranty Expiry',
  department: 'Department',
  hours: 'Hours',
  invoiceNumber: 'Invoice #',
  balanceDue: 'Balance Due',
  dueDate: 'Due Date',
  patientName: 'Patient',
  sku: 'SKU',
  count: 'Count',
  weight: 'Weight',
  parentPallet: 'Parent Pallet / Rack',
}
