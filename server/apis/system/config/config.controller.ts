import type { StoredUpload } from '@nestjs/storage'
import { extname } from 'node:path'
import { Can } from '@nestjs/authorization'
import { Body, Controller, Delete, Get, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common'
import { StorageDisk } from '@nestjs/storage'
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { CacheInterceptor, CacheKey, CacheTTL } from '~nestjs-modules/cache'
import { ExcelService } from '~nestjs-modules/excel'
import { s3FileInterceptor } from '~server/apis/storage/s3-file.interceptor'
import { systemConfigCacheKey } from '~server/constants'
import { OperLog } from '~server/interceptors'
import { ImportTaskStoreService } from '~server/modules/import-task'
import { PermissionPolicy } from '~server/policies'
import { composeContentTypeDetectors, detectXlsxContentType, XLSX_CONTENT_TYPE } from '~server/validators'
import { CreateSystemConfigReqDto, FindSystemConfigByKeyReqDto, FindSystemConfigPageReqDto, FindSystemConfigPageResDto, ImportTaskStartResDto, RemoveReqDto, SysConfigEntityDto, UpdateSystemConfigReqDto } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'
import { generateId } from '~shared/utils'
import { exportSystemConfigExcel, importSystemConfigExcel } from './config.excel'
import { SystemConfigService } from './config.service'

/**
 * 系统配置接口：参数键值对的增删改查，
 * 以及 Excel 导入导出（导入仅解析入库到任务存储，后续由导入任务服务落库）
 */
@ApiTags('系统配置接口')
@ApiBearerAuth()
@Controller()
@Can.Anyone()
export class SystemConfigController {
  constructor(
    private systemConfigService: SystemConfigService,
    private excelService: ExcelService,
    private disk: StorageDisk,
    private importTaskStoreService: ImportTaskStoreService,
  ) {}

  @ApiOperation({ summary: '创建系统配置' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '配置管理', businessType: OperLogBusinessTypeEnum.INSERT })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_CONFIG_CREATE])
  @Post('create')
  async create(@Body({ schema: CreateSystemConfigReqDto }) dto: CreateSystemConfigReqDto,
  ) {
    return await this.systemConfigService.create(dto)
  }

  @ApiOperation({ summary: '根据键名查询系统配置' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: SysConfigEntityDto,
  })
  @CacheKey(ctx => systemConfigCacheKey(ctx.switchToHttp().getRequest().query.configKey))
  @CacheTTL('1d')
  @UseInterceptors(CacheInterceptor)
  @Get('findByKey')
  /** 结果按 configKey 缓存 1 天，更新/删除配置时服务层会主动清除对应缓存 */
  async findByKey(@Query({ schema: FindSystemConfigByKeyReqDto }) dto: FindSystemConfigByKeyReqDto,
  ) {
    return await this.systemConfigService.findByKey(dto)
  }

  @ApiOperation({ summary: '查询系统配置分页列表' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: FindSystemConfigPageResDto,
  })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_CONFIG_FIND_PAGE])
  @Post('findPage')
  async findPage(@Body({ schema: FindSystemConfigPageReqDto }) dto: FindSystemConfigPageReqDto,
  ) {
    return await this.systemConfigService.findPage(dto)
  }

  @ApiOperation({ summary: '删除系统配置' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '配置管理', businessType: OperLogBusinessTypeEnum.DELETE })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_CONFIG_REMOVE])
  @Delete('remove')
  async remove(@Body({ schema: RemoveReqDto }) dto: RemoveReqDto,
  ) {
    return await this.systemConfigService.remove(dto)
  }

  @ApiOperation({ summary: '更新系统配置' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '配置管理', businessType: OperLogBusinessTypeEnum.UPDATE })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_CONFIG_UPDATE])
  @Post('update')
  async update(@Body({ schema: UpdateSystemConfigReqDto }) dto: UpdateSystemConfigReqDto,
  ) {
    return await this.systemConfigService.update(dto)
  }

  @ApiOperation({ summary: '导出系统配置' })
  @ApiOkResponse({
    description: '请求成功',
    content: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
        schema: { type: 'string', format: 'binary' },
      },
    },
  })
  @OperLog({ title: '配置管理', businessType: OperLogBusinessTypeEnum.EXPORT })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_CONFIG_EXPORT])
  @Post('export')
  async export(@Body({ schema: FindSystemConfigPageReqDto }) dto: FindSystemConfigPageReqDto,
  ) {
    const { data } = await this.systemConfigService.findPage(dto)
    return this.excelService.exportFile(exportSystemConfigExcel(), data)
  }

  @ApiOperation({ summary: '导出系统配置导入模板' })
  @ApiOkResponse({
    description: '请求成功',
    content: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
        schema: { type: 'string', format: 'binary' },
      },
    },
  })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_CONFIG_IMPORT])
  @Post('exportTemplate')
  async exportTemplate() {
    return this.excelService.exportFile(importSystemConfigExcel(), [])
  }

  @ApiOperation({ summary: '导入系统配置' })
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
  @OperLog({ title: '配置管理', businessType: OperLogBusinessTypeEnum.IMPORT })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_CONFIG_IMPORT])
  @Post('importTemplate')
  /** 上传文件仅暂存到 S3 后解析为任务数据，finally 中销毁流并删除临时文件 */
  async importTemplate(@UploadedFile() file: StoredUpload) {
    const { body } = await this.disk.get(file.key)

    try {
      const excel = importSystemConfigExcel()
      const data = await this.excelService.importFile(excel, body)
      const taskId = await this.importTaskStoreService.create('config', data, this.excelService.getHeaders(excel))

      return { taskId }
    }
    finally {
      body.destroy()
      await this.disk.delete(file.key)
    }
  }
}
