# 艺术插槽说明（`assets/art/`）

替换任意插槽文件后提交即可触发重新生成，无需修改 `data/profile.yml`、模板或生成器。

| 插槽目录            | 期望文件                                                            | 基准画布                |
| ------------------- | ------------------------------------------------------------------- | ----------------------- |
| `header-scene/`     | `light.svg`, `dark.svg`, 可选 `narrow-light.svg`, `narrow-dark.svg` | 1200×420 / 窄屏 720×420 |
| `header-underline/` | `light.svg`, `dark.svg`                                             | 360×24                  |
| `divider/`          | `light.svg`, `dark.svg`                                             | 1200×24                 |
| `footer-landscape/` | `light.svg`, `dark.svg`, 可选 `narrow-light.svg`, `narrow-dark.svg` | 1200×320 / 窄屏 720×320 |
| `footer-mascot/`    | `light.svg`, `dark.svg`                                             | 240×240                 |
| `signature/`        | `light.svg`, `dark.svg`（默认关闭）                                 | 320×96                  |

要求：所有素材必须为自包含 SVG，禁止 `<script>`、`<foreignObject>`、`on*` 事件属性或外部资源引用。缺失某一主题时，该主题将使用同尺寸当前主题占位图，不会跨主题借用。
