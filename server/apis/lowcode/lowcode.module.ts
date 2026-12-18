import { Module } from '@nestjs/common'
import { LowcodeDesignController } from './design/design.controller'
import { LowcodeDesignService } from './design/design.service'
import { LowcodeRecordController } from './record/record.controller'
import { LowcodeRecordService } from './record/record.service'

/**
 * 低代码模块：页面设计（表单 / 列表设计器配置）与通用业务数据接口。
 */
@Module({
  controllers: [
    LowcodeDesignController,
    LowcodeRecordController,
  ],
  providers: [
    LowcodeDesignService,
    LowcodeRecordService,
  ],
})
export class LowcodeModule {}
