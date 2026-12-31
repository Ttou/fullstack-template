import type { StreamableFileOptions } from '@nestjs/common/file-stream/interfaces/index.js'
import type { Readable } from 'node:stream'
import type { ExcelModuleOptions, IExcelColumnOptions, IExcelFileOptions } from './excel.interface'
import { PassThrough } from 'node:stream'
import { Inject, Injectable, Logger, StreamableFile } from '@nestjs/common'
import { Stream, Workbook } from 'documonster/excel'
import { isFunction } from 'es-toolkit'
import { defaultOptions } from './excel.constant'
import { EXCEL_COLUMN_METADATA, EXCEL_FILE_METADATA } from './excel.decorator'
import { MODULE_OPTIONS_TOKEN } from './excel.module-define'

type ClassConstructor<T = any> = new (...args: any[]) => T
type ColumnDefinition = IExcelColumnOptions & { key: string }

/**
 * 表格服务：基于 documonster 流式读写 xlsx。
 *
 * 列顺序与表头由 DTO 类上的 `@ExcelColumn` 决定，
 * 导出时只输出带该装饰器的字段，并按列配置的 `transform` 转换展示值。
 */
@Injectable()
export class ExcelService {
  private readonly logger = new Logger(ExcelService.name)
  private options: ExcelModuleOptions

  constructor(
    @Inject(MODULE_OPTIONS_TOKEN) private moduleOptions: ExcelModuleOptions,
  ) {
    this.options = Object.assign({}, defaultOptions, this.moduleOptions)
  }

  /**
   * 导入表格
   *
   * 按 DTO 字段顺序读取列，只取原始单元格值，不做校验与转换：
   * 空单元格同样要能落到对象上，缺失值与业务规则交由调用方判断
   */
  async importFile<T>(cls: ClassConstructor<T>, fileStream: Readable): Promise<T[]> {
    const workbookReader = new Stream.WorkbookReader(fileStream, {
      sharedStrings: 'cache',
      hyperlinks: 'ignore',
      styles: 'ignore',
    })
    const keys = this.getKeys(cls)
    const result: T[] = []
    let rowCount = 0

    for await (const worksheetReader of workbookReader) {
      for await (const row of worksheetReader) {
        rowCount++

        // 跳过表头
        if (rowCount === 1) {
          continue
        }

        const obj: Record<string, any> = {}

        keys.forEach((key, index) => {
          obj[key] = Stream.getCellValue(Stream.getRowCell(row, index + 1))
        })

        result.push(obj as T)
      }
    }

    return result
  }

  /** 导出为流式响应：数据分批写入 PassThrough，返回 StreamableFile 供 Nest 直接下发 */
  exportFile(cls: ClassConstructor<any>, data: any[]) {
    const stream = new PassThrough()
    const streamableFileOptions = this.getStreamableFileOptions(cls)

    this.createWorkbook(stream, cls, data).catch((err) => {
      this.logger.error('导出大文件失败', err)
      stream.destroy(err)
    })

    return new StreamableFile(stream, streamableFileOptions)
  }

  /** 导入表头：与 importFile 的读取顺序一致 */
  getHeaders(cls: ClassConstructor<any>) {
    return this.getColumns(cls).map(column => String(column.header ?? column.key))
  }

  private async createWorkbook(stream: PassThrough, cls: ClassConstructor<any>, data: any[]) {
    const wb = new Stream.WorkbookWriter({
      stream,
      useSharedStrings: true,
      useStyles: false,
    })
    const { fileName, sheetName, sheetOptions } = this.getFileOptions(cls)
    const ws = Workbook.addWorksheet(wb, sheetName || this.defaultSheetName!, sheetOptions)
    const columns = this.getColumns(cls)
    const rows = this.getRows(cls, data)

    // transform 仅用于行数据转换，不传给 documonster 列定义
    ws.columns = columns.map(({ transform: _, ...column }) => column)

    // 每 1000 行让出一次事件循环，避免大文件写入长时间阻塞
    const BATCH_SIZE = 1000
    const TOTAL_ROWS = rows.length

    this.logger.debug(`${fileName} 开始写入大文件流`)

    for (let i = 0; i < TOTAL_ROWS; i++) {
      Stream.commitRow(ws.addRow(rows[i])) // 立即提交该行

      // 每批数据处理后让出事件循环
      if (i % BATCH_SIZE === 0) {
        await new Promise(resolve => setImmediate(resolve))
      }
    }

    // 完成写入
    ws.commit()
    await wb.commit()
  }

  private getFileOptions(cls: ClassConstructor<any>): IExcelFileOptions {
    return Reflect.getMetadata(EXCEL_FILE_METADATA, cls)
  }

  private getColumns(cls: ClassConstructor<any>): ColumnDefinition[] {
    return (Reflect.getMetadata(EXCEL_COLUMN_METADATA, cls) as ColumnDefinition[] | undefined) ?? []
  }

  private getRows(cls: ClassConstructor<any>, data: any[]) {
    const columns = this.getColumns(cls)

    return data.map((row) => {
      const result: Record<string, any> = {}

      for (const column of columns) {
        const value = row[column.key]
        result[column.key] = column.transform
          ? column.transform(value, row)
          : value
      }

      return result
    })
  }

  private getKeys(cls: ClassConstructor<any>) {
    return this.getColumns(cls).map(column => column.key)
  }

  private getStreamableFileOptions(cls: ClassConstructor<any>): StreamableFileOptions {
    const { fileName } = this.getFileOptions(cls)
    return {
      disposition: `attachment; filename=${encodeURIComponent(fileName || this.defaultFileName!)}`,
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }
  }

  private get defaultSheetName() {
    return isFunction(this.options.defaultSheetName)
      ? this.options.defaultSheetName()
      : this.options.defaultSheetName
  }

  private get defaultFileName() {
    return isFunction(this.options.defaultFileName)
      ? this.options.defaultFileName()
      : this.options.defaultFileName
  }
}
