import type { IYesOrNoEnum } from '~shared/enums'
import { ExcelColumn, ExcelFile } from '~nestjs-modules/excel'
import { YesOrNoEnum } from '~shared/enums'

/**
 * 系统字典类型导入列
 *
 * 枚举列填写标签（如「是」），导入时按标签反查枚举值
 */
@ExcelFile({
  fileName: '系统字典类型导入模板.xlsx',
  sheetName: '字典类型',
})
export class ImportSystemDictTypeSerDto {
  [key: string]: unknown

  @ExcelColumn({ header: '字典名称' })
  dictName: string

  @ExcelColumn({ header: '字典类型' })
  dictType: string

  @ExcelColumn({ header: '可用状态' })
  isAvailable: string

  @ExcelColumn({ header: '备注' })
  remark: string

  constructor(partial: any) {
    Object.assign(this, partial)
  }
}

/**
 * 系统字典类型导出表
 */
@ExcelFile({
  fileName: '系统字典类型.xlsx',
})
export class ExportSystemDictTypeSerDto {
  @ExcelColumn({ header: 'ID' })
  id: string

  @ExcelColumn({ header: '字典名称' })
  dictName: string

  @ExcelColumn({ header: '字典类型' })
  dictType: string

  @ExcelColumn({
    header: '可用状态',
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
 * 系统字典类型导入模板
 */
export const importSystemDictTypeExcel = () => ImportSystemDictTypeSerDto

/**
 * 系统字典类型导出表
 */
export const exportSystemDictTypeExcel = () => ExportSystemDictTypeSerDto
