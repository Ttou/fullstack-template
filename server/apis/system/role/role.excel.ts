import type { IDataScopeEnum, IYesOrNoEnum } from '~shared/enums'
import { ExcelColumn, ExcelFile } from '~nestjs-modules/excel'
import { DataScopeEnum, YesOrNoEnum } from '~shared/enums'

/**
 * 系统角色导入列
 *
 * 枚举列填写标签（如「全部数据」「是」），导入时按标签反查枚举值
 */
@ExcelFile({
  fileName: '系统角色导入模板.xlsx',
  sheetName: '系统角色',
})
export class ImportSystemRoleSerDto {
  [key: string]: unknown

  @ExcelColumn({ header: '角色标识' })
  roleKey: string

  @ExcelColumn({ header: '角色名称' })
  roleName: string

  @ExcelColumn({ header: '数据范围' })
  dataScope: string

  @ExcelColumn({ header: '是否可用' })
  isAvailable: string

  @ExcelColumn({ header: '备注' })
  remark: string

  constructor(partial: any) {
    Object.assign(this, partial)
  }
}

/**
 * 系统角色导出表
 */
@ExcelFile({
  fileName: '系统角色.xlsx',
})
export class ExportSystemRoleSerDto {
  @ExcelColumn({ header: 'ID' })
  id: string

  @ExcelColumn({ header: '角色键值' })
  roleKey: string

  @ExcelColumn({ header: '角色名称' })
  roleName: string

  @ExcelColumn({
    header: '数据范围',
    transform: value => DataScopeEnum.label(value),
  })
  dataScope: IDataScopeEnum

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
 * 系统角色导入模板
 */
export const importSystemRoleExcel = () => ImportSystemRoleSerDto

/**
 * 系统角色导出表
 */
export const exportSystemRoleExcel = () => ExportSystemRoleSerDto
