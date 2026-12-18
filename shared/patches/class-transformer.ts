/**
 * class-transformer 性能补丁（导入即生效）。
 *
 * `plainToInstance` / `instanceToPlain` 会为每个字段反复调用元数据仓库：
 * `getExposedMetadatas`、`getExcludedMetadatas` 每次都重建数组并遍历祖先类，
 * `getExposedProperties` / `getExcludedProperties` 还会按转换类型重复过滤。
 * 这里按目标类（及转换类型）缓存结果，并在新增 expose/exclude 元数据时整体失效。
 *
 * 元数据仓库未从包根导出，且 cjs / esm5 分发在不同运行环境各自生效：
 * - Node（开发期 SSR 外部化依赖）：使用 cjs
 * - 浏览器与打包产物：使用 esm5
 * 因此按两种分发分别尝试加载并打补丁。
 */

interface ExposeMetadataLike {
  propertyName?: string
}

interface MetadataStorageLike {
  getExposedMetadatas: (target: unknown) => ExposeMetadataLike[]
  getExcludedMetadatas: (target: unknown) => ExposeMetadataLike[]
  getExposedProperties: (target: unknown, transformationType: number) => string[]
  getExcludedProperties: (target: unknown, transformationType: number) => string[]
  addExposeMetadata: (metadata: unknown) => void
  addExcludeMetadata: (metadata: unknown) => void
}

/** Symbol.for 保证开发期模块热重载后不会重复包裹同一个元数据仓库 */
const PATCHED = Symbol.for('fullstack-template:class-transformer-patched')

/** 只有类或对象才能作为 WeakMap 键，其余入参直接走原逻辑 */
function isCacheableTarget(target: unknown): target is object {
  return (typeof target === 'object' && target !== null) || typeof target === 'function'
}

function patchStorage(storage: MetadataStorageLike) {
  const markedStorage = storage as MetadataStorageLike & Record<symbol, unknown>
  if (markedStorage[PATCHED]) {
    return
  }
  markedStorage[PATCHED] = true

  let exposedMetadatasCache = new WeakMap<object, ExposeMetadataLike[]>()
  let excludedMetadatasCache = new WeakMap<object, ExposeMetadataLike[]>()
  let exposedPropertiesCache = new WeakMap<object, Map<number, string[]>>()
  let excludedPropertiesCache = new WeakMap<object, Map<number, string[]>>()

  const originalGetExposedMetadatas = storage.getExposedMetadatas.bind(storage)
  const originalGetExcludedMetadatas = storage.getExcludedMetadatas.bind(storage)
  const originalGetExposedProperties = storage.getExposedProperties.bind(storage)
  const originalGetExcludedProperties = storage.getExcludedProperties.bind(storage)
  const originalAddExposeMetadata = storage.addExposeMetadata.bind(storage)
  const originalAddExcludeMetadata = storage.addExcludeMetadata.bind(storage)

  storage.getExposedMetadatas = (target) => {
    if (!isCacheableTarget(target)) {
      return originalGetExposedMetadatas(target)
    }

    const cached = exposedMetadatasCache.get(target)
    if (cached) {
      return cached
    }

    const metadatas = originalGetExposedMetadatas(target)
    exposedMetadatasCache.set(target, metadatas)
    return metadatas
  }

  storage.getExcludedMetadatas = (target) => {
    if (!isCacheableTarget(target)) {
      return originalGetExcludedMetadatas(target)
    }

    const cached = excludedMetadatasCache.get(target)
    if (cached) {
      return cached
    }

    const metadatas = originalGetExcludedMetadatas(target)
    excludedMetadatasCache.set(target, metadatas)
    return metadatas
  }

  storage.getExposedProperties = (target, transformationType) => {
    if (!isCacheableTarget(target)) {
      return originalGetExposedProperties(target, transformationType)
    }

    let byType = exposedPropertiesCache.get(target)
    if (!byType) {
      byType = new Map()
      exposedPropertiesCache.set(target, byType)
    }

    const cached = byType.get(transformationType)
    if (cached) {
      return cached
    }

    const properties = originalGetExposedProperties(target, transformationType)
    byType.set(transformationType, properties)
    return properties
  }

  storage.getExcludedProperties = (target, transformationType) => {
    if (!isCacheableTarget(target)) {
      return originalGetExcludedProperties(target, transformationType)
    }

    let byType = excludedPropertiesCache.get(target)
    if (!byType) {
      byType = new Map()
      excludedPropertiesCache.set(target, byType)
    }

    const cached = byType.get(transformationType)
    if (cached) {
      return cached
    }

    const properties = originalGetExcludedProperties(target, transformationType)
    byType.set(transformationType, properties)
    return properties
  }

  // 新增元数据时让缓存整体失效，避免后注册的 @Expose / @Exclude 不生效
  const invalidateCaches = () => {
    exposedMetadatasCache = new WeakMap()
    excludedMetadatasCache = new WeakMap()
    exposedPropertiesCache = new WeakMap()
    excludedPropertiesCache = new WeakMap()
  }

  storage.addExposeMetadata = (metadata) => {
    originalAddExposeMetadata(metadata)
    invalidateCaches()
  }

  storage.addExcludeMetadata = (metadata) => {
    originalAddExcludeMetadata(metadata)
    invalidateCaches()
  }
}

/**
 * 按当前运行环境可用的分发应用补丁；重复调用不会重复包裹。
 */
export async function patchClassTransformer() {
  try {
    const { defaultMetadataStorage } = await import('class-transformer/cjs/storage.js')
    patchStorage(defaultMetadataStorage as MetadataStorageLike)
  }
  catch {
    // Node 原生无法解析 esm5 分发的裸相对导入，cjs 分发不可用时忽略
  }

  try {
    const { defaultMetadataStorage } = await import('class-transformer/esm5/storage')
    patchStorage(defaultMetadataStorage as MetadataStorageLike)
  }
  catch {
    // 浏览器与打包环境才可解析 esm5 分发，Node 环境下解析失败时忽略
  }
}
