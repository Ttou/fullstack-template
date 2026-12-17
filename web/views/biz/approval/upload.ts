/**
 * 审批附件上传：把表单里的附件控件接到项目现有的私有附件直传。
 *
 * 上传走 `uploadDirect`（内容哈希秒传 + 预签名直传），统一存进 attachments 私有目录；
 * 表单值只保留 `{ id, key, name }` 文件记录，详情页展示文件名并换取临时下载地址。
 */
import type { UploadRequestOptions } from 'element-plus'
import type { IApprovalFormFile } from '~shared/types'
import { StorageBizEnum, StorageVisibilityEnum } from '~shared/enums'
import { uploadDirect } from '~web/utils'

/** 上传成功后写进 el-upload 回调与表单值的文件记录，与 `shared/types` 的 `IApprovalFormFile` 对应 */
export interface IApprovalUploadRecord {
  id: string
  key: string
  name: string
}

/** el-upload 自定义上传实现：成功后把文件记录交还给上传控件 */
export async function requestApprovalUpload(options: UploadRequestOptions) {
  try {
    const result = await uploadDirect(options.file, {
      visibility: StorageVisibilityEnum.PRIVATE,
      biz: StorageBizEnum.ATTACHMENT,
    })

    options.onSuccess({
      id: result.id,
      key: result.key,
      name: options.file.name,
    })
  }
  catch (error) {
    // el-upload 的错误回调要的是带 status / url 的 ajax 错误，业务错误补上这两个字段即可
    const failure = Object.assign(
      error instanceof Error
        ? error
        : new Error('附件上传失败'),
      { status: 0, method: 'PUT', url: '' },
    )

    options.onError(failure as Parameters<UploadRequestOptions['onError']>[0])
  }
}

/** 把表单值收窄成文件记录数组，兼容单个记录与历史字符串值 */
export function readApprovalUploadFiles(value: unknown): IApprovalFormFile[] {
  const list = Array.isArray(value)
    ? value
    : [
        value,
      ]

  return list.filter((item): item is IApprovalFormFile =>
    Boolean(item)
    && typeof item === 'object'
    && typeof (item as IApprovalFormFile).id === 'string')
}

/** 提交前归一化附件值：去掉 url 等临时字段，只保留文件记录 */
export function normalizeApprovalUploadValue(value: unknown): IApprovalFormFile[] {
  return readApprovalUploadFiles(value).map(file => ({
    id: file.id,
    key: file.key,
    name: file.name,
  }))
}
