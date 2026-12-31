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
import { CreateSystemUserReqDto, FindSystemUserPageReqDto, FindSystemUserPageResDto, ImportTaskStartResDto, RemoveReqDto, ResetSystemUserPasswordReqDto, UpdateSystemUserAvailableReqDto, UpdateSystemUserReqDto } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum } from '~shared/enums'
import { generateId } from '~shared/utils'
import { exportSystemUserExcel, importSystemUserExcel } from './user.excel'
import { SystemUserService } from './user.service'

/**
 * 系统用户接口：用户增删改查、密码重置、启停用，
 * 以及 Excel 导入导出
 */
@ApiTags('系统用户接口')
@ApiBearerAuth()
@Controller()
export class SystemUserController {
  constructor(
    private systemUserService: SystemUserService,
    private excelService: ExcelService,
    private disk: StorageDisk,
    private importTaskStoreService: ImportTaskStoreService,
  ) {}

  @ApiOperation({ summary: '创建系统用户' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '用户管理', businessType: OperLogBusinessTypeEnum.INSERT })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_USER_CREATE])
  @Post('create')
  async create(@Body({ schema: CreateSystemUserReqDto }) dto: CreateSystemUserReqDto,
  ) {
    return await this.systemUserService.create(dto)
  }

  @ApiOperation({ summary: '查询系统用户分页列表' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: FindSystemUserPageResDto,
  })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_USER_FIND_PAGE])
  @Post('findPage')
  async findPage(@Body({ schema: FindSystemUserPageReqDto }) dto: FindSystemUserPageReqDto,
  ) {
    return await this.systemUserService.findPage(dto)
  }

  @ApiOperation({ summary: '删除系统用户' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '用户管理', businessType: OperLogBusinessTypeEnum.DELETE })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_USER_REMOVE])
  @Delete('remove')
  async remove(@Body({ schema: RemoveReqDto }) dto: RemoveReqDto,
  ) {
    return await this.systemUserService.remove(dto)
  }

  @ApiOperation({ summary: '更新系统用户' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '用户管理', businessType: OperLogBusinessTypeEnum.UPDATE })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_USER_UPDATE])
  @Post('update')
  async update(@Body({ schema: UpdateSystemUserReqDto }) dto: UpdateSystemUserReqDto,
  ) {
    return await this.systemUserService.update(dto)
  }

  @ApiOperation({ summary: '重置系统用户密码' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '用户管理', businessType: OperLogBusinessTypeEnum.UPDATE })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_USER_RESET_PASSWORD])
  @Post('resetPassword')
  async resetPassword(@Body({ schema: ResetSystemUserPasswordReqDto }) dto: ResetSystemUserPasswordReqDto,
  ) {
    return await this.systemUserService.resetPassword(dto)
  }

  @ApiOperation({ summary: '启用或禁用系统用户' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '用户管理', businessType: OperLogBusinessTypeEnum.UPDATE })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_USER_TOGGLE_AVAILABLE])
  @Post('updateAvailable')
  async updateAvailable(@Body({ schema: UpdateSystemUserAvailableReqDto }) dto: UpdateSystemUserAvailableReqDto,
  ) {
    return await this.systemUserService.updateAvailable(dto)
  }

  @ApiOperation({ summary: '导出系统用户' })
  @ApiOkResponse({
    description: '请求成功',
    content: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
        schema: { type: 'string', format: 'binary' },
      },
    },
  })
  @OperLog({ title: '用户管理', businessType: OperLogBusinessTypeEnum.EXPORT })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_USER_EXPORT])
  @Post('export')
  async export(@Body({ schema: FindSystemUserPageReqDto }) dto: FindSystemUserPageReqDto,
  ) {
    const { data } = await this.systemUserService.findPage(dto)
    return this.excelService.exportFile(exportSystemUserExcel(), data)
  }

  @ApiOperation({ summary: '导出系统用户导入模板' })
  @ApiOkResponse({
    description: '请求成功',
    content: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
        schema: { type: 'string', format: 'binary' },
      },
    },
  })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_USER_IMPORT])
  @Post('exportTemplate')
  async exportTemplate() {
    return this.excelService.exportFile(importSystemUserExcel(), [])
  }

  @ApiOperation({ summary: '导入系统用户' })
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
    // busboy 默认按 latin1 解析文件名，会导致中文乱码
    defParamCharset: 'utf8',
    // 限制上传文件大小为 10MB，最多上传 1 个文件
    limits: { fileSize: 10 * 1024 * 1024, files: 1 },
    upload: {
      // 仅允许上传 xlsx，检测逻辑见 validators/upload-content-type
      contentTypes: [XLSX_CONTENT_TYPE],
      contentTypeSampleBytes: 64 * 1024,
      detectContentType: composeContentTypeDetectors(detectXlsxContentType),
      // 保留原文件后缀
      key: file => `${generateId()}${extname(file.originalname)}`,
    },
  }))
  @OperLog({ title: '用户管理', businessType: OperLogBusinessTypeEnum.IMPORT })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_USER_IMPORT])
  @Post('importTemplate')
  async importTemplate(@UploadedFile() file: StoredUpload) {
    const { body } = await this.disk.get(file.key)

    try {
      const excel = importSystemUserExcel()
      const data = await this.excelService.importFile(excel, body)
      const taskId = await this.importTaskStoreService.create('user', data, this.excelService.getHeaders(excel))

      return { taskId }
    }
    finally {
      body.destroy()
      // 处理完成后删除临时文件
      await this.disk.delete(file.key)
    }
  }
}
