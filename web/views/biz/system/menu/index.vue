<script setup lang="ts">
import type { VxeFormItemProps } from 'vxe-pc-ui'
import type { VxeGridProps, VxeGridPropTypes } from 'vxe-table'
/**
 * 系统菜单管理页：以树形表格维护目录/菜单/按钮，支持新增、编辑与删除。
 * 表单字段按菜单类型动态隐藏：按钮类型不显示路由、组件、跳转、图标、可见等。
 */
import type { IMenuTypeEnum } from '~shared/enums'
import type { SysMenuEntityExcludeRelationDto } from '~web/apis/globals'
import { Icon } from '@iconify/vue'
import { ElTreeSelect } from 'element-plus'
import { computed, h, ref, unref } from 'vue'
import { MenuTypeEnum, PermissionEnum, YesOrNoEnum } from '~shared/enums'
import { formatTime } from '~shared/utils'
import { FormDrawer } from '~web/components'
import { hasPermission } from '~web/directives'
import { useGridPage, useGridSearchForm } from '~web/hooks'
import { createActionColumn, createGridProxyConfig, listToTree, toPayload } from '~web/utils'
import { useCreate, useRemove, useUpdate } from './hooks'

const defaultPageInfo = { page: 1, pageSize: 20 }

const selectedIds = ref<string[]>([])
const tree = ref<SysMenuEntityExcludeRelationDto[]>([])

/** 目录与按钮不需要配置缓存、外链 */
const folderOrButtonTypes: IMenuTypeEnum[] = [MenuTypeEnum.FOLDER, MenuTypeEnum.BUTTON]

const searchItems = computed<VxeFormItemProps[]>(() => [
  {
    field: 'menuName',
    title: '菜单名称',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入菜单名称' },
    },
  },
  {
    field: 'menuKey',
    title: '菜单标识',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入菜单标识' },
    },
  },
  {
    field: 'menuType',
    title: '菜单类型',
    itemRender: {
      name: 'ElSelect',
      options: MenuTypeEnum.items,
      props: { placeholder: '请选择菜单类型' },
    },
  },
  {
    field: 'path',
    title: '路由地址',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入路由地址' },
    },
  },
  {
    field: 'component',
    title: '组件路径',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入组件路径' },
    },
  },
  {
    field: 'redirect',
    title: '跳转地址',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入跳转地址' },
    },
  },
  {
    field: 'isAvailable',
    title: '是否可用',
    itemRender: {
      name: 'ElSelect',
      options: YesOrNoEnum.items,
      props: { placeholder: '请选择是否可用' },
    },
  },
])

const { formConfig } = useGridSearchForm(searchItems, { showNumber: 3 })

/** 当前表单的菜单类型：编辑时取编辑值，否则取新增值 */
const editingMenuType = computed(() => unref(updateVisible)
  ? updateValues.value.menuType
  : createValues.value.menuType)

const isButtonMenu = computed(() => editingMenuType.value === MenuTypeEnum.BUTTON)
const isFolderOrButtonMenu = computed(() => folderOrButtonTypes.includes(editingMenuType.value))

