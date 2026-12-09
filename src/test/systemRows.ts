import type { DarpanSystemOptionInput } from '../lib/utils/darpanSystems'

/** DAR-BE-314. The top-level DarpanSystemSource rows as the seed data names them (DarpanSystemSourceSeedData.xml). */
export const TEST_SYSTEM_ROWS: DarpanSystemOptionInput[] = [
  { enumId: 'OMS', enumCode: 'HOTWAX', description: 'HotWax' },
  { enumId: 'SHOPIFY', enumCode: 'SHOPIFY', description: 'Shopify' },
  { enumId: 'NETSUITE', enumCode: 'NETSUITE', description: 'NetSuite' },
  { enumId: 'SAPI', enumCode: 'SAPI', description: 'SAPI' },
]
