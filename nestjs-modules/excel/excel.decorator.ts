import type { IExcelColumnOptions, IExcelFileOptions } from './excel.interface'
import { applyDecorators } from '@nestjs/common'
import 'reflect-metadata'

/**
 * 表格文件装饰器标识
 */
export const EXCEL_FILE_METADATA = 'excel:file'

/**
 * 声明 Excel 文件配置（文件名、工作表名）
 */
export function ExcelFile(options?: IExcelFileOptions) {
  return applyDecorators(
    Reflect.metadata(EXCEL_FILE_METADATA, options),
  )
}

/**
 * 表格列装饰器标识
 */
export const EXCEL_COLUMN_METADATA = 'excel:column'

/**
 * 声明 Excel 列配置（表头、列宽、样式与导出值转换等）
 *
 * 装饰器执行时按字段声明顺序把列定义收集到类元数据，
 * 导出时只输出带该装饰器的字段并保持声明顺序。
 */
export function ExcelColumn(options?: IExcelColumnOptions): PropertyDecorator {
  return (target, propertyKey) => {
    const cls = target.constructor
    const columns = (Reflect.getOwnMetadata(EXCEL_COLUMN_METADATA, cls) ?? []) as Array<IExcelColumnOptions & { key: string }>

    columns.push({
      ...options,
      key: String(propertyKey),
    })
    Reflect.defineMetadata(EXCEL_COLUMN_METADATA, columns, cls)
  }
}
