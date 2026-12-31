import type { RouteRecordRaw } from 'vue-router'
import type { CurrentUserGetInfoResDto, LoginReqDto } from '~web/apis/globals'
import { uniqBy } from 'es-toolkit'
import { defineStore } from 'pinia'
import { ref } from 'vue'
import { MenuTypeEnum } from '~shared/enums'

import { createMenus, encryptPassword, listToTree } from '~web/utils'

/**
 * 当前登录用户信息
 *
 * 接口返回的账号档案（去掉角色关联，部门直接取 `depts`），角色名用于头部署名展示
 */
export type CurrentUserInfo = Omit<CurrentUserGetInfoResDto, 'roles'> & { roleNames: string[] }

/**
 * 当前登录用户状态
 *
 * 保存令牌、用户信息、动态路由与按钮权限。`getInfo` 负责把后端菜单转换成路由并注册，
 * 因此首次进入受保护页面时路由表尚未就绪，需要由导航守卫等待其完成。
 * 仅令牌与权限持久化，其余状态在刷新后重新拉取，避免使用过期数据。
 */
export const useUserStore = defineStore(
  'user',
  () => {
    /** 用户信息（昵称、头像、部门、角色名等），未登录时为 undefined */
    const user = ref<CurrentUserInfo>()
    /** 访问令牌，持久化到 localStorage，供请求拦截器与 SSE 复用 */
    const token = ref('')
    /** 刷新令牌，用于访问令牌过期后向服务端换取新令牌 */
    const refreshToken = ref('')
    /** 动态路由表，由菜单生成，登录后注册到 router */
    const routes = ref<RouteRecordRaw[]>([])
    /** 按钮级权限标识（menuKey），与 v-permission 指令、服务端装饰器同源 */
    const permissions = ref<string[]>([])
    /** 用户信息是否已拉取并完成路由注册，守卫据此判断是否需要初始化 */
    const infoRequested = ref(false)
    /** 首页路径，取菜单第一项，供登录跳转与面包屑回首页使用 */
    const homePath = ref<string>('')
    /** 密码是否已过期，为 true 时守卫会把用户强制导向修改密码页 */
    const passwordExpired = ref(false)

    /** 更新令牌；`storage` 事件监听也通过它同步多标签页 */
    function setTokens(accessToken: string, nextRefreshToken: string) {
      token.value = accessToken
      refreshToken.value = nextRefreshToken
    }

    /** 登录：先用服务端公钥加密密码再提交，成功后写入访问令牌与刷新令牌 */
    async function login(data: LoginReqDto) {
      const result = await Apis.Auth.login({
        data: {
          ...data,
          password: await encryptPassword(data.password),
        },
      })

      setTokens(result.accessToken, result.refreshToken)
    }

    /** 退出登录：先吊销服务端刷新令牌，再清空本地状态 */
    async function logout() {
      if (refreshToken.value) {
        await Apis.Auth.logout({
          data: { refreshToken: refreshToken.value },
        })
      }

      await clear()
    }

    /**
     * 拉取用户信息并生成路由
     *
     * 按菜单类型拆分为路由菜单与按钮权限，附带注册 `/` 首页重定向（404 兜底已在静态路由表中）。
     * 返回生成的路由数组，调用方（导航守卫）负责逐条 `addRoute`。
     */
    async function getInfo() {
      const result = await Apis.CurrentUser.getInfo()

      const { roles, ...restInfo } = result

      const total = uniqBy(roles.map(role => role.menus).flat(1), menu => menu.id)
      const _menus = total
        .filter(menu => menu.menuType !== MenuTypeEnum.BUTTON)
        .sort((a, b) => a.orderNum - b.orderNum)
      const _permissions = total.filter(menu => menu.menuType === MenuTypeEnum.BUTTON).map(menu => menu.menuKey)

      permissions.value = _permissions
      passwordExpired.value = Boolean(result.passwordExpired)

      const menus = await createMenus(listToTree(_menus))

      // 首页地址默认取菜单第一个
      homePath.value = menus[0].redirect || menus[0].path

      menus.push(
        {
          path: '/',
          redirect: homePath.value,
          meta: { hideInSidebar: true },
        },
      )

      routes.value = menus
      infoRequested.value = true
      user.value = {
        ...restInfo,
        // 头部展示当前角色，部门直接来自接口返回的 depts
        roleNames: roles.map(role => role.roleName),
      }

      return menus
    }

    /** 清空登录态；已注册到 router 的动态路由不会移除，刷新页面后自然重建 */
    async function clear() {
      token.value = ''
      refreshToken.value = ''
      user.value = undefined
      routes.value = []
      permissions.value = []
      infoRequested.value = false
      homePath.value = ''
      passwordExpired.value = false
    }

    // 续期发生在任意标签页时，其他标签页同步最新令牌，避免旧令牌被服务端作废后整页登出
    window.addEventListener('storage', (event) => {
      if (event.key !== 'user' || !event.newValue) {
        return
      }

      try {
        const persisted = JSON.parse(event.newValue)

        if (
          typeof persisted.token === 'string'
          && persisted.token
          && typeof persisted.refreshToken === 'string'
        ) {
          setTokens(persisted.token, persisted.refreshToken)
        }
      }
      catch {}
    })

    return {
      user,
      token,
      refreshToken,
      routes,
      permissions,
      infoRequested,
      homePath,
      passwordExpired,
      setTokens,
      login,
      logout,
      clear,
      getInfo,
    }
  },
  {
    persist: {
      pick: ['token', 'refreshToken', 'permissions'],
    },
  },
)
