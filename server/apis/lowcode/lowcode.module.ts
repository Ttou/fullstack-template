import { Module } from '@nestjs/common'
import { LowcodeDesignController } from './design/design.controller'
import { LowcodeDesignService } from './design/design.service'
import { LowcodeFormController } from './form/form.controller'
import { LowcodeFormService } from './form/form.service'
import { LowcodeRecordController } from './record/record.controller'
import { LowcodeRecordService } from './record/record.service'

/**
 * 低代码模块：页面设计、可复用表单设计与通用业务数据接口。
 */
@Module({
  controllers: [
    LowcodeDesignController,
    LowcodeFormController,
    LowcodeRecordController,
  ],
  providers: [
    LowcodeDesignService,
    LowcodeFormService,
    LowcodeRecordService,
  ],
})
export class LowcodeModule {}
