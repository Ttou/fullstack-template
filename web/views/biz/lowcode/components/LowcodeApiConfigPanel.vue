<script setup lang="ts">
import type { ILowcodeApiDefinition, ILowcodePageApiConfig } from '~shared/types'
import { ElMessageBox } from 'element-plus'
import { computed, ref, watch } from 'vue'
import { compileLowcodeApiScript, createEmptyLowcodePageApiConfig } from '~shared/utils'

defineOptions({
  name: 'LowcodeApiConfigPanel',
})

const model = defineModel<ILowcodePageApiConfig>('apiConfig', { required: true })

const selectedKey = ref('')
const lockedKeys = ref<Set<string>>(new Set())

const apis = computed(() => model.value?.apis ?? [])

const selectedApi = computed(() => apis.value.find(api => api.key === selectedKey.value))

watch(model, (config) => {
  lockedKeys.value = new Set((config?.apis ?? []).map(api => api.key))

  if (selectedKey.value && !(config?.apis ?? []).some(api => api.key === selectedKey.value)) {
    selectedKey.value = config?.apis?.[0]?.key ?? ''
  }
}, { immediate: true })

watch(apis, (list) => {
  if (!selectedKey.value && list.length > 0) {
    selectedKey.value = list[0].key
  }
})

function syntaxError(script: string | undefined, argNames: string[]) {
  if (!script?.trim()) {
    return ''
  }

  try {
    compileLowcodeApiScript(script, argNames)
    return ''
  }
  catch (error) {
    return error instanceof Error
      ? error.message
      : String(error)
  }
}

const requestScriptError = computed(() => syntaxError(selectedApi.value?.requestScript, ['ctx']))
const responseScriptError = computed(() => syntaxError(selectedApi.value?.responseScript, ['res', 'ctx']))

function ensureConfig() {
  if (!model.value) {
    model.value = createEmptyLowcodePageApiConfig()
  }

  if (!model.value.apis) {
    model.value.apis = []
  }

  return model.value
}

function nextApiKey() {
  const used = new Set(apis.value.map(api => api.key))
  let index = apis.value.length + 1

  while (used.has(`api${index}`)) {
    index += 1
  }

  return `api${index}`
}

function addApi() {
  const config = ensureConfig()
  const key = nextApiKey()
  const api: ILowcodeApiDefinition = {
    key,
    name: `接口${config.apis.length + 1}`,
    description: '',
    requestScript: `return {\n  url: '/api/lowcode/record/findPage',\n  method: 'POST',\n  data: { designId: ctx.designId, page: 1, pageSize: 20, filters: ctx.params || {} },\n}\n`,
    responseScript: 'return res\n',
  }

  config.apis.push(api)
  lockedKeys.value = new Set([...lockedKeys.value, key])
  selectedKey.value = key
}

async function removeApi(api: ILowcodeApiDefinition) {
  try {
    await ElMessageBox.confirm(`确定删除接口「${api.name || api.key}」吗？`, '提示', {
      type: 'warning',
    })
  }
  catch {
    return
  }

  const config = ensureConfig()
  config.apis = config.apis.filter(item => item !== api)

  if (selectedKey.value === api.key) {
    selectedKey.value = config.apis[0]?.key ?? ''
  }
}

function updateSelected(patch: Partial<ILowcodeApiDefinition>) {
  const api = selectedApi.value

  if (api) {
    Object.assign(api, patch)
  }
}
</script>

