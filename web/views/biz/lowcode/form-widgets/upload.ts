/**
 * 低代码附件 / 图片上传：接入项目私有存储直传，表单值只保留文件记录。
 */
import type { UploadRequestOptions } from 'element-plus'
import type { ILowcodeFormFile } from '~shared/types'
import { StorageBizEnum, StorageVisibilityEnum } from '~shared/enums'
import { uploadDirect } from '~web/utils'

export interface ILowcodeUploadRecord {
  id: string
  key: string
  name: string
}

/** el-upload 自定义上传实现：附件与图片统一走私密直传 */
export async function requestLowcodeUpload(options: UploadRequestOptions, image = false) {
  try {
    const result = await uploadDirect(options.file, {
      visibility: StorageVisibilityEnum.PRIVATE,
      biz: image ? StorageBizEnum.IMAGE : StorageBizEnum.ATTACHMENT,
      compress: image,
    })

    options.onSuccess({
      id: result.id,
      key: result.key,
      name: options.file.name,
    })
  }
  catch (error) {
    const failure = Object.assign(
      error instanceof Error
        ? error
        : new Error('文件上传失败'),
      { status: 0, method: 'PUT', url: '' },
    )

    options.onError(failure as Parameters<UploadRequestOptions['onError']>[0])
  }
}

/** 把表单值收窄成文件记录数组，兼容单个记录与历史字符串值 */
export function readLowcodeUploadFiles(value: unknown): ILowcodeFormFile[] {
  const list = Array.isArray(value)
    ? value
    : [value]

  return list.filter((item): item is ILowcodeFormFile =>
    Boolean(item)
    && typeof item === 'object'
    && typeof (item as ILowcodeFormFile).id === 'string')
}
