/**
 * 存储接口的 DTO：直传上传、秒传、分片续传、图片裁剪与文件地址换取。
 */
import { z } from 'zod'
import { SysStorageFileEntityDto } from '~shared/dtos/for-db'
import { StorageBizEnum, StorageBizEnumValues, StorageVisibilityEnum, StorageVisibilityEnumValues } from '~shared/enums'
import { PageReqDto, pageResSchema } from '../page.dto'
import { enumSchema, enumValuesSchema, optionalDateStringSchema, optionalEnumValuesSchema, optionalSchema, optionalString, queryBooleanSchema, requiredString, uuid7Schema } from '../validators'

/**
 * 上传文件查询参数
 */
export const StorageUploadQueryDto = z.object({
  visibility: enumValuesSchema(StorageVisibilityEnumValues, '可见性参数不正确')
    .default(StorageVisibilityEnum.PRIVATE)
    .describe('可见性，公开文件直连访问，私密文件需换取签名地址'),
  biz: enumValuesSchema(StorageBizEnumValues, '业务类型不正确')
    .default(StorageBizEnum.AVATAR)
    .describe('业务类型，作为对象键的二级前缀'),
  compress: queryBooleanSchema(false)
    .describe('是否压缩图片（仅 JPEG / PNG / WebP）'),
})

export type StorageUploadQueryDto = z.infer<typeof StorageUploadQueryDto>

/**
 * 上传文件响应传输对象
 */
export const StorageUploadResDto = z.object({
  id: z.string().describe('文件记录 ID'),
  key: z.string().describe('文件在存储中的路径'),
  visibility: enumSchema(StorageVisibilityEnumValues).describe('可见性'),
  url: z.string().nullable().describe('公开文件的直连地址，私密文件为 null'),
}).meta({ id: 'StorageUploadResDto', description: '上传文件响应' })

export type StorageUploadResDto = z.infer<typeof StorageUploadResDto>

/** 小文件直传大小上限（字节） */
export const STORAGE_DIRECT_MAX_SIZE = 20 * 1024 * 1024

/**
 * 小文件直传初始化请求
 */
export const StorageDirectInitReqDto = z.object({
  fileName: requiredString('文件名不能为空').max(255, '文件名过长').describe('文件名'),
  size: z.number({ error: '文件大小不能为空' })
    .int('文件大小不能为空')
    .positive('文件大小必须大于 0')
    .max(STORAGE_DIRECT_MAX_SIZE, '文件大小超过限制')
    .describe('文件总大小（字节）'),
  contentType: optionalString().describe('文件类型（MIME）'),
  hash: optionalSchema(z.string({ error: '文件哈希格式不正确' }).max(64, '文件哈希格式不正确'))
    .describe('文件内容 SHA-256，用于秒传'),
  visibility: enumValuesSchema(StorageVisibilityEnumValues, '可见性参数不正确')
    .default(StorageVisibilityEnum.PRIVATE)
    .describe('可见性，公开文件直连访问，私密文件需换取签名地址'),
  biz: enumValuesSchema(StorageBizEnumValues, '业务类型不正确')
    .default(StorageBizEnum.ATTACHMENT)
    .describe('业务类型，作为对象键的二级前缀'),
  compress: z.boolean().default(false).describe('是否压缩图片（仅 JPEG / PNG / WebP / AVIF / HEIC）'),
}).meta({ id: 'StorageDirectInitReqDto' })

export type StorageDirectInitReqDto = z.infer<typeof StorageDirectInitReqDto>

/**
 * 小文件直传初始化响应
 *
 * 命中秒传时 `instant` 为 true 并直接返回已有文件，无需上传。
 */
export const StorageDirectSessionResDto = z.object({
  instant: z.boolean().describe('是否命中秒传'),
  file: StorageUploadResDto.nullable().optional().describe('秒传命中的文件'),
  uploadId: z.string().nullable().optional().describe('上传会话 ID'),
  url: z.string().nullable().optional().describe('预签名上传地址'),
  headers: z.record(z.string(), z.string()).nullable().optional().describe('上传时必须携带的请求头'),
  expiresIn: z.number().nullable().optional().describe('地址有效期（秒）'),
}).meta({ id: 'StorageDirectSessionResDto', description: '小文件直传初始化响应' })

