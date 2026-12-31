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
import { CreateSystemDeptReqDto, FindSystemDeptListReqDto, ImportTaskStartResDto, RemoveReqDto, SysDeptEntityExcludeRelationDto, UpdateSystemDeptReqDto } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'
import { generateId } from '~shared/utils'
import { exportSystemDeptExcel, importSystemDeptExcel } from './dept.excel'
import { SystemDeptService } from './dept.service'

/**
 * 系统部门接口：部门树节点的增删改查，
 * 以及 Excel 导入导出（导入先解析为任务，由导入任务服务落库）
 */
@ApiTags('系统部门接口')
@ApiBearerAuth()
@Controller()
export class SystemDeptController {
  constructor(
    private systemDeptService: SystemDeptService,
    private excelService: ExcelService,
    private disk: StorageDisk,
    private importTaskStoreService: ImportTaskStoreService,
  ) {}

  @ApiOperation({ summary: '创建部门' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '部门管理', businessType: OperLogBusinessTypeEnum.INSERT })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_DEPT_CREATE])
  @Post('create')
  async create(@Body({ schema: CreateSystemDeptReqDto }) dto: CreateSystemDeptReqDto,
  ) {
    return await this.systemDeptService.create(dto)
  }

  @ApiOperation({ summary: '查询部门列表' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: SysDeptEntityExcludeRelationDto,

    isArray: true,
  })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_DEPT_FIND_LIST])
  @Post('findList')
  async findList(@Body({ schema: FindSystemDeptListReqDto }) dto: FindSystemDeptListReqDto,
  ) {
    return await this.systemDeptService.findList(dto)
  }

  @ApiOperation({ summary: '删除部门' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '部门管理', businessType: OperLogBusinessTypeEnum.DELETE })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_DEPT_REMOVE])
  @Delete('remove')
  async remove(@Body({ schema: RemoveReqDto }) dto: RemoveReqDto,
  ) {
    return await this.systemDeptService.remove(dto)
  }

  @ApiOperation({ summary: '更新部门' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '部门管理', businessType: OperLogBusinessTypeEnum.UPDATE })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_DEPT_UPDATE])
  @Post('update')
  async update(@Body({ schema: UpdateSystemDeptReqDto }) dto: UpdateSystemDeptReqDto,
  ) {
    return await this.systemDeptService.update(dto)
  }

  @ApiOperation({ summary: '导出部门' })
  @ApiOkResponse({
    description: '请求成功',
    content: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
        schema: { type: 'string', format: 'binary' },
      },
    },
  })
  @OperLog({ title: '部门管理', businessType: OperLogBusinessTypeEnum.EXPORT })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_DEPT_EXPORT])
  @Post('export')
  async export(@Body({ schema: FindSystemDeptListReqDto }) dto: FindSystemDeptListReqDto,
  ) {
    const data = await this.systemDeptService.findExportList(dto)
    return this.excelService.exportFile(exportSystemDeptExcel(), data)
  }

  @ApiOperation({ summary: '导出部门导入模板' })
  @ApiOkResponse({
    description: '请求成功',
    content: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
        schema: { type: 'string', format: 'binary' },
      },
    },
  })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_DEPT_IMPORT])
  @Post('exportTemplate')
  async exportTemplate() {
    return this.excelService.exportFile(importSystemDeptExcel(), [])
  }

  @ApiOperation({ summary: '导入部门' })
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
  @OperLog({ title: '部门管理', businessType: OperLogBusinessTypeEnum.IMPORT })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_DEPT_IMPORT])
  @Post('importTemplate')
  async importTemplate(@UploadedFile() file: StoredUpload) {
    // 文件仅暂存到 S3 用于解析，finally 中销毁流并删除临时文件
    const { body } = await this.disk.get(file.key)

    try {
      const excel = importSystemDeptExcel()
      const data = await this.excelService.importFile(excel, body)
      const taskId = await this.importTaskStoreService.create('dept', data, this.excelService.getHeaders(excel))

      return { taskId }
    }
    finally {
      body.destroy()
      await this.disk.delete(file.key)
    }
  }
}