<template>
  <div class="api-config-panel">
    <div class="lowcode-hint api-config-panel__hint">
      在此定义命名接口，供工具栏按钮与表单控件选项选择调用；发送脚本参数为 ctx，需返回请求配置对象；返回脚本参数为 res、ctx，返回处理后的结果
    </div>

    <div class="api-config-panel__body">
      <div class="api-config-panel__list">
        <div class="api-config-panel__list-head">
          <span class="api-config-panel__list-title">接口列表</span>
          <el-button size="small" type="primary" plain @click="addApi">
            新增接口
          </el-button>
        </div>
        <div v-if="apis.length === 0" class="api-config-panel__empty">
          暂无接口
        </div>
        <div
          v-for="api in apis"
          :key="api.key"
          class="api-config-panel__item"
          :class="{ 'is-active': api.key === selectedKey }"
          @click="selectedKey = api.key"
        >
          <div class="api-config-panel__item-info">
            <div class="api-config-panel__item-name">
              {{ api.name || '未命名接口' }}
            </div>
            <div class="api-config-panel__item-key">
              {{ api.key }}
            </div>
          </div>
          <el-button link type="danger" size="small" @click.stop="removeApi(api)">
            删除
          </el-button>
        </div>
      </div>

      <div class="api-config-panel__editor">
        <template v-if="selectedApi">
          <el-form label-width="84px" size="small">
            <el-form-item label="接口标识" required>
              <el-input
                :model-value="selectedApi.key"
                :disabled="lockedKeys.has(selectedApi.key)"
                placeholder="如 userList，字母开头，仅含字母数字下划线中划线"
                @update:model-value="(value: string) => updateSelected({ key: value })"
              />
            </el-form-item>
            <el-form-item label="接口名称" required>
              <el-input
                :model-value="selectedApi.name"
                placeholder="如 用户列表"
                @update:model-value="(value: string) => updateSelected({ name: value })"
              />
            </el-form-item>
            <el-form-item label="描述">
              <el-input
                :model-value="selectedApi.description ?? ''"
                placeholder="接口用途说明"
                @update:model-value="(value: string) => updateSelected({ description: value })"
              />
            </el-form-item>
            <el-form-item label="发送脚本" required>
              <div class="api-config-panel__script">
                <el-input
                  :model-value="selectedApi.requestScript"
                  type="textarea"
                  :rows="8"
                  resize="vertical"
                  placeholder="return { url, method, params, data, headers }"
                  @update:model-value="(value: string) => updateSelected({ requestScript: value })"
                />
                <div v-if="requestScriptError" class="api-config-panel__error">
                  语法错误：{{ requestScriptError }}
                </div>
                <div class="api-config-panel__hint">
                  可用变量：ctx.action、ctx.designId、ctx.designKey、ctx.page、ctx.pageSize、ctx.params、ctx.formData、ctx.row、ctx.rows、ctx.ids、ctx.button；需返回 { url, method, params, data, headers }，method 支持 GET / POST / PUT / DELETE / PATCH
                </div>
              </div>
            </el-form-item>
            <el-form-item label="返回脚本" required>
              <div class="api-config-panel__script">
                <el-input
                  :model-value="selectedApi.responseScript"
                  type="textarea"
                  :rows="6"
                  resize="vertical"
                  placeholder="return res"
                  @update:model-value="(value: string) => updateSelected({ responseScript: value })"
                />
                <div v-if="responseScriptError" class="api-config-panel__error">
                  语法错误：{{ responseScriptError }}
                </div>
                <div class="api-config-panel__hint">
                  可用变量：res（接口原始响应）、ctx；选项接口需返回 [{ label, value, children? }] 或 { options: [] }，按钮接口返回字符串或 { message } 将作为提示信息
                </div>
              </div>
            </el-form-item>
          </el-form>
        </template>
        <el-empty v-else description="请选择或新增接口" :image-size="60" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.api-config-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
}

.api-config-panel__hint {
  margin-bottom: 4px;
}

.api-config-panel__body {
  display: flex;
  gap: 12px;
  align-items: flex-start;
}

.api-config-panel__list {
  width: 240px;
  flex-shrink: 0;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
  padding: 8px;
}

.api-config-panel__list-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.api-config-panel__list-title {
  font-size: 13px;
  font-weight: 600;
}

.api-config-panel__empty {
  padding: 16px 0;
  font-size: 12px;
  text-align: center;
  color: var(--el-text-color-secondary);
}

.api-config-panel__item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 4px;
  cursor: pointer;
}

.api-config-panel__item:hover {
  background: var(--el-fill-color-light);
}

.api-config-panel__item.is-active {
  background: var(--el-color-primary-light-9);
}

.api-config-panel__item-info {
  min-width: 0;
}

.api-config-panel__item-name {
  overflow: hidden;
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.api-config-panel__item-key {
  overflow: hidden;
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-secondary);
}

.api-config-panel__editor {
  flex: 1;
  min-width: 0;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
  padding: 12px;
}

.api-config-panel__script {
  width: 100%;
}

.api-config-panel__hint {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}

.api-config-panel__error {
  margin-top: 4px;
  font-size: 12px;
  color: var(--el-color-danger);
}
</style>
