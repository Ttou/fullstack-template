import type { Dictionary, EntityManager } from '@mikro-orm/core'
import { Seeder } from '@mikro-orm/seeder'
import { ApprovalApproverTypeEnum, ApprovalMultiModeEnum, YesOrNoEnum } from '../../shared/enums/index.ts'
import { collectApprovalNodes, generateId } from '../../shared/utils/index.ts'
import { SysApprovalTemplateEntity, SysApprovalTemplateNodeEntity } from '../entities/index.ts'
import { APPROVAL_TEMPLATE_PRESETS } from './approval-template.presets.ts'

/**
 * 审批模板种子数据：预置常用审批模板，模板与派生节点表一起写入。
 *
 * 节点表由流程图归一化得到，与模板保存接口的处理保持一致；
 * 新库初始化执行 `pnpm db:seed` 后即可在「我的申请」中发起。
 */
export class SysApprovalTemplateSeeder extends Seeder {
  async run(em: EntityManager, _context: Dictionary) {
    for (const preset of APPROVAL_TEMPLATE_PRESETS) {
      const template = em.create(SysApprovalTemplateEntity, {
        id: generateId(),
        templateKey: preset.templateKey,
        templateName: preset.templateName,
        category: preset.category,
        icon: preset.icon,
        formSchema: preset.formSchema,
        flowGraph: preset.flowGraph,
        ccUserIds: [],
        version: 1,
        isAvailable: YesOrNoEnum.YES,
        isDelete: YesOrNoEnum.NO,
        remark: preset.remark,
      })

      em.persist(template)

      // 节点表是派生数据：序号从 1 连续递增，用于发起时自选审批人与详情展示
      collectApprovalNodes(preset.flowGraph).forEach((node, index) => {
        em.persist(em.create(SysApprovalTemplateNodeEntity, {
          id: generateId(),
          templateId: template.id,
          nodeOrder: index + 1,
          nodeName: node.data.name.trim(),
          approverType: node.data.approverType ?? ApprovalApproverTypeEnum.SELF_SELECT,
          approverValues: node.data.approverValues ?? [],
          multiMode: node.data.multiMode ?? ApprovalMultiModeEnum.ANY,
          allowTransfer: YesOrNoEnum.YES,
        }))
      })
    }
  }
}
