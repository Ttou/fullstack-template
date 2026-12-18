import type { MetadataStorage } from 'class-validator'
import { getMetadataStorage } from 'class-validator'

/**
 * class-validator 性能补丁（调用后生效）。
 *
 * 每次 `validate` 都会调用 `getTargetValidationMetadatas` 遍历全部注册元数据并扫描继承链，
 * 再由 `groupByPropertyName` 重复分组；这两步结果在装饰器注册完成后不再变化。
 * 这里按目标类与校验选项缓存结果，并在新增元数据时整体失效，避免同一 DTO 重复解析。
 */

type ValidationMetadata = Parameters<MetadataStorage['addValidationMetadata']>[0]
type GroupedMetadatas = ReturnType<MetadataStorage['groupByPropertyName']>

/** Symbol.for 保证开发期模块热重载后不会重复包裹同一个元数据仓库 */
const PATCHED = Symbol.for('fullstack-template:class-validator-patched')

/**
 * 包裹 class-validator 的元数据仓库；重复调用不会重复包裹。
 */
export function patchClassValidator() {
  const storage = getMetadataStorage() as MetadataStorage & Record<symbol, unknown>
  if (storage[PATCHED]) {
    return
  }
  storage[PATCHED] = true

  let targetMetadatasCache = new Map<unknown, Map<string, ValidationMetadata[]>>()
  let groupedMetadatasCache = new WeakMap<ValidationMetadata[], GroupedMetadatas>()

  const originalGetTargetMetadatas = storage.getTargetValidationMetadatas.bind(storage)
  const originalGroupByPropertyName = storage.groupByPropertyName.bind(storage)
  const originalAddValidationMetadata = storage.addValidationMetadata.bind(storage)

  storage.getTargetValidationMetadatas = (targetConstructor, targetSchema, always, strictGroups, groups) => {
    const cacheKey = `${targetSchema ?? ''}|${always ? 1 : 0}|${strictGroups ? 1 : 0}|${groups?.join('\u0000') ?? ''}`
    let byOption = targetMetadatasCache.get(targetConstructor)
    if (!byOption) {
      byOption = new Map()
      targetMetadatasCache.set(targetConstructor, byOption)
    }

    const cached = byOption.get(cacheKey)
    if (cached) {
      return cached
    }

    const metadatas = originalGetTargetMetadatas(targetConstructor, targetSchema, always, strictGroups, groups)
    byOption.set(cacheKey, metadatas)
    return metadatas
  }

  storage.groupByPropertyName = (metadata) => {
    const cached = groupedMetadatasCache.get(metadata)
    if (cached) {
      return cached
    }

    const grouped = originalGroupByPropertyName(metadata)
    groupedMetadatasCache.set(metadata, grouped)
    return grouped
  }

  // 新增元数据（含运行时 validation schema）时让缓存整体失效，保证后续校验结果正确
  storage.addValidationMetadata = (metadata) => {
    originalAddValidationMetadata(metadata)
    targetMetadatasCache = new Map()
    groupedMetadatasCache = new WeakMap()
  }
}
