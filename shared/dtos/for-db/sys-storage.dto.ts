import type { SysStorageFileEntity } from '~db/entities/sys-storage-file.entity'
import { z } from 'zod'
import { StorageBizEnumValues, StorageVisibilityEnumValues } from '~shared/enums'
import { enumSchema } from '../validators'
import { BaseEntityDto } from './base.dto'
import { defineEntityDtoSchema } from './entity-constraint'

/**
 * 存储文件
 */
export const SysStorageFileEntityDto = defineEntityDtoSchema<SysStorageFileEntity>()(BaseEntityDto.extend({
  key: z.string().describe('存储路径'),
  visibility: enumSchema(StorageVisibilityEnumValues).describe('可见性'),
  biz: enumSchema(StorageBizEnumValues).describe('业务类型'),
  originalName: z.string().describe('原始文件名'),
  contentType: z.string().describe('文件类型'),
  size: z.number().describe('文件大小（字节）'),
  ownerId: z.string().describe('上传者 ID'),
  hash: z.string().nullable().describe('文件内容 SHA-256，用于秒传'),
}), { id: 'SysStorageFileEntityDto', description: '存储文件' })

export type SysStorageFileEntityDto = z.infer<typeof SysStorageFileEntityDto>
