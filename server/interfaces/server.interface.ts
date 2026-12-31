import type { NodeRequest, NodeResponse } from '@nestjs/platform-node'

/**
 * 扩展后的请求对象类型
 */
export interface IRequest extends NodeRequest {}

/** 响应对象类型别名，供中间件签名使用 */
export interface IResponse extends NodeResponse {}

/** Express 风格的 next 回调，传入 err 表示将错误交给后续错误处理 */
export type INextFunction = (err?: Error) => void
