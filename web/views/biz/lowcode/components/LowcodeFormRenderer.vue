<script setup lang="ts">
import type { ILowcodeFormSchema, ILowcodeFormViewOptions, ILowcodeFormWidget } from '~shared/types'
import { computed, h, ref, watch } from 'vue'
import {
  createEmptyLowcodeFormSchema,
  createLowcodeFormViewOptions,
  flattenLowcodeWidgets,
  isLowcodeValueEmpty,
  resolveLowcodeFormSchemaSpans,
} from '~shared/utils'
import { createLowcodeFormItemRender } from '../form-widgets/runtime'

defineOptions({
  name: 'LowcodeFormRenderer',
})

const props = withDefaults(defineProps<{
  config: ILowcodeFormSchema
  modelValue: Record<string, unknown>
  formOptions?: Partial<ILowcodeFormViewOptions>
  designMode?: boolean
  selectedWidgetId?: number | null
}>(), {
  formOptions: undefined,
  designMode: false,
  selectedWidgetId: null,
})

const errors = ref<Record<string, string>>({})
const tick = ref(0)

const resolvedConfig = computed(() => resolveLowcodeFormSchemaSpans(props.config ?? createEmptyLowcodeFormSchema()))
const options = computed<ILowcodeFormViewOptions>(() => ({
  ...createLowcodeFormViewOptions(props.config?.formConfig),
  ...(props.formOptions ?? {}),
}))

watch(() => props.config, () => {
  errors.value = {}
})

function clearError(field: string) {
  if (field in errors.value) {
    const next = { ...errors.value }
    delete next[field]
    errors.value = next
  }
}

function renderField(widget: ILowcodeFormWidget) {
  void tick.value

  if (widget.hidden && !props.designMode) {
    return null
  }

  const span = Number(widget.options?.span)
  const normalizedSpan = Number.isInteger(span) && span >= 1 && span <= 24
    ? span
    : options.value.span
  const vertical = options.value.vertical
  const title = widget.title || widget.field
  const showAsterisk = widget.required && options.value.titleAsterisk !== false
  const disabled = props.designMode || options.value.disabled || widget.options?.disabled === true
  const renderer = createLowcodeFormItemRender(widget.name)
  const fieldError = errors.value[widget.field]

  const controlNodes = renderer(
    {
      props: {
        ...widget.options,
        disabled,
      },
    },
    {
      data: props.modelValue as Record<string, unknown>,
      field: widget.field,
      disabled,
      $form: {
        updateStatus: (params?: unknown) => {
          void tick.value
          tick.value += 1
          const field = (params as { field?: string } | undefined)?.field

          if (field) {
            clearError(field)
          }
        },
      },
    },
  )

  const labelStyle = vertical
    ? {
        marginBottom: '4px',
        textAlign: options.value.titleAlign || undefined,
        fontWeight: options.value.titleBold ? '600' : undefined,
      }
    : {
        flex: `0 0 ${typeof options.value.titleWidth === 'number'
          ? `${options.value.titleWidth}px`
          : options.value.titleWidth}`,
        width: typeof options.value.titleWidth === 'number'
          ? `${options.value.titleWidth}px`
          : options.value.titleWidth,
        textAlign: options.value.titleAlign || undefined,
        fontWeight: options.value.titleBold ? '600' : undefined,
      }

  return h('div', {
    'key': widget.id,
    'class': [
      'lowcode-form-item',
      {
        'is-vertical': vertical,
        'is-design': props.designMode,
        'is-selected': props.designMode && props.selectedWidgetId === widget.id,
        'is-hidden': widget.hidden,
      },
    ],
    'style': {
      width: `calc(100% / 24 * ${normalizedSpan})`,
    },
    'data-widget-id': widget.id,
    'draggable': props.designMode ? 'true' : undefined,
  }, [
    h('div', {
      class: [
        'lowcode-form-item__title',
        { 'is-required': showAsterisk },
      ],
      style: labelStyle,
    }, [
      showAsterisk
        ? h('span', { class: 'lowcode-form-item__required' }, '*')
        : null,
      title,
      options.value.titleColon && title
        ? '：'
        : '',
    ]),
    h('div', { class: 'lowcode-form-item__content' }, [
      ...controlNodes,
      fieldError
        ? h('div', { class: 'lowcode-form-item__error' }, fieldError)
        : null,
    ]),
  ])
}

