import type { IYesOrNoEnum } from '~shared/enums'
import { ExcelColumn, ExcelFile } from '~nestjs-modules/excel'
import { YesOrNoEnum } from '~shared/enums'

/**
 * 系统部门导出表
 */
@ExcelFile({
  fileName: '系统部门.xlsx',
})
export class ExportSystemDeptSerDto {
  @ExcelColumn({ header: 'ID' })
  id: string

  @ExcelColumn({ header: '部门标识' })
  deptKey: string

  @ExcelColumn({ header: '部门名称' })
  deptName: string

  @ExcelColumn({ header: '上级部门标识' })
  parentKey: string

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
 * 系统部门导入列
 *
 * 上级部门用「部门标识」关联，同一文件内可先建父级再建子级
 */
@ExcelFile({
  fileName: '系统部门导入模板.xlsx',
  sheetName: '系统部门',
})
export class ImportSystemDeptSerDto {
  [key: string]: unknown

  @ExcelColumn({ header: '部门标识' })
  deptKey: string

  @ExcelColumn({ header: '部门名称' })
  deptName: string

  @ExcelColumn({ header: '上级部门标识' })
  parentKey: string

  @ExcelColumn({ header: '是否可用' })
  isAvailable: string

  @ExcelColumn({ header: '备注' })
  remark: string

  constructor(partial: any) {
    Object.assign(this, partial)
  }
}

/**
 * 系统部门导出表
 */
export const exportSystemDeptExcel = () => ExportSystemDeptSerDto

/**
 * 系统部门导入模板
 */
export const importSystemDeptExcel = () => ImportSystemDeptSerDto
