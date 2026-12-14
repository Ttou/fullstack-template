import { defineConfig } from '@alova/wormhole'

export default defineConfig({
  generator: [
    {
      // 由 `pnpm gen:openapi` 生成，不再依赖开发服务器暴露 /openapi-json
      input: 'swagger.json',
      output: 'web/apis',
      global: 'Apis',
      globalHost: 'globalThis',
      handleApi: (apiDescriptor) => {
        const [controllerName, handlerName] = apiDescriptor.operationId!.split('_')
        apiDescriptor.tags = [
          controllerName!.replace('Controller', ''),
        ]
        apiDescriptor.operationId = handlerName

        return apiDescriptor
      },
    },
  ],
})