function renderWidgets(widgets: ILowcodeFormWidget[] | undefined): ReturnType<typeof h>[] {
  const result: ReturnType<typeof h>[] = []

  for (const widget of widgets ?? []) {
    if (!widget) {
      continue
    }

    if (widget.name === 'row') {
      result.push(h('div', {
        key: widget.id,
        class: 'lowcode-form-row',
      }, renderWidgets(widget.children)))
      continue
    }

    if (widget.name === 'text') {
      result.push(h('div', {
        key: widget.id,
        class: 'lowcode-form-text',
      }, widget.title || ''))
      continue
    }

    if (widget.name === 'title') {
      result.push(h('div', {
        key: widget.id,
        class: 'lowcode-form-section-title',
      }, widget.title || ''))
      continue
    }

    if (!widget.field) {
      continue
    }

    const node = renderField(widget)

    if (node) {
      result.push(node)
    }
  }

  return result
}

async function validate(): Promise<Record<string, unknown> | void> {
  const nextErrors: Record<string, string> = {}

  for (const widget of flattenLowcodeWidgets(props.config)) {
    if (widget.hidden) {
      continue
    }

    const value = (props.modelValue as Record<string, unknown>)?.[widget.field]

    if (widget.required && isLowcodeValueEmpty(value)) {
      nextErrors[widget.field] = `${widget.title || widget.field}不能为空`
    }
  }

  errors.value = nextErrors

  if (Object.keys(nextErrors).length > 0) {
    throw new Error('表单校验失败')
  }
}

const FormContent = () => renderWidgets(resolvedConfig.value.widgetData)

defineExpose({
  validate,
})
</script>

<template>
  <div
    class="lowcode-form-renderer"
    :class="{
      'is-vertical': options.vertical,
      'is-design': designMode,
    }"
  >
    <component :is="FormContent" />
  </div>
</template>

<style scoped>
.lowcode-form-renderer {
  display: flex;
  flex-wrap: wrap;
  width: 100%;
}

.lowcode-form-renderer :deep(.lowcode-form-row) {
  display: flex;
  flex-wrap: wrap;
  width: 100%;
}

.lowcode-form-renderer :deep(.lowcode-form-text) {
  width: 100%;
  margin-bottom: 12px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.lowcode-form-renderer :deep(.lowcode-form-section-title) {
  width: 100%;
  margin-bottom: 12px;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.lowcode-form-renderer :deep(.lowcode-form-item) {
  box-sizing: border-box;
  display: flex;
  align-items: flex-start;
  min-width: 0;
  padding: 0 12px 14px 0;
}

.lowcode-form-renderer :deep(.lowcode-form-item.is-vertical) {
  flex-direction: column;
  align-items: stretch;
}

.lowcode-form-renderer :deep(.lowcode-form-item__title) {
  box-sizing: border-box;
  flex-shrink: 0;
  padding-right: 10px;
  font-size: 13px;
  line-height: 32px;
  color: var(--el-text-color-regular);
}

.lowcode-form-renderer :deep(.lowcode-form-item.is-vertical .lowcode-form-item__title) {
  padding-right: 0;
  line-height: 1.4;
}

.lowcode-form-renderer :deep(.lowcode-form-item__required) {
  margin-right: 2px;
  color: var(--el-color-danger);
}

.lowcode-form-renderer :deep(.lowcode-form-item__content) {
  flex: 1;
  min-width: 0;
}

.lowcode-form-renderer :deep(.lowcode-form-item__content > *) {
  width: 100%;
}

.lowcode-form-renderer :deep(.lowcode-form-item__error) {
  margin-top: 2px;
  font-size: 12px;
  line-height: 1.4;
  color: var(--el-color-danger);
}

.lowcode-form-renderer.is-design :deep(.lowcode-form-item) {
  position: relative;
  cursor: pointer;
  border: 1px dashed transparent;
  border-radius: 4px;
  transition: border-color 0.15s, background-color 0.15s;
}

.lowcode-form-renderer.is-design :deep(.lowcode-form-item:hover) {
  border-color: var(--el-color-primary-light-5);
}

.lowcode-form-renderer.is-design :deep(.lowcode-form-item.is-selected) {
  background: var(--el-color-primary-light-9);
  border-color: var(--el-color-primary);
}

.lowcode-form-renderer.is-design :deep(.lowcode-form-item.is-hidden) {
  opacity: 0.5;
}
</style>