const formItems = computed<VxeFormItemProps[]>(() => {
  const items: VxeFormItemProps[] = [
    {
      field: 'parentId',
      title: '上级菜单',
      slots: {
        default: ({ data, field, itemValue, $form }: any) => h(ElTreeSelect, {
          'data': tree.value,
          'nodeKey': 'id',
          'props': {
            label: 'menuName',
            children: 'children',
          },
          'checkStrictly': true,
          'filterable': true,
          'placeholder': '请选择上级菜单',
          'modelValue': itemValue,
          'onUpdate:modelValue': (value: any) => {
            data[field] = value
            $form?.updateStatus?.({ field }, value)
          },
        }),
      },
    },
    {
      field: 'menuName',
      title: '菜单名称',
      itemRender: {
        name: 'ElInput',
        props: { placeholder: '请输入菜单名称' },
      },
    },
    {
      field: 'menuKey',
      title: '菜单标识',
      itemRender: {
        name: 'ElInput',
        props: {
          placeholder: '请输入菜单标识',
          disabled: unref(updateVisible),
        },
      },
    },
    {
      field: 'menuType',
      title: '菜单类型',
      itemRender: {
        name: 'ElSelect',
        options: MenuTypeEnum.items,
        props: { placeholder: '请选择菜单类型' },
      },
    },
    {
      field: 'orderNum',
      title: '排序',
      itemRender: {
        name: 'ElInputNumber',
        props: { min: 1 },
      },
    },
  ]

  if (!isButtonMenu.value) {
    items.push(
      {
        field: 'path',
        title: '路由地址',
        itemRender: {
          name: 'ElInput',
          props: { placeholder: '请输入路由地址' },
        },
      },
      {
        field: 'component',
        title: '组件路径',
        itemRender: {
          name: 'ElInput',
          props: { placeholder: '如 lowcode/runtime/页面标识' },
        },
      },
      {
        field: 'redirect',
        title: '跳转地址',
        itemRender: {
          name: 'ElInput',
          props: { placeholder: '请输入跳转地址' },
        },
      },
      {
        field: 'icon',
        title: '图标',
        itemRender: {
          name: 'ElInput',
          props: { placeholder: '请输入图标' },
        },
      },
    )
  }

  items.push({
    field: 'isAvailable',
    title: '是否可用',
    itemRender: {
      name: 'ElSelect',
      options: YesOrNoEnum.items,
      props: { placeholder: '请选择是否可用' },
    },
  })

  if (!isFolderOrButtonMenu.value) {
    items.push(
      {
        field: 'isCache',
        title: '是否缓存',
        itemRender: {
          name: 'ElSelect',
          options: YesOrNoEnum.items,
          props: { placeholder: '请选择是否缓存' },
        },
      },
      {
        field: 'isFrame',
        title: '是否外链',
        itemRender: {
          name: 'ElSelect',
          options: YesOrNoEnum.items,
          props: { placeholder: '请选择是否外链' },
        },
      },
    )
  }

  if (!isButtonMenu.value) {
    items.push({
      field: 'isVisible',
      title: '是否可见',
      itemRender: {
        name: 'ElSelect',
        options: YesOrNoEnum.items,
        props: { placeholder: '请选择是否可见' },
      },
    })
  }

  items.push({
    field: 'remark',
    title: '备注',
    itemRender: {
      name: 'ElInput',
      props: { placeholder: '请输入备注' },
    },
  })

  return items
})

const gridColumns = computed<VxeGridPropTypes.Columns>(() => [
  {
    field: 'menuName',
    title: '菜单名称',
    minWidth: 200,
    treeNode: true,
  },
  {
    field: 'menuKey',
    title: '菜单标识',
    minWidth: 300,
    align: 'center',
  },
  {
    field: 'menuType',
    title: '菜单类型',
    minWidth: 100,
    align: 'center',
    formatter: ({ cellValue }: any) => MenuTypeEnum.label(cellValue),
  },
  {
    field: 'orderNum',
    title: '排序',
    align: 'center',
  },
  {
    field: 'path',
    title: '路由地址',
    minWidth: 150,
    align: 'center',
  },
  {
    field: 'component',
    title: '组件路径',
    minWidth: 150,
    align: 'center',
  },
  {
    field: 'redirect',
    title: '跳转地址',
    minWidth: 150,
    align: 'center',
  },
  {
    field: 'icon',
    title: '图标',
    align: 'center',
    slots: {
      default: ({ row }: any) => row.icon
        ? h(Icon, { icon: row.icon })
        : null,
    },
  },
  {
    field: 'isAvailable',
    title: '是否可用',
    minWidth: 100,
    align: 'center',
    formatter: ({ cellValue }: any) => YesOrNoEnum.label(cellValue),
  },
  {
    field: 'isCache',
    title: '是否缓存',
    minWidth: 100,
    align: 'center',
    formatter: ({ cellValue }: any) => YesOrNoEnum.label(cellValue),
  },
  {
    field: 'isFrame',
    title: '是否外链',
    minWidth: 100,
    align: 'center',
    formatter: ({ cellValue }: any) => YesOrNoEnum.label(cellValue),
  },
  {
    field: 'isVisible',
    title: '是否可见',
    minWidth: 100,
    align: 'center',
    formatter: ({ cellValue }: any) => YesOrNoEnum.label(cellValue),
  },
  {
    field: 'remark',
    title: '备注',
    align: 'center',
  },
  {
    field: 'createdAt',
    title: '创建时间',
    width: 180,
    align: 'center',
    formatter: ({ cellValue }: any) => cellValue
      ? formatTime(cellValue)
      : '',
  },
  {
    field: 'updatedAt',
    title: '更新时间',
    width: 180,
    align: 'center',
    formatter: ({ cellValue }: any) => cellValue
      ? formatTime(cellValue)
      : '',
  },
  createActionColumn({
    buttons: [
      {
        text: '编辑',
        code: 'update',
        show: hasPermission(PermissionEnum.SYSTEM_MENU_UPDATE),
        props: { type: 'success' },
        onClick({ row }) {
          showUpdate(row)
        },
      },
      {
        text: '删除',
        code: 'delete',
        show: hasPermission(PermissionEnum.SYSTEM_MENU_REMOVE),
        props: (row) => {
          return {
            type: 'warning',
            // sys. 前缀为系统内置菜单，禁止删除
            disabled: row.menuKey.includes('sys.'),
          }
        },
        confirm: {
          message: ({ row }) => `确定删除【${row.dictLabel}】吗？`,
          options: {
            type: 'warning',
          },
        },
        onConfirm({ row }) {
          confirmRemove([row.id])
        },
      },
    ],
  }),
])

