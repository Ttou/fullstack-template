import type { IYesOrNoEnum } from '~shared/enums'
import { ExcelColumn, ExcelFile } from '~nestjs-modules/excel'
import { YesOrNoEnum } from '~shared/enums'

/**
 * 系统用户导出表
 */
@ExcelFile({
  fileName: '系统用户.xlsx',
})
export class ExportSystemUserSerDto {
  @ExcelColumn({ header: 'ID' })
  id: string

  @ExcelColumn({ header: '账号' })
  userName: string

  @ExcelColumn({ header: '昵称' })
  nickName: string

  @ExcelColumn({ header: '手机号码' })
  phone: string

  @ExcelColumn({ header: '邮箱' })
  email: string

  @ExcelColumn({ header: '性别' })
  sex: string

  @ExcelColumn({
    header: '是否可用',
    transform: value => YesOrNoEnum.label(value),
  })
  isAvailable: IYesOrNoEnum

  @ExcelColumn({ header: '备注' })
  remark: string

  @ExcelColumn({
    header: '是否删除',
    transform: value => YesOrNoEnum.label(value),
  })
  isDelete: IYesOrNoEnum

  @ExcelColumn({ header: '头像' })
  avatar: string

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
 * 系统用户导入列
 *
 * 只声明模板里出现的列，导入时按这份定义顺序逐列取值
 */
@ExcelFile({
  fileName: '系统用户导入模板.xlsx',
  sheetName: '系统用户',
})
export class ImportSystemUserSerDto {
  [key: string]: unknown

  @ExcelColumn({ header: '账号' })
  userName: string

  @ExcelColumn({ header: '昵称' })
  nickName: string

  @ExcelColumn({ header: '手机号码' })
  phone: string

  @ExcelColumn({ header: '邮箱' })
  email: string

  @ExcelColumn({ header: '性别' })
  sex: string

  @ExcelColumn({ header: '角色标识（逗号分隔）' })
  roleKeys: string

  @ExcelColumn({ header: '部门标识（逗号分隔）' })
  deptKeys: string

  @ExcelColumn({ header: '岗位标识（逗号分隔）' })
  postKeys: string

  @ExcelColumn({ header: '备注' })
  remark: string

  constructor(partial: any) {
    Object.assign(this, partial)
  }
}

/**
 * 系统用户导出表
 */
export const exportSystemUserExcel = () => ExportSystemUserSerDto

/**
 * 系统用户导入模板
 */
export const importSystemUserExcel = () => ImportSystemUserSerDto
