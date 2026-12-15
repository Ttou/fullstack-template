import type { ComputedRef, Ref } from 'vue'
import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { VxeGridProps, VxeGridPropTypes } from 'vxe-table'
import type { FindUnallocatedUserPageForRoleReqDto } from '~web/apis/globals'
import type { IFormDialogProps, IGridPageInstance } from '~web/types/components'
import { ElMessage } from 'element-plus'
import { computed, ref, unref } from 'vue'
import { YesOrNoEnum } from '~shared/enums'
import { useGridSearchForm } from '~web/hooks'
import { createGridPagerConfig, createGridProxyConfig, gridCheckboxColumn, toPayload } from '~web/utils'

interface UseCreateParams {
  pageInstance: Ref<IGridPageInstance>
  id: ComputedRef<string>
}

const createDefaultPageInfo = { page: 1, pageSize: 10 }

/**
 * 角色授权用户：分页选择未授权用户并批量授权，成功后刷新角色列表。
 */
export function useCreate({ pageInstance, id }: UseCreateParams) {
  const createVisible = ref(false)
  const createConfirmLoading = ref(false)
  const createSelectedIds = ref<string[]>([])

  const createDialogProps = computed<IFormDialogProps>(() => ({
    title: '添加授权',
    width: '1200px',
    confirmLoading: unref(createConfirmLoading),
    destroyOnClose: true,
  }))

  const searchItems = computed<VxeFormItemProps[]>(() => [
    {
      field: 'userName',
      title: '账号',
      itemRender: {
        name: 'ElInput',
        props: { placeholder: '请输入账号' },
      },
    },
    {
      field: 'nickName',
      title: '昵称',
      itemRender: {
        name: 'ElInput',
        props: { placeholder: '请输入昵称' },
      },
    },
  ])

  const { formConfig } = useGridSearchForm(searchItems, { showNumber: 3 })

  const createGridColumns = computed<VxeGridPropTypes.Columns>(() => [
    gridCheckboxColumn,
    {
      field: 'userName',
      title: '账号',
      align: 'center',
    },
    {
      field: 'nickName',
      title: '昵称',
      align: 'center',
    },
    {
      field: 'phone',
      title: '手机',
      align: 'center',
    },
    {
      field: 'email',
      title: '邮箱',
      align: 'center',
    },
    {
      field: 'isAvailable',
      title: '是否可用',
      align: 'center',
      formatter: ({ cellValue }: any) => YesOrNoEnum.label(cellValue),
    },
  ])

  const createGridProps = computed<VxeGridProps>(() => ({
    columns: createGridColumns.value,
    formConfig: formConfig.value,
    proxyConfig: createGridProxyConfig({
      defaultPageInfo: createDefaultPageInfo,
      request: async (params) => {
        return await Apis.SystemRoleAuth.findUnallocatedUserPage({
          data: toPayload<FindUnallocatedUserPageForRoleReqDto>({
            id: unref(id),
            ...params,
          }),
        })
      },
    }),
    pagerConfig: createGridPagerConfig(createDefaultPageInfo),
    checkboxConfig: { highlight: true },
    rowConfig: { keyField: 'id', isHover: true },
  }))

  function handleCreateSelectionChange(params: any) {
    const rawRecords = typeof params?.records === 'function'
      ? params.records()
      : params?.records
    const records = Array.isArray(rawRecords)
      ? rawRecords
      : (params?.$table?.getCheckboxRecords?.() ?? [])
    createSelectedIds.value = records.map((item: any) => item.id)
  }

  function showCreate() {
    createVisible.value = true
  }

  /** 提交授权：未选择用户时提示并中断，成功后关闭弹窗并刷新列表 */
  async function confirmCreate() {
    if (createSelectedIds.value.length === 0) {
      ElMessage.error('请选择要授权的用户')
      return
    }

    try {
      createConfirmLoading.value = true

      await Apis.SystemRoleAuth.allocateUser({
        data: {
          id: unref(id),
          ids: unref(createSelectedIds),
        },
      })

      createConfirmLoading.value = false
      createVisible.value = false
      pageInstance.value.getList()
    }
    catch {
      createConfirmLoading.value = false
    }
  }

  return {
    createVisible,
    createDialogProps,
    createGridProps,
    showCreate,
    confirmCreate,
    handleCreateSelectionChange,
  }
}
