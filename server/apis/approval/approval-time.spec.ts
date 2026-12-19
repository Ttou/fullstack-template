import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildApprovalCreatedAtFilter, formatApprovalTime, toApprovalDate } from './approval-time.ts'

describe('approval time boundaries', () => {
  it('interprets local datetime strings in the business timezone', () => {
    assert.equal(formatApprovalTime('2026-12-19 00:00:00', 'Asia/Shanghai'), '2026-12-19 00:00:00')
    assert.equal(
      toApprovalDate('2026-12-19 00:00:00', 'Asia/Shanghai').toISOString(),
      '2026-12-18T16:00:00.000Z',
    )
  })

  it('keeps explicit offsets and converts them to the configured timezone', () => {
    assert.equal(formatApprovalTime('2026-12-18T16:00:00.000Z', 'Asia/Shanghai'), '2026-12-19 00:00:00')
    assert.equal(formatApprovalTime('2026-12-19T00:00:00+08:00', 'UTC'), '2026-12-18 16:00:00')
  })

  it('applies endTime even when beginTime is omitted', () => {
    assert.equal(buildApprovalCreatedAtFilter({}, 'Asia/Shanghai'), null)

    const endOnly = buildApprovalCreatedAtFilter({ endTime: '2026-12-19 23:59:59' }, 'Asia/Shanghai')
    assert.ok(endOnly)
    assert.equal(endOnly?.$gte, undefined)
    assert.equal(endOnly?.$lte?.toISOString(), '2026-12-19T15:59:59.000Z')
  })

  it('builds an inclusive range when both boundaries exist', () => {
    const range = buildApprovalCreatedAtFilter({
      beginTime: '2026-12-19 00:00:00',
      endTime: '2026-12-19 23:59:59',
    }, 'Asia/Shanghai')

    assert.equal(range?.$gte?.toISOString(), '2026-12-18T16:00:00.000Z')
    assert.equal(range?.$lte?.toISOString(), '2026-12-19T15:59:59.000Z')
  })
})
