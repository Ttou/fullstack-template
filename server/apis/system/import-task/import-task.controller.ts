import { Can } from '@nestjs/authorization'
import { Controller, Query, Sse } from '@nestjs/common'
import { ApiBearerAuth, ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger'
import { ImportTaskService } from './import-task.service'

/**
 * 导入进度接口
 *
 * 上传接口创建任务后，客户端订阅该 SSE 接口获取分批进度与最终结果。
 */
@ApiTags('系统导入接口')
@ApiBearerAuth()
@Controller()
@Can.Anyone()
export class SystemImportTaskController {
  constructor(
    private importTaskService: ImportTaskService,
  ) {}

  /** 订阅导入进度事件流，任务 ID 仅本人可消费 */
  @ApiExcludeEndpoint()
  @Sse('stream')
  stream(@Query('taskId') taskId: string) {
    return this.importTaskService.stream(taskId)
  }
}