const gridOptions = computed<VxeGridProps>(() => ({
  columns: gridColumns.value,
  formConfig: formConfig.value,
  proxyConfig: createGridProxyConfig({
    defaultPageInfo,
    request: async ({ page, pageSize, ...rest }) => {
      const list = await Apis.SystemMenu.findList({
        data: toPayload(rest),
      })
      const data = listToTree(list)

      // 菜单以树形一次性返回，无分页
      return { data, total: data.length }
    },
  }),
  treeConfig: { childrenField: 'children', expandAll: false },
  checkboxConfig: { highlight: true },
  rowConfig: { keyField: 'id', isHover: true },
}))

const { gridRef, gridProps, pageInstance, handleSelectionChange, handleProxyQuery } = useGridPage({
  defaultPageInfo,
  onSelectionChange: (rows: any[]) => {
    selectedIds.value = rows.map(item => item.id)
  },
  gridOptions: () => gridOptions.value,
})

/** 刷新上级菜单下拉树，增删改打开抽屉前调用 */
async function getTree() {
  const list = await Apis.SystemMenu.findList({ data: {} })
  tree.value = listToTree(list)
}

const { createVisible, createValues, createDrawerProps, showCreate, confirmCreate } = useCreate({ pageInstance, formItems, getTree })
const { updateVisible, updateValues, updateDrawerProps, showUpdate, confirmUpdate } = useUpdate({ pageInstance, formItems, getTree })
const { confirmRemove } = useRemove({ pageInstance, selectedIds })
</script>

<template>
  <div class="auto-page">
    <el-card shadow="never" class="table-page-card">
      <div class="table-page__grid-wrapper">
        <vxe-grid
          ref="gridRef"
          v-bind="gridProps"
          @checkbox-change="handleSelectionChange"
          @checkbox-all="handleSelectionChange"
          @proxy-query="handleProxyQuery"
        >
          <template #toolbar>
            <div class="table-toolbar">
              <el-space>
                <el-button v-permission="PermissionEnum.SYSTEM_MENU_CREATE" type="primary" @click="showCreate">
                  <template #icon>
                    <Icon icon="ep:plus" />
                  </template>
                  {{ '添加' }}
                </el-button>
              </el-space>
            </div>
          </template>
        </vxe-grid>
      </div>
    </el-card>
    <!-- 新增 -->
    <FormDrawer
      v-model:visible="createVisible"
      v-model="createValues"
      v-bind="createDrawerProps"
      @confirm="confirmCreate"
    />
    <!-- 更新 -->
    <FormDrawer
      v-model:visible="updateVisible"
      v-model="updateValues"
      v-bind="updateDrawerProps"
      @confirm="confirmUpdate"
    />
  </div>
</template>
