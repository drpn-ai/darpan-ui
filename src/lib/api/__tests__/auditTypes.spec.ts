import { describe, expect, expectTypeOf, it } from 'vitest'
import type { Schemas } from '../generated'
import type {
  AcknowledgeFindingResponse,
  AuditAcknowledgement,
  AuditFeedbackNote,
  AuditListItem,
  AuditReport,
  GetAuditReportResponse,
  GetAuditsResponse,
  GetFindingFeedbackResponse,
  Narrow,
  ReopenAcknowledgementResponse,
  VerifyAuditFindingsResponse,
} from '../auditTypes'

/**
 * DAR-OPS-029 S99-131/132. Audit replies take their envelope from the contract and type only the fields the audit pages
 * read (the contract serves the assembler's JSON as open maps). These checks run in vue-tsc (npm run type-check).
 */
describe('audit reply types', () => {
  it('take the envelope from the contract and type the payload', () => {
    expectTypeOf<GetAuditsResponse['messages']>().toEqualTypeOf<Schemas['GetAuditsResult']['messages']>()
    expectTypeOf<GetAuditsResponse['audits']>().toEqualTypeOf<AuditListItem[] | undefined>()
    expectTypeOf<GetAuditReportResponse['report']>().toEqualTypeOf<AuditReport | null | undefined>()
    expectTypeOf<AcknowledgeFindingResponse['acknowledgement']>().toEqualTypeOf<AuditAcknowledgement | undefined>()
    expectTypeOf<GetFindingFeedbackResponse['notes']>().toEqualTypeOf<AuditFeedbackNote[]>()
    expectTypeOf<ReopenAcknowledgementResponse>().toEqualTypeOf<Schemas['DeleteAuditFindingAcknowledgementResult']>()
    expectTypeOf<VerifyAuditFindingsResponse>().toEqualTypeOf<Schemas['VerifyAuditFindingsResult']>()
    expect(true).toBe(true)
  })

  it('refuses to type a field the contract does not declare', () => {
    // @ts-expect-error a field the backend never sends (or dropped) is a compile error, not a silent extra.
    type Drifted = Narrow<Schemas['GetAuditsResult'], { auditz?: AuditListItem[] }>
    expectTypeOf<Drifted>().not.toBeAny()
    expect(true).toBe(true)
  })
})
