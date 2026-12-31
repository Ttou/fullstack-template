/**
 * 操作日志 Excel 导出表定义。
 */
import type { IOperLogBusinessTypeEnum } from '~shared/enums'
import { ExcelColumn, ExcelFile } from '~nestjs-modules/excel'
import { OperLogBusinessTypeEnum } from '~shared/enums'

/**
 * 操作日志导出表
 */
@ExcelFile({
  fileName: '操作日志.xlsx',
})
export class ExportMonitorOperLogSerDto {
  @ExcelColumn({ header: '操作模块' })
  title: string

  @ExcelColumn({
    header: '业务类型',
    transform: value => OperLogBusinessTypeEnum.label(value),
  })
  businessType: IOperLogBusinessTypeEnum

  @ExcelColumn({ header: '操作方法' })
  method: string

  @ExcelColumn({ header: '请求方式' })
  requestMethod: string

  @ExcelColumn({ header: '操作人' })
  operName: string

  @ExcelColumn({ header: '请求地址' })
  operUrl: string

  @ExcelColumn({ header: '请求IP' })
  operIp: string

  @ExcelColumn({ header: '请求地点' })
  location: string

  @ExcelColumn({ header: '请求状态' })
  status: number

  @ExcelColumn({ header: '请求参数' })
  operParam: string

  @ExcelColumn({ header: '错误信息' })
  errorMsg: string

  @ExcelColumn({ header: '操作时间' })
  operateTime: Date

  @ExcelColumn({ header: '耗时(ms)' })
  costTime: number

  constructor(partial: any) {
    Object.assign(this, partial)
  }
}

/**
 * 操作日志导出表
 */
export const exportMonitorOperLogExcel = () => ExportMonitorOperLogSerDto
