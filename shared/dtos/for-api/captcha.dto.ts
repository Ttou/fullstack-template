import { z } from 'zod'

/**
 * 图形验证码响应传输对象
 */
export const CaptchaImageResDto = z.object({
  captchaId: z.string().describe('验证码ID'),
  captchaImage: z.string().describe('验证码图片'),
}).meta({ id: 'CaptchaImageResDto', description: '图形验证码响应' })

export type CaptchaImageResDto = z.infer<typeof CaptchaImageResDto>