export type StorageDirectSessionResDto = z.infer<typeof StorageDirectSessionResDto>

/**
 * 图片裁剪请求
 */
export const StorageImageCropReqDto = z.object({
  x: z.number({ error: '裁剪起点不正确' }).int('裁剪起点不正确').min(0, '裁剪起点不正确').describe('裁剪起点 X'),
  y: z.number({ error: '裁剪起点不正确' }).int('裁剪起点不正确').min(0, '裁剪起点不正确').describe('裁剪起点 Y'),
  width: z.number({ error: '裁剪宽度不正确' }).int('裁剪宽度不正确').positive('裁剪宽度必须大于 0').describe('裁剪宽度'),
  height: z.number({ error: '裁剪高度不正确' }).int('裁剪高度不正确').positive('裁剪高度必须大于 0').describe('裁剪高度'),
}).meta({ id: 'StorageImageCropReqDto' })

export type StorageImageCropReqDto = z.infer<typeof StorageImageCropReqDto>

/**
 * 获取文件访问地址请求参数
 */
export const StorageFileUrlReqDto = z.object({
  id: uuid7Schema('文件 ID 格式不正确').describe('文件记录 ID'),
})

export type StorageFileUrlReqDto = z.infer<typeof StorageFileUrlReqDto>

/**
 * 获取文件访问地址查询参数
 */
export const StorageFileUrlQueryDto = z.object({
  download: queryBooleanSchema(false).describe('是否强制下载'),
})

export type StorageFileUrlQueryDto = z.infer<typeof StorageFileUrlQueryDto>

/**
 * 分页查询存储文件请求
 */
export const FindStorageFilePageReqDto = PageReqDto.extend({
  originalName: optionalString().describe('文件名'),
  biz: optionalEnumValuesSchema(StorageBizEnumValues, '业务类型不正确').describe('业务类型'),
  visibility: optionalEnumValuesSchema(StorageVisibilityEnumValues, '可见性参数不正确').describe('可见性'),
  beginTime: optionalDateStringSchema('开始时间格式不正确').describe('开始时间'),
  endTime: optionalDateStringSchema('结束时间格式不正确').describe('结束时间'),
}).meta({ id: 'FindStorageFilePageReqDto' })

export type FindStorageFilePageReqDto = z.infer<typeof FindStorageFilePageReqDto>

/**
 * 存储文件分页项响应传输对象
 */
const FindStorageFilePageItemResDto = SysStorageFileEntityDto.extend({
  ownerName: z.string().nullable().optional().describe('上传者'),
  url: z.string().nullable().describe('预览 / 缩略图地址，公开文件直连，私密文件为临时签名地址'),
}).meta({ id: 'FindStorageFilePageItemResDto', description: '存储文件分页项响应' })

export const FindStorageFilePageResDto = pageResSchema(FindStorageFilePageItemResDto)
  .meta({ id: 'FindStorageFilePageResDto', description: '存储文件分页响应' })

export type FindStorageFilePageResDto = z.infer<typeof FindStorageFilePageResDto>

/**
 * 文件访问地址响应传输对象
 */
export const StorageFileUrlResDto = z.object({
  url: z.string().describe('文件访问地址'),
  expiresIn: z.number().nullable().describe('地址有效期（秒），公开文件为 null'),
}).meta({ id: 'StorageFileUrlResDto', description: '文件访问地址响应' })

export type StorageFileUrlResDto = z.infer<typeof StorageFileUrlResDto>

/** 分片大小下限（字节），S3 分片上传除最后一片外不得小于 5MB */
export const STORAGE_CHUNK_MIN_SIZE = 5 * 1024 * 1024

/** 分片大小上限（字节） */
export const STORAGE_CHUNK_MAX_SIZE = 10 * 1024 * 1024

