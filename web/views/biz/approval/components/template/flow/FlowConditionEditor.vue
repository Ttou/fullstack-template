<script setup lang="ts">
/**
 * 条件编辑器：节点条件与出边条件共用。
 *
 * 只负责字段 / 运算符 / 比较值的编辑，完整性交给保存校验拦截。
 */
import type { IApprovalConditionOperatorEnum } from '~shared/enums'
import type { IApprovalNodeCondition } from '~shared/types'
import type { ConditionFieldOption } from '../approval-template.shared'
import { computed } from 'vue'
import { ApprovalConditionOperatorEnum } from '~shared/enums'
import { getApprovalConditionOperators } from '~shared/utils'
import {
  isMultiValueOperator,
  isNumericOperator,
  needsConditionValue,
  readConditionValues,
} from '../approval-template.shared'

const props = defineProps<{
  condition?: IApprovalNodeCondition | null
  fieldOptions: ConditionFieldOption[]
}>()

const emit = defineEmits<{
  update: [condition: IApprovalNodeCondition | null]
}>()

const currentFieldOption = computed(() => props.fieldOptions.find(item => item.value === props.condition?.field))
const operatorOptions = computed(() => {
  const allowed = getApprovalConditionOperators(currentFieldOption.value?.kind)

  return ApprovalConditionOperatorEnum.items.filter(item => allowed.includes(item.value))
})
const datePickerType = computed(() => {
  const dateType = currentFieldOption.value?.dateType

  return dateType === 'time'
    ? 'time'
    : dateType === 'datetime'
      ? 'datetime'
      : 'date'
})
const dateValueFormat = computed(() => {
  const dateType = currentFieldOption.value?.dateType

  return dateType === 'time'
    ? 'HH:mm'
    : dateType === 'datetime'
      ? 'YYYY-MM-DD HH:mm:ss'
      : 'YYYY-MM-DD'
})
const numericValueInput = computed(() => currentFieldOption.value?.kind === 'number'
  || isNumericOperator(props.condition?.operator ?? ''))

/** 当前字段的可选值：单选 / 多选 / 下拉控件才有 */
function conditionValueOptions(field?: string) {
  return field
    ? props.fieldOptions.find(item => item.value === field)?.options ?? []
    : []
}

function updateCondition(patch: {
  field?: string
  operator?: IApprovalConditionOperatorEnum | ''
  value?: string | string[]
}) {
  const current = props.condition
  const condition: Record<string, unknown> = {
    field: patch.field ?? current?.field ?? '',
    operator: patch.operator ?? current?.operator ?? '',
  }

  // 显式传 value 才覆盖，传 undefined 表示清空比较值
  if (Object.hasOwn(patch, 'value')) {
    if (patch.value !== undefined) {
      condition.value = patch.value
    }
  }
  else if (current?.value !== undefined) {
    condition.value = current.value
  }

  emit('update', condition as unknown as IApprovalNodeCondition)
}

function handleConditionField(field: string) {
  if (!field) {
    emit('update', null)

    return
  }

  updateCondition({
    field,
    operator: '',
    value: undefined,
  })
}

function handleConditionOperator(operator: IApprovalConditionOperatorEnum | '') {
  updateCondition({
    operator,
    value: needsConditionValue(operator)
      ? isMultiValueOperator(operator)
        ? []
        : ''
      : undefined,
  })
}

function handleConditionValue(value: unknown) {
  const operator = props.condition?.operator ?? ''
  let nextValue: string | string[]

  if (isMultiValueOperator(operator)) {
    const list = Array.isArray(value)
      ? value
      : [value]

    nextValue = list
      .filter(Boolean)
      .map(item => String(item))
  }
  else {
    nextValue = String(value ?? '')
  }

  updateCondition({
    value: nextValue,
  })
}

/** 多值条件回显成数组，单值回显成字符串 */
function conditionSelectValue() {
  const value = props.condition?.value

  if (isMultiValueOperator(props.condition?.operator ?? '')) {
    if (Array.isArray(value)) {
      return value
    }

    return typeof value === 'string'
      ? readConditionValues(value)
      : []
  }

  return Array.isArray(value)
    ? value[0] ?? ''
    : value ?? ''
}

function conditionTextValue() {
  const value = props.condition?.value

  return Array.isArray(value)
    ? value.join(',')
    : value ?? ''
}
</script>

<template>
  <el-form-item label="条件字段">
    <el-select
      :model-value="condition?.field ?? ''"
      placeholder="无条件"
      clearable
      filterable
      @update:model-value="handleConditionField($event)"
    >
      <el-option
        v-for="item in fieldOptions"
        :key="item.value"
        :label="item.label"
        :value="item.value"
      />
    </el-select>
  </el-form-item>
  <template v-if="condition?.field">
    <el-form-item label="运算符">
      <el-select
        :model-value="condition?.operator ?? ''"
        placeholder="运算符"
        @update:model-value="handleConditionOperator($event)"
      >
        <el-option
          v-for="item in operatorOptions"
          :key="item.value"
          :label="item.label"
          :value="item.value"
        />
      </el-select>
    </el-form-item>
    <el-form-item v-if="needsConditionValue(condition?.operator ?? '')" label="比较值">
      <el-select
        v-if="conditionValueOptions(condition?.field).length > 0"
        :model-value="conditionSelectValue()"
        :multiple="isMultiValueOperator(condition?.operator ?? '')"
        clearable
        filterable
        placeholder="比较值"
        @update:model-value="handleConditionValue($event)"
      >
        <el-option
          v-for="item in conditionValueOptions(condition?.field)"
          :key="item.value"
          :label="item.label"
          :value="item.value"
        />
      </el-select>
      <el-date-picker
        v-else-if="currentFieldOption?.kind === 'date'"
        :model-value="conditionTextValue()"
        :type="datePickerType"
        :value-format="dateValueFormat"
        :format="dateValueFormat"
        placeholder="选择比较值"
        @update:model-value="handleConditionValue($event)"
      />
      <el-input
        v-else
        :model-value="conditionTextValue()"
        :type="numericValueInput ? 'number' : 'text'"
        :placeholder="numericValueInput ? '数字' : '比较值，多值用逗号分隔'"
        @update:model-value="handleConditionValue($event)"
      />
    </el-form-item>
  </template>
</template>
