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
import { CreateSystemRoleReqDto, FindSystemRolePageReqDto, FindSystemRolePageResDto, ImportTaskStartResDto, RemoveReqDto, UpdateSystemRoleReqDto } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'
import { generateId } from '~shared/utils'
import { exportSystemRoleExcel, importSystemRoleExcel } from './role.excel'
import { SystemRoleService } from './role.service'

/**
 * 系统角色接口：角色的增删改查与 Excel 导入导出，
 * 角色可绑定多个部门作为数据权限范围
 */
@ApiTags('系统角色接口')
@ApiBearerAuth()
@Controller()
export class SystemRoleController {
  constructor(
    private systemRoleService: SystemRoleService,
    private excelService: ExcelService,
    private disk: StorageDisk,
    private importTaskStoreService: ImportTaskStoreService,
  ) {}

  @ApiOperation({ summary: '创建系统角色' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '角色管理', businessType: OperLogBusinessTypeEnum.INSERT })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_ROLE_CREATE])
  @Post('create')
  async create(@Body({ schema: CreateSystemRoleReqDto }) dto: CreateSystemRoleReqDto,
  ) {
    return await this.systemRoleService.create(dto)
  }

  @ApiOperation({ summary: '查询系统角色分页列表' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: FindSystemRolePageResDto,
  })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_ROLE_FIND_PAGE])
  @Post('findPage')
  async findPage(@Body({ schema: FindSystemRolePageReqDto }) dto: FindSystemRolePageReqDto,
  ) {
    return await this.systemRoleService.findPage(dto)
  }

  @ApiOperation({ summary: '删除系统角色' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '角色管理', businessType: OperLogBusinessTypeEnum.DELETE })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_ROLE_REMOVE])
  @Delete('remove')
  async remove(@Body({ schema: RemoveReqDto }) dto: RemoveReqDto,
  ) {
    return await this.systemRoleService.remove(dto)
  }

  @ApiOperation({ summary: '更新系统角色' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '角色管理', businessType: OperLogBusinessTypeEnum.UPDATE })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_ROLE_UPDATE])
  @Post('update')
  async update(@Body({ schema: UpdateSystemRoleReqDto }) dto: UpdateSystemRoleReqDto,
  ) {
    return await this.systemRoleService.update(dto)
  }

  @ApiOperation({ summary: '导出系统角色' })
  @ApiOkResponse({
    description: '请求成功',
    content: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
        schema: { type: 'string', format: 'binary' },
      },
    },
  })
  @OperLog({ title: '角色管理', businessType: OperLogBusinessTypeEnum.EXPORT })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_ROLE_EXPORT])
  @Post('export')
  async export(@Body({ schema: FindSystemRolePageReqDto }) dto: FindSystemRolePageReqDto,
  ) {
    const { data } = await this.systemRoleService.findPage(dto)
    return this.excelService.exportFile(exportSystemRoleExcel(), data)
  }

  @ApiOperation({ summary: '导出系统角色导入模板' })
  @ApiOkResponse({
    description: '请求成功',
    content: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
        schema: { type: 'string', format: 'binary' },
      },
    },
  })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_ROLE_IMPORT])
  @Post('exportTemplate')
  async exportTemplate() {
    return this.excelService.exportFile(importSystemRoleExcel(), [])
  }

  @ApiOperation({ summary: '导入系统角色' })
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
  @OperLog({ title: '角色管理', businessType: OperLogBusinessTypeEnum.IMPORT })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_ROLE_IMPORT])
  @Post('importTemplate')
  async importTemplate(@UploadedFile() file: StoredUpload) {
    // 文件仅暂存到 S3 用于解析，finally 中销毁流并删除临时文件
    const { body } = await this.disk.get(file.key)

    try {
      const excel = importSystemRoleExcel()
      const data = await this.excelService.importFile(excel, body)
      const taskId = await this.importTaskStoreService.create('role', data, this.excelService.getHeaders(excel))

      return { taskId }
    }
    finally {
      body.destroy()
      await this.disk.delete(file.key)
    }
  }
}
