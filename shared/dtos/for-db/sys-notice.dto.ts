import type { SysNoticeEntity } from '~db/entities/sys-notice.entity'
import { z } from 'zod'
import { NoticeStatusEnumValues, NoticeTypeEnumValues, YesOrNoEnumValues } from '~shared/enums'
import { enumSchema } from '../validators'
import { BaseEntityDto } from './base.dto'
import { defineEntityDtoSchema } from './entity-constraint'

/**
 * 系统通知公告
 */
export const SysNoticeEntityDto = defineEntityDtoSchema<SysNoticeEntity>()(BaseEntityDto.extend({
  noticeTitle: z.string().describe('公告标题'),
  noticeType: enumSchema(NoticeTypeEnumValues).describe('公告类型'),
  noticeContent: z.string().describe('公告内容'),
  status: enumSchema(NoticeStatusEnumValues).describe('状态'),
  isDelete: enumSchema(YesOrNoEnumValues).describe('是否删除'),
  remark: z.string().nullable().describe('备注'),
}), { id: 'SysNoticeEntityDto', description: '系统通知公告' })

export type SysNoticeEntityDto = z.infer<typeof SysNoticeEntityDto>
