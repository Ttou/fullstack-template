import type { StoredUpload } from '@nestjs/storage'
import { extname } from 'node:path'
import { Can } from '@nestjs/authorization'
import { Body, Controller, Delete, Get, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common'
import { StorageDisk } from '@nestjs/storage'
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { CacheInterceptor, CacheKey, CacheTTL } from '~nestjs-modules/cache'
import { ExcelService } from '~nestjs-modules/excel'
import { s3FileInterceptor } from '~server/apis/storage/s3-file.interceptor'
import { systemDictCacheKey } from '~server/constants'
import { OperLog } from '~server/interceptors'
import { ImportTaskStoreService } from '~server/modules/import-task'
import { PermissionPolicy } from '~server/policies'
import { composeContentTypeDetectors, detectXlsxContentType, XLSX_CONTENT_TYPE } from '~server/validators'
import { CreateSystemDictTypeReqDto, FindSystemDictDetailByKeyReqDto, FindSystemDictTypePageReqDto, FindSystemDictTypePageResDto, ImportTaskStartResDto, RemoveReqDto, SysDictDataEntityDto, UpdateSystemDictTypeReqDto } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'
import { generateId } from '~shared/utils'
import { exportSystemDictTypeExcel, importSystemDictTypeExcel } from './type.excel'
import { SystemDictTypeService } from './type.service'

/**
 * 字典类型接口：维护字典分类，并按字典类型提供可用的字典项查询
 * （该查询按 dictType 缓存 1 天，写操作后由服务层失效）
 */
@ApiTags('字典类型接口')
@ApiBearerAuth()
@Controller()
@Can.Anyone()
export class SystemDictTypeController {
  constructor(
    private systemDictTypeService: SystemDictTypeService,
    private excelService: ExcelService,
    private disk: StorageDisk,
    private importTaskStoreService: ImportTaskStoreService,
  ) {}

  @ApiOperation({ summary: '创建字典类型' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '字典类型', businessType: OperLogBusinessTypeEnum.INSERT })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_DICT_TYPE_CREATE])
  @Post('create')
  async create(@Body({ schema: CreateSystemDictTypeReqDto }) dto: CreateSystemDictTypeReqDto,
  ) {
    await this.systemDictTypeService.create(dto)
  }

  @ApiOperation({ summary: '根据字典类型查询字典数据' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: SysDictDataEntityDto,

    isArray: true,
  })
  @CacheKey(ctx => systemDictCacheKey(ctx.switchToHttp().getRequest().query.dictType))
  @CacheTTL('1d')
  @UseInterceptors(CacheInterceptor)
  @Get('findByKey')
  async findByKey(@Query({ schema: FindSystemDictDetailByKeyReqDto }) dto: FindSystemDictDetailByKeyReqDto,
  ) {
    return await this.systemDictTypeService.findByKey(dto)
  }

  @ApiOperation({ summary: '查询字典类型分页列表' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: FindSystemDictTypePageResDto,
  })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_DICT_TYPE_FIND_PAGE])
  @Post('findPage')
  async findPage(@Body({ schema: FindSystemDictTypePageReqDto }) dto: FindSystemDictTypePageReqDto,
  ) {
    return await this.systemDictTypeService.findPage(dto)
  }

  @ApiOperation({ summary: '删除字典类型' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '字典类型', businessType: OperLogBusinessTypeEnum.DELETE })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_DICT_TYPE_REMOVE])
  @Delete('remove')
  async remove(@Body({ schema: RemoveReqDto }) dto: RemoveReqDto,
  ) {
    return await this.systemDictTypeService.remove(dto)
  }

  @ApiOperation({ summary: '更新字典类型' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '字典类型', businessType: OperLogBusinessTypeEnum.UPDATE })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_DICT_TYPE_UPDATE])
  @Post('update')
  async update(@Body({ schema: UpdateSystemDictTypeReqDto }) dto: UpdateSystemDictTypeReqDto,
  ) {
    return await this.systemDictTypeService.update(dto)
  }

  @ApiOperation({ summary: '导出字典类型' })
  @ApiOkResponse({
    description: '请求成功',
    content: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
        schema: { type: 'string', format: 'binary' },
      },
    },
  })
  @OperLog({ title: '字典类型', businessType: OperLogBusinessTypeEnum.EXPORT })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_DICT_TYPE_EXPORT])
  @Post('export')
  async export(@Body({ schema: FindSystemDictTypePageReqDto }) dto: FindSystemDictTypePageReqDto,
  ) {
    const { data } = await this.systemDictTypeService.findPage(dto)
    return this.excelService.exportFile(exportSystemDictTypeExcel(), data)
  }

  @ApiOperation({ summary: '导出字典类型导入模板' })
  @ApiOkResponse({
    description: '请求成功',
    content: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
        schema: { type: 'string', format: 'binary' },
      },
    },
  })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_DICT_TYPE_IMPORT])
  @Post('exportTemplate')
  async exportTemplate() {
    return this.excelService.exportFile(importSystemDictTypeExcel(), [])
  }

  @ApiOperation({ summary: '导入字典类型' })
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
  @OperLog({ title: '字典类型', businessType: OperLogBusinessTypeEnum.IMPORT })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_DICT_TYPE_IMPORT])
  @Post('importTemplate')
  async importTemplate(@UploadedFile() file: StoredUpload) {
    // 文件仅暂存到 S3 用于解析，finally 中销毁流并删除临时文件
    const { body } = await this.disk.get(file.key)

    try {
      const excel = importSystemDictTypeExcel()
      const data = await this.excelService.importFile(excel, body)
      const taskId = await this.importTaskStoreService.create('dict-type', data, this.excelService.getHeaders(excel))

      return { taskId }
    }
    finally {
      body.destroy()
      await this.disk.delete(file.key)
    }
  }
}