/** 分片上传文件总大小上限（字节） */
export const STORAGE_CHUNK_UPLOAD_MAX_SIZE = 1024 * 1024 * 1024

/**
 * 初始化分片上传请求
 */
export const StorageChunkInitReqDto = z.object({
  fingerprint: requiredString('文件指纹不能为空').max(256, '文件指纹过长').describe('文件指纹，用于断点续传'),
  fileName: requiredString('文件名不能为空').max(255, '文件名过长').describe('文件名'),
  size: z.number({ error: '文件大小不能为空' })
    .int('文件大小不能为空')
    .positive('文件大小必须大于 0')
    .max(STORAGE_CHUNK_UPLOAD_MAX_SIZE, '文件大小超过限制')
    .describe('文件总大小（字节）'),
  chunkSize: z.number({ error: '分片大小不能为空' })
    .int('分片大小不能为空')
    .min(STORAGE_CHUNK_MIN_SIZE, '分片大小不能小于 5MB')
    .max(STORAGE_CHUNK_MAX_SIZE, '分片大小不能超过 10MB')
    .describe('分片大小（字节）'),
  contentType: optionalString().describe('文件类型（MIME），用于确定对象元数据与扩展名'),
  hash: optionalSchema(z.string({ error: '文件哈希格式不正确' }).max(64, '文件哈希格式不正确'))
    .describe('文件内容 SHA-256，用于秒传'),
  visibility: enumValuesSchema(StorageVisibilityEnumValues, '可见性参数不正确')
    .default(StorageVisibilityEnum.PRIVATE)
    .describe('可见性，公开文件直连访问，私密文件需换取签名地址'),
  biz: enumValuesSchema(StorageBizEnumValues, '业务类型不正确')
    .default(StorageBizEnum.ATTACHMENT)
    .describe('业务类型，作为对象键的二级前缀'),
}).meta({ id: 'StorageChunkInitReqDto' })

export type StorageChunkInitReqDto = z.infer<typeof StorageChunkInitReqDto>

/**
 * 分片上传会话响应，断点续传时据此跳过已上传分片
 */
export const StorageChunkSessionResDto = z.object({
  uploadId: z.string().describe('上传会话 ID'),
  chunkSize: z.number().describe('分片大小（字节）'),
  totalChunks: z.number().describe('分片总数'),
  uploadedChunks: z.array(z.number()).describe('已上传的分片序号，从 0 开始'),
  uploadedSize: z.number().describe('已上传字节数'),
  instant: z.boolean().describe('是否命中秒传'),
  file: StorageUploadResDto.nullable().optional().describe('秒传命中的文件'),
}).meta({ id: 'StorageChunkSessionResDto', description: '分片上传会话响应' })

export type StorageChunkSessionResDto = z.infer<typeof StorageChunkSessionResDto>

/**
 * 分片序号查询参数
 */
export const StorageChunkPartQueryDto = z.object({
  index: z.coerce.number({ error: '分片序号不正确' })
    .int('分片序号不正确')
    .min(0, '分片序号不正确')
    .describe('分片序号，从 0 开始'),
})

export type StorageChunkPartQueryDto = z.infer<typeof StorageChunkPartQueryDto>

/**
 * 分片预签名地址响应
 *
 * 客户端拿到地址后直接 PUT 分片内容到存储服务，不经过应用转发。
 */
export const StorageChunkPartUrlResDto = z.object({
  url: z.string().describe('分片上传预签名地址'),
  expiresIn: z.number().describe('地址有效期（秒）'),
}).meta({ id: 'StorageChunkPartUrlResDto', description: '分片预签名地址响应' })

export type StorageChunkPartUrlResDto = z.infer<typeof StorageChunkPartUrlResDto>

/**
 * 分片上传会话 ID 路径参数
 */
export const StorageChunkIdReqDto = z.object({
  uploadId: uuid7Schema('上传会话 ID 格式不正确').describe('上传会话 ID'),
})

export type StorageChunkIdReqDto = z.infer<typeof StorageChunkIdReqDto>
