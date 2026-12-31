import type { StoredUpload } from '@nestjs/storage'
import { extname } from 'node:path'
import { Can } from '@nestjs/authorization'
import { Body, Controller, Delete, Post, UploadedFile, UseInterceptors } from '@nestjs/common'
import { StorageDisk } from '@nestjs/storage'
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { ExcelService } from '~nestjs-modules/excel'
import { s3FileInterceptor } from '~server/apis/storage/s3-file.interceptor'
import { OperLog } from '~server/interceptors'
import { ImportTaskStoreService } from '~server/modules/import-task'
import { PermissionPolicy } from '~server/policies'
import { composeContentTypeDetectors, detectXlsxContentType, XLSX_CONTENT_TYPE } from '~server/validators'
import { CreateSystemDictDataReqDto, FindSystemDictDataListReqDto, ImportTaskStartResDto, RemoveReqDto, SysDictDataEntityDto, UpdateSystemDictDataReqDto } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'
import { generateId } from '~shared/utils'
import { exportSystemDictDataExcel, importSystemDictDataExcel } from './data.excel'
import { SystemDictDataService } from './data.service'

/**
 * 字典数据接口：按字典类型维护字典项，
 * 查询结果按字典类型缓存，写操作后由服务层主动失效
 */
@ApiTags('字典数据接口')
@ApiBearerAuth()
@Controller()
export class SystemDictDataController {
  constructor(
    private systemDictDataService: SystemDictDataService,
    private excelService: ExcelService,
    private disk: StorageDisk,
    private importTaskStoreService: ImportTaskStoreService,
  ) {}

  @ApiOperation({ summary: '创建字典数据' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '字典数据', businessType: OperLogBusinessTypeEnum.INSERT })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_DICT_DATA_CREATE])
  @Post('create')
  async create(@Body({ schema: CreateSystemDictDataReqDto }) dto: CreateSystemDictDataReqDto,
  ) {
    await this.systemDictDataService.create(dto)
  }

  @ApiOperation({ summary: '查询字典数据列表' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: SysDictDataEntityDto,

    isArray: true,
  })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_DICT_DATA_FIND_LIST])
  @Post('findList')
  async findList(@Body({ schema: FindSystemDictDataListReqDto }) dto: FindSystemDictDataListReqDto,
  ) {
    return await this.systemDictDataService.findList(dto)
  }

  @ApiOperation({ summary: '删除字典数据' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '字典数据', businessType: OperLogBusinessTypeEnum.DELETE })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_DICT_DATA_REMOVE])
  @Delete('remove')
  async remove(@Body({ schema: RemoveReqDto }) dto: RemoveReqDto,
  ) {
    return await this.systemDictDataService.remove(dto)
  }

  @ApiOperation({ summary: '更新字典数据' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '字典数据', businessType: OperLogBusinessTypeEnum.UPDATE })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_DICT_DATA_UPDATE])
  @Post('update')
  async update(@Body({ schema: UpdateSystemDictDataReqDto }) dto: UpdateSystemDictDataReqDto,
  ) {
    return await this.systemDictDataService.update(dto)
  }

  @ApiOperation({ summary: '导出字典数据' })
  @ApiOkResponse({
    description: '请求成功',
    content: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
        schema: { type: 'string', format: 'binary' },
      },
    },
  })
  @OperLog({ title: '字典数据', businessType: OperLogBusinessTypeEnum.EXPORT })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_DICT_DATA_EXPORT])
  @Post('export')
  async export(@Body({ schema: FindSystemDictDataListReqDto }) dto: FindSystemDictDataListReqDto,
  ) {
    const data = await this.systemDictDataService.findList(dto)
    return this.excelService.exportFile(exportSystemDictDataExcel(), data)
  }

  @ApiOperation({ summary: '导出字典数据导入模板' })
  @ApiOkResponse({
    description: '请求成功',
    content: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
        schema: { type: 'string', format: 'binary' },
      },
    },
  })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_DICT_DATA_IMPORT])
  @Post('exportTemplate')
  async exportTemplate() {
    return this.excelService.exportFile(importSystemDictDataExcel(), [])
  }

  @ApiOperation({ summary: '导入字典数据' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
        },
      },
    },
  })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: ImportTaskStartResDto,
  })
  @UseInterceptors(s3FileInterceptor('file', {
    defParamCharset: 'utf8',
    limits: { fileSize: 10 * 1024 * 1024, files: 1 },
    upload: {
      contentTypes: [XLSX_CONTENT_TYPE],
      contentTypeSampleBytes: 64 * 1024,
      detectContentType: composeContentTypeDetectors(detectXlsxContentType),
      key: file => `${generateId()}${extname(file.originalname)}`,
    },
  }))
  @OperLog({ title: '字典数据', businessType: OperLogBusinessTypeEnum.IMPORT })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_DICT_DATA_IMPORT])
  @Post('importTemplate')
  async importTemplate(@UploadedFile() file: StoredUpload) {
    // 文件仅暂存到 S3 用于解析，finally 中销毁流并删除临时文件
    const { body } = await this.disk.get(file.key)

    try {
      const excel = importSystemDictDataExcel()
      const data = await this.excelService.importFile(excel, body)
      const taskId = await this.importTaskStoreService.create('dict-data', data, this.excelService.getHeaders(excel))

      return { taskId }
    }
    finally {
      body.destroy()
      await this.disk.delete(file.key)
    }
  }
}
