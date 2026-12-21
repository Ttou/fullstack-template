import type { RouteRecordRaw } from 'vue-router'
import { Icon } from '@iconify/vue'
import { pascalCase } from 'es-toolkit'
import { defineComponent, h } from 'vue'
import { MenuTypeEnum, YesOrNoEnum } from '~shared/enums'
import IframeView from '~web/components/IframeView/IframeView.vue'
import { DefaultLayout } from '~web/layouts'

/** 菜单搜索项：叶子菜单及其父级标题，供搜索弹层展示层级 */
export interface SearchMenuItem {
  title: string
  path: string
  frameUrl?: string
  /** 父级菜单标题，用于面包屑式层级展示 */
  parents: string[]
}

/**
 * 递归收集可跳转的叶子菜单，同时记录父级标题用于层级展示
 */
export function collectSearchMenus(routes: RouteRecordRaw[], result: SearchMenuItem[] = [], parents: string[] = []) {
  for (const item of routes) {
    const meta = item.meta ?? {}
    const children = item.children?.filter(child => child.meta?.hideInSidebar !== true) ?? []

    if (children.length > 0) {
      const nextParents = typeof meta.title === 'string'
        ? [...parents, meta.title]
        : parents

      collectSearchMenus(children, result, nextParents)
      continue
    }

    if (typeof meta.title === 'string' && item.path) {
      result.push({
        title: meta.title,
        path: item.path,
        frameUrl: typeof meta.frameUrl === 'string'
          ? meta.frameUrl
          : undefined,
        parents,
      })
    }
  }

  return result
}

/**
 * 将服务端菜单数据转换为 vue-router 路由配置
 *
 * 负责三件事：把后端菜单字段映射成 route 的 `meta`/`name`；按「组件路径」懒加载
 * `views/biz` 下对应页面；处理顶层菜单（包一层布局路由）与外链菜单（iframe 页面）的差异。
 */

const routeComponents = import.meta.glob(`../views/**/index.{jsx,tsx,vue}`)
function loadComponent(component: string) {
  return ['vue']
    .map(v => routeComponents[`../views/biz/${component}/index.${v}`])
    .find(v => !!v)
}

/** 外链地址取「跳转地址」，兼容把完整 URL 写在「组件路径」的配置 */
function resolveFrameUrl(menu: any): string | undefined {
  return [menu.redirect, menu.component].find(
    (value): value is string => typeof value === 'string' && /^https?:\/\//.test(value),
  )
}

/** 为每个外链菜单生成独立命名的组件，keep-alive 才能按路由分别缓存 */
function createIframePage(name: string, src: string) {
  return defineComponent({
    name,
    setup: () => () => h(IframeView, { src }),
  })
}

/**
 * 递归生成路由表
 *
 * 页面组件缺失或外链地址无效时只打印警告并跳过该节点，不抛错，避免单个配置错误
 * 导致整个菜单树加载失败；返回结果可直接交给 `router.addRoute`。
 */
export async function createMenus(menus: any[]) {
  const res: any[] = []

  for (const menu of menus) {
    const temp = { ...menu }
    const isFrame = menu.isFrame === YesOrNoEnum.YES
    const frameUrl = isFrame
      ? resolveFrameUrl(menu)
      : undefined

    temp.meta = {
      hideInSidebar: temp.isVisible === YesOrNoEnum.NO,
      title: temp.menuName,
      icon: temp.icon
        ? () => h(Icon, { icon: temp.icon })
        : null,
    }
    temp.name = pascalCase(menu.menuKey)

    if (isFrame) {
      // 外链地址供侧边栏新标签打开，保留 redirect 会被 vue-router 当成路由跳转
      delete temp.redirect

      if (frameUrl) {
        temp.meta.frameUrl = frameUrl
      }
    }

    if (menu.parentId === null) {
      temp.component = DefaultLayout

      // 顶层页面菜单（如仪表盘）：布局路由内嵌一个空路径子路由渲染页面
      if (menu.menuType === MenuTypeEnum.MENU && (isFrame ? frameUrl : menu.component)) {
        const loader = isFrame
          ? undefined
          : loadComponent(menu.component)
        const component = isFrame
          ? createIframePage(temp.name, frameUrl!)
          : loader

        if (component) {
          if (loader) {
            const module: any = await loader()

            module.default.name = temp.name
          }

          temp.meta.onlyShowChildren = true
          temp.children = [
            {
              path: '',
              name: temp.name,
              component,
              meta: {
                ...temp.meta,
                noCache: temp.isCache !== YesOrNoEnum.YES,
              },
            },
          ]
          delete temp.name
          // 包装路由与子路由标题相同，面包屑中只保留子路由，避免重复
          temp.meta.hideInBreadcrumb = true
        }
        else {
          console.warn('配置的页面不存在：', menu.component)
        }
      }
      else if (isFrame) {
        console.warn('外链菜单缺少有效的跳转地址：', menu.menuKey)
      }
    }
    else if (isFrame) {
      if (frameUrl) {
        temp.component = createIframePage(temp.name, frameUrl)
        temp.meta.noCache = temp.isCache !== YesOrNoEnum.YES
      }
      else {
        console.warn('外链菜单缺少有效的跳转地址：', menu.menuKey)
      }
    }
    else if (menu.component === null) {
      // 新的 vue-router 已经不需要设置二级菜单的组件了
    }
    else {
      const component = loadComponent(menu.component)

      if (component) {
        const module: any = await component()

        temp.component = component
        temp.meta.noCache = temp.isCache !== YesOrNoEnum.YES

        // 设置异步组件名称以支持缓存
        module.default.name = temp.name
      }
      else {
        console.warn('配置的页面不存在：', menu.component)
      }
    }

    if (menu.children) {
      temp.children = await createMenus(menu.children)
    }

    res.push(temp)
  }

  return res
}
