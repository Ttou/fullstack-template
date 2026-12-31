/**
 * 存储接口：单文件上传、直传 / 分片上传、文件管理与图片裁剪。
 */
import type { StoredUpload } from '@nestjs/storage'
import { Can } from '@nestjs/authorization'
import { BadRequestException, Body, Controller, Delete, Get, Param, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common'
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOkResponse, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { s3FileInterceptor } from '~server/apis/storage/s3-file.interceptor'
import { ALLOWED_UPLOAD_CONTENT_TYPES, buildStorageKey } from '~server/constants'
import { OperLog } from '~server/interceptors'
import { PermissionPolicy } from '~server/policies'
import { FindStorageFilePageReqDto, FindStorageFilePageResDto, RemoveReqDto, StorageChunkIdReqDto, StorageChunkInitReqDto, StorageChunkPartQueryDto, StorageChunkPartUrlResDto, StorageChunkSessionResDto, StorageDirectInitReqDto, StorageDirectSessionResDto, StorageFileUrlQueryDto, StorageFileUrlReqDto, StorageFileUrlResDto, StorageImageCropReqDto, StorageUploadQueryDto, StorageUploadResDto } from '~shared/dtos'
import { OperLogBusinessTypeEnum, PermissionEnum, StorageBizEnumValues, StorageVisibilityEnumValues } from '~shared/enums'
import { generateId } from '~shared/utils'
import { StorageChunkService } from './storage-chunk.service'
import { StorageDirectService } from './storage-direct.service'
import { StorageService } from './storage.service'

/** 单文件大小上限 */
const MAX_FILE_SIZE = 20 * 1024 * 1024

/**
 * 在落盘前校验查询参数
 *
 * 上传拦截器先于管道执行，参数非法时文件已经写入，只能在此处提前拦截
 */
function parseUploadQuery(query: unknown): StorageUploadQueryDto {
  const result = StorageUploadQueryDto.safeParse(query)

  if (!result.success) {
    throw new BadRequestException(result.error.issues[0]?.message ?? '请求参数格式不正确')
  }

  return result.data
}

@ApiTags('存储接口')
@ApiBearerAuth()
@Controller()
@Can.Anyone()
/** 文件存储与访问接口 */
export class StorageController {
  constructor(
    private storageService: StorageService,
    private storageChunkService: StorageChunkService,
    private storageDirectService: StorageDirectService,
  ) {}

  @ApiOperation({ summary: '上传文件' })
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
  @ApiQuery({
    name: 'visibility',
    required: false,
    enum: StorageVisibilityEnumValues,
    description: '可见性，默认 private',
  })
  @ApiQuery({
    name: 'biz',
    required: false,
    enum: StorageBizEnumValues,
    description: '业务类型，默认 avatars',
  })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: StorageUploadResDto,
  })
  @UseInterceptors(s3FileInterceptor('file', {
    defParamCharset: 'utf8',
    limits: { fileSize: MAX_FILE_SIZE, files: 1 },
    upload: {
      contentTypes: [...ALLOWED_UPLOAD_CONTENT_TYPES],
      // PK 头用于识别 zip 容器，其余类型由内置的文件头识别处理
      detectContentType: bytes => bytes[0] === 0x50 && bytes[1] === 0x4B
        ? 'application/zip'
        : undefined,
      // 扩展名取自文件头检测结果，不信任文件名；可见性决定是否匿名可读
      key: ({ extension }, req: { query: unknown }) => {
        const { visibility, biz } = parseUploadQuery(req.query)

        return buildStorageKey(visibility, biz, generateId(), extension)
      },
    },
  }))
  @OperLog({ title: '文件存储', businessType: OperLogBusinessTypeEnum.UPLOAD })
  @Post('upload')
  async upload(
    @Query({ schema: StorageUploadQueryDto }) dto: StorageUploadQueryDto,
    @UploadedFile() file?: StoredUpload,
  ): Promise<StorageUploadResDto> {
    if (!file) {
      throw new BadRequestException('请选择要上传的文件')
    }

    return await this.storageService.upload(file, dto)
  }

  @ApiOperation({ summary: '初始化小文件直传' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: StorageDirectSessionResDto,
  })
  @Post('direct/init')
  async directInit(
    @Body({ schema: StorageDirectInitReqDto }) dto: StorageDirectInitReqDto,
  ) {
    return await this.storageDirectService.init(dto)
  }

  @ApiOperation({ summary: '完成小文件直传' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: StorageUploadResDto,
  })
  @OperLog({ title: '文件存储', businessType: OperLogBusinessTypeEnum.UPLOAD })
  @Post('direct/:uploadId/complete')
  async directComplete(
    @Param({ schema: StorageChunkIdReqDto }) param: StorageChunkIdReqDto,
  ) {
    return await this.storageDirectService.complete(param.uploadId)
  }

  @ApiOperation({ summary: '取消小文件直传' })
  @ApiOkResponse({ description: '请求成功' })
  @Delete('direct/:uploadId')
  async directAbort(
    @Param({ schema: StorageChunkIdReqDto }) param: StorageChunkIdReqDto,
  ) {
    await this.storageDirectService.abort(param.uploadId)
  }

  @ApiOperation({ summary: '初始化分片上传' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: StorageChunkSessionResDto,
  })
  @Post('chunks/init')
  async chunkInit(
    @Body({ schema: StorageChunkInitReqDto }) dto: StorageChunkInitReqDto,
  ) {
    return await this.storageChunkService.init(dto)
  }

  @ApiOperation({ summary: '获取分片预签名上传地址' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: StorageChunkPartUrlResDto,
  })
  // 大文件分片请求量大，单独放宽该接口的限流阈值
  @Throttle({
    default: {
      limit: 600,
      ttl: 60_000,
    },
  })
  @Get('chunks/:uploadId/part-url')
  async chunkPartUrl(
    @Param({ schema: StorageChunkIdReqDto }) param: StorageChunkIdReqDto,
    @Query({ schema: StorageChunkPartQueryDto }) query: StorageChunkPartQueryDto,
  ) {
    return await this.storageChunkService.getPartUrl(param.uploadId, query.index)
  }

  @ApiOperation({ summary: '合并分片' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: StorageUploadResDto,
  })
  @OperLog({ title: '文件存储', businessType: OperLogBusinessTypeEnum.UPLOAD })
  @Post('chunks/:uploadId/complete')
  async chunkComplete(
    @Param({ schema: StorageChunkIdReqDto }) param: StorageChunkIdReqDto,
  ) {
    return await this.storageChunkService.complete(param.uploadId)
  }

  @ApiOperation({ summary: '取消分片上传' })
  @ApiOkResponse({ description: '请求成功' })
  @Delete('chunks/:uploadId')
  async chunkAbort(
    @Param({ schema: StorageChunkIdReqDto }) param: StorageChunkIdReqDto,
  ) {
    await this.storageChunkService.abort(param.uploadId)
  }

  @ApiOperation({ summary: '查询存储文件分页列表' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: FindStorageFilePageResDto,
  })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_STORAGE_FIND_PAGE])
  @Post('files/findPage')
  async findPage(@Body({ schema: FindStorageFilePageReqDto }) dto: FindStorageFilePageReqDto,
  ) {
    return await this.storageService.findPage(dto)
  }

  @ApiOperation({ summary: '删除存储文件' })
  @ApiOkResponse({ description: '请求成功' })
  @OperLog({ title: '文件存储', businessType: OperLogBusinessTypeEnum.DELETE })
  @Can(PermissionPolicy, 'hasPermission', () => [PermissionEnum.SYSTEM_STORAGE_REMOVE])
  @Delete('files/remove')
  async remove(@Body({ schema: RemoveReqDto }) dto: RemoveReqDto,
  ) {
    return await this.storageService.remove(dto)
  }

  @ApiOperation({ summary: '裁剪图片' })
  @ApiParam({ name: 'id', description: '文件记录 ID' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: StorageUploadResDto,
  })
  @OperLog({ title: '文件存储', businessType: OperLogBusinessTypeEnum.UPDATE })
  @Post('images/:id/crop')
  async cropImage(
    @Param({ schema: StorageFileUrlReqDto }) param: StorageFileUrlReqDto,
    @Body({ schema: StorageImageCropReqDto }) dto: StorageImageCropReqDto,
  ) {
    return await this.storageService.cropImage(param.id, dto)
  }

  @ApiOperation({ summary: '获取文件访问地址' })
  @ApiParam({ name: 'id', description: '文件记录 ID' })
  @ApiOkResponse({
    description: '请求成功',
    standardSchema: StorageFileUrlResDto,
  })
  @Get('files/:id/url')
  async getFileUrl(
    @Param({ schema: StorageFileUrlReqDto }) dto: StorageFileUrlReqDto,
    @Query({ schema: StorageFileUrlQueryDto }) query: StorageFileUrlQueryDto,
  ): Promise<StorageFileUrlResDto> {
    return await this.storageService.getFileUrl(dto.id, query.download)
  }
}
