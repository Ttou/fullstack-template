import type { IYesOrNoEnum } from '~shared/enums'
import { ExcelColumn, ExcelFile } from '~nestjs-modules/excel'
import { YesOrNoEnum } from '~shared/enums'

/**
 * 系统配置导入列
 *
 * 枚举列填写标签（如「是」），导入时按标签反查枚举值
 */
@ExcelFile({
  fileName: '系统配置导入模板.xlsx',
  sheetName: '系统配置',
})
export class ImportSystemConfigSerDto {
  [key: string]: unknown

  @ExcelColumn({ header: '参数名称' })
  configName: string

  @ExcelColumn({ header: '参数标识' })
  configKey: string

  @ExcelColumn({ header: '参数键值' })
  configValue: string

  @ExcelColumn({ header: '是否可用' })
  isAvailable: string

  @ExcelColumn({ header: '备注' })
  remark: string

  constructor(partial: any) {
    Object.assign(this, partial)
  }
}

/**
 * 系统配置导出表
 */
@ExcelFile({
  fileName: '系统配置.xlsx',
})
export class ExportSystemConfigSerDto {
  @ExcelColumn({ header: 'ID' })
  id: string

  @ExcelColumn({ header: '参数名称' })
  configName: string

  @ExcelColumn({ header: '参数标识' })
  configKey: string

  @ExcelColumn({ header: '参数键值' })
  configValue: string

  @ExcelColumn({
    header: '是否内置参数',
    transform: value => YesOrNoEnum.label(value),
  })
  isBuiltin: IYesOrNoEnum

  @ExcelColumn({
    header: '是否可用',
    transform: value => YesOrNoEnum.label(value),
  })
  isAvailable: IYesOrNoEnum

  @ExcelColumn({ header: '备注' })
  remark: string

  @ExcelColumn({ header: '创建人' })
  createBy: string

  @ExcelColumn({ header: '创建时间' })
  createdAt: Date

  @ExcelColumn({ header: '更新人' })
  updateBy: string

  @ExcelColumn({ header: '更新时间' })
  updatedAt: Date

  constructor(partial: any) {
    Object.assign(this, partial)
  }
}

/**
 * 系统配置导入模板
 */
export const importSystemConfigExcel = () => ImportSystemConfigSerDto

/**
 * 系统配置导出表
 */
export const exportSystemConfigExcel = () => ExportSystemConfigSerDto
