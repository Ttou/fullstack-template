import { z } from 'zod'

/**
 * 导入失败明细
 *
 * `values` 与导入表头顺序一致，便于前端直接回填为表格并下载。
 */
export const ImportFailureDto = z.object({
  row: z.number().describe('Excel 行号'),
  reason: z.string().describe('失败原因'),
  values: z.array(z.string()).describe('原始行数据（与导入表头顺序一致）'),
}).meta({ id: 'ImportFailureDto', description: '导入失败明细' })

export type ImportFailureDto = z.infer<typeof ImportFailureDto>

/**
 * 导入任务创建结果
 *
 * 文件解析后返回任务 ID，进度与结果通过 SSE 推送。
 */
export const ImportTaskStartResDto = z.object({
  taskId: z.string().describe('导入任务 ID'),
}).meta({ id: 'ImportTaskStartResDto', description: '导入任务创建结果' })

export type ImportTaskStartResDto = z.infer<typeof ImportTaskStartResDto>

/**
 * 通用导入结果
 */
export const ImportResultDto = z.object({
  success: z.number().describe('成功数'),
  fail: z.number().describe('失败数'),
  headers: z.array(z.string()).describe('导入表头'),
  items: z.array(ImportFailureDto).describe('失败明细'),
}).meta({ id: 'ImportResultDto', description: '通用导入结果' })

export type ImportResultDto = z.infer<typeof ImportResultDto>
