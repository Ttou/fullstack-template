import type { ConfigurableModuleOptionsFactory } from '@nestjs/common'
import type { AddWorksheetOptions, ColumnDefn } from 'documonster/excel'

/**
 * 表格模块的配置、文件与列定义类型。
 */

/**
 * 表格文件配置
 */
export interface IExcelFileOptions {
  /**
   * 文件名
   */
  fileName?: string
  /**
   * 工作表名
   */
  sheetName?: string
  /**
   * 工作表配置
   */
  sheetOptions?: AddWorksheetOptions
}

/**
 * 表格列配置
 *
 * transform 在导出时把单元格原始值转换为展示值（如枚举值转标签）。
 */
export type IExcelColumnOptions = ColumnDefn & {
  transform?: (value: any, row: any) => unknown
}

export interface ExcelModuleOptions {
  /**
   * 默认工作表名
   */
  defaultSheetName?: string | (() => string)
  /**
   * 默认文件名
   */
  defaultFileName?: string | (() => string)
}

export interface ExcelModuleOptionsFactory extends ConfigurableModuleOptionsFactory<ExcelModuleOptions, 'createExcelOptions'> {}
