import type { TreeInstance } from 'element-plus'

import type { Ref } from 'vue'
import type { AssignMenuForRoleReqDto, SysMenuEntityExcludeRelationDto } from '~web/apis/globals'
import type { IFormDialogProps, IFormValues, IGridFormConfig, IGridPageInstance } from '~web/types/components'
import { ElNotification, ElScrollbar, ElTree } from 'element-plus'
import { computed, h, ref, shallowRef, unref } from 'vue'
import { MenuTypeEnum } from '~shared/enums'
import { listToTree, toPayload } from '~web/utils'

interface UseAssignMenuParams {
  pageInstance: Ref<IGridPageInstance>
}

/**
 * 角色分配菜单：弹窗内渲染可勾选的菜单树，打开时并行拉取已授权菜单与完整菜单树。
 */
export function useAssignMenu({ pageInstance }: UseAssignMenuParams) {
  const assignMenuVisible = ref(false)
  const assignMenuValues = ref<Record<string, any>>({})
  const assignMenuConfirmLoading = ref(false)
  const menuTreeRef = shallowRef<TreeInstance>()
  const menuTree = ref<SysMenuEntityExcludeRelationDto[]>([])
  const checkedKeys = ref(new Set<string>())

  const assignMenuDialogProps = computed<IFormDialogProps>(() => ({
    title: '分配菜单',
    width: '700px',
    confirmLoading: unref(assignMenuConfirmLoading),
    destroyOnClose: true,
  }))

  const assignMenuFormProps = computed<IGridFormConfig>(() => ({
    titleWidth: '120px',
    titleAlign: 'right',
    items: [
      {
        field: 'roleName',
        title: '角色名称',
        itemRender: {
          name: 'ElInput',
          props: {
            disabled: true,
          },
        },
      },
      {
        field: 'menuIds',
        title: '角色菜单',
        slots: {
          default: () => h('div', {
            style: {
              width: '100%',
              height: '400px',
              padding: '10px',
              border: '1px solid #eee',
            },
          }, [
            h(ElScrollbar, {}, () => [
              h(ElTree, {
                'ref': menuTreeRef,
                'data': unref(menuTree),
                'nodeKey': 'id',
                'showCheckbox': true,
                'checkStrictly': true,
                'props': { label: 'menuName', children: 'children' },
                'style': { width: '100%' },
                'onCheck-change': (node: any, checked: boolean) => {
                  if (checked) {
                    checkedKeys.value.add(node.id)
                  }
                  else {
                    checkedKeys.value.delete(node.id)
                  }
                },
              }, {
                default: ({ data }: { data: SysMenuEntityExcludeRelationDto }) => `[${MenuTypeEnum.label(data.menuType)}] ${data.menuName}`,
              }),
            ]),
          ]),
        },
      },
    ],
  }))

  /** 打开弹窗并并行加载已授权与全量菜单；checkStrictly 允许父子独立勾选 */
  async function showAssignMenu(params: any) {
    assignMenuVisible.value = true
    assignMenuConfirmLoading.value = true

    Object.assign(assignMenuValues.value, params)

    try {
      await Promise.all([
        getMenuIds(),
        getMenuTree(),
      ])
      assignMenuConfirmLoading.value = false
    }
    catch {
      assignMenuConfirmLoading.value = false
    }
  }

  /** 提交勾选结果：以 checkedKeys 为准，覆盖角色原有菜单授权 */
  async function confirmAssignMenu(values: IFormValues) {
    try {
      assignMenuConfirmLoading.value = true

      await Apis.SystemRoleMenu.assign({
        data: toPayload<AssignMenuForRoleReqDto>({
          ...values,
          menuIds: [...checkedKeys.value],
        }),
      })

      assignMenuValues.value = Object.create({})
      assignMenuVisible.value = false
      assignMenuConfirmLoading.value = false

      ElNotification.success({
        title: '通知',
        message: '分配成功',
      })

      pageInstance.value.getList()
    }
    catch {
      assignMenuConfirmLoading.value = false
    }
  }

  async function getMenuIds() {
    const menuIds = await Apis.SystemRoleMenu.assigned({
      data: { id: assignMenuValues.value.id },
    })

    menuIds.forEach((id) => {
      checkedKeys.value.add(id)
    })
    menuTreeRef.value?.setCheckedKeys(menuIds)
  }

  async function getMenuTree() {
    const list = await Apis.SystemMenu.findList({ data: {} })
    menuTree.value = listToTree(list)
  }

  return {
    assignMenuVisible,
    assignMenuValues,
    assignMenuDialogProps,
    assignMenuFormProps,
    showAssignMenu,
    confirmAssignMenu,
  }
}
