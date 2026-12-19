<script setup lang="ts">
import { javascript } from '@codemirror/lang-javascript'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { tags } from '@lezer/highlight'
import { basicSetup, EditorView } from 'codemirror'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

defineOptions({
  name: 'CodeEditor',
})

const props = withDefaults(defineProps<{
  modelValue: string
  minHeight?: string
  maxHeight?: string
}>(), {
  minHeight: '140px',
  maxHeight: '360px',
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const containerRef = ref<HTMLDivElement>()
let view: EditorView | null = null

const highlightStyle = HighlightStyle.define([
  {
    tag: tags.keyword,
    color: 'var(--el-color-primary)',
  },
  {
    tag: [
      tags.string,
      tags.special(tags.string),
    ],
    color: 'var(--el-color-success)',
  },
  {
    tag: [tags.number, tags.bool, tags.null],
    color: 'var(--el-color-warning)',
  },
  {
    tag: tags.comment,
    color: 'var(--el-text-color-placeholder)',
    fontStyle: 'italic',
  },
  {
    tag: [
      tags.propertyName,
      tags.definition(tags.variableName),
    ],
    color: 'var(--el-color-danger)',
  },
])

function createTheme() {
  return EditorView.theme({
    '&': {
      height: '100%',
      fontSize: '12px',
      color: 'var(--el-text-color-primary)',
      backgroundColor: 'var(--el-fill-color-light)',
      border: '1px solid var(--el-border-color)',
      borderRadius: '4px',
      boxSizing: 'border-box',
    },
    '&.cm-focused': {
      outline: 'none',
      borderColor: 'var(--el-color-primary)',
    },
    '.cm-scroller': {
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
      lineHeight: '1.6',
    },
    '.cm-gutters': {
      color: 'var(--el-text-color-placeholder)',
      backgroundColor: 'var(--el-fill-color-light)',
      border: 'none',
    },
    '.cm-activeLine': {
      backgroundColor: 'var(--el-fill-color)',
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'var(--el-fill-color)',
    },
    '.cm-content': {
      caretColor: 'var(--el-text-color-primary)',
    },
    '.cm-cursor': {
      borderLeftColor: 'var(--el-text-color-primary)',
    },
    '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': {
      backgroundColor: 'var(--el-color-primary-light-7)',
    },
  })
}

onMounted(() => {
  if (!containerRef.value) {
    return
  }

  view = new EditorView({
    parent: containerRef.value,
    doc: props.modelValue,
    extensions: [
      basicSetup,
      javascript(),
      createTheme(),
      syntaxHighlighting(highlightStyle),
      EditorView.lineWrapping,
      EditorView.updateListener.of((update) => {
        if (update.docChanged) {
          emit('update:modelValue', update.state.doc.toString())
        }
      }),
    ],
  })
})

watch(() => props.modelValue, (value) => {
  if (!view) {
    return
  }

  const current = view.state.doc.toString()

  if (value === current) {
    return
  }

  view.dispatch({
    changes: {
      from: 0,
      to: current.length,
      insert: value,
    },
  })
})

onBeforeUnmount(() => {
  view?.destroy()
  view = null
})
</script>

<template>
  <div
    ref="containerRef"
    class="code-editor"
    :style="{
      minHeight,
      maxHeight,
    }"
  />
</template>

<style scoped>
.code-editor {
  width: 100%;
  overflow: auto;
  border-radius: 4px;
}

.code-editor :deep(.cm-editor) {
  min-height: inherit;
  max-height: inherit;
}

.code-editor :deep(.cm-scroller) {
  overflow: auto;
}
</style>
