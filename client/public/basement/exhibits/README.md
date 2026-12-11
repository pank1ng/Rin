# Soyverse 个人展品

把书、唱片或其他个人展品的模型和图片放在这个目录，再在场景代码里指定格位。

## 墙上海报

把图片放在 `client/public/basement/posters/`，再编辑 `client/src/components/basement/basement_wall_art.ts` 的 `BASEMENT_POSTERS`：

```ts
export const BASEMENT_POSTERS = {
  'services-wall': '/basement/posters/my-poster.webp',
  // 'upstairs-gallery': '/basement/posters/my-gallery.webp',
} satisfies Partial<Record<BasementPosterSlot, string>>
```

槽位为 `services-wall` 与 `upstairs-gallery`。图像沿原 UV 贴图位置替换，建议长宽比例贴近原海报图。

## 翻牌钟

点页面右上角的时间打开设置。时钟默认跟随本机时间；调整只保存到当前浏览器，不改操作系统时间。

## 添加 3D 模型

1. 把 `.glb` 文件复制到本目录，例如 `my-award.glb`。
2. 打开：
   `client/src/components/basement/basement_personal_exhibits.ts`
3. 在 `PERSONAL_EXHIBITS` 数组中添加：

```ts
{
  id: 'my-award',
  kind: 'model',
  url: '/basement/exhibits/my-award.glb',
  slot: 'services-lower-left'
}
```

模型会自动居中、落在搁板上并缩放到对应格子。需要微调时可增加：

```ts
rotation: [0, 90, 0], // 单位为度
scale: 0.85
```

## 添加图片

支持 `.png`、`.jpg` 和 `.webp`：

```ts
{
  id: 'my-certificate',
  kind: 'image',
  url: '/basement/exhibits/my-certificate.webp',
  slot: 'services-upper-center',
  scale: 0.9
}
```

## 可用位置

- `services-upper-left`
- `services-upper-center`
- `services-upper-right`
- `services-lower-left`
- `services-lower-center`（当前由休息区唱片机和唱片盒占用）
- `services-lower-right`

一个位置最好只放一个展品。修改后运行：

```powershell
.\node_modules\.bin\tsc.exe -p client\tsconfig.json
Push-Location client
..\node_modules\.bin\vite.exe build
Pop-Location
```

如果模型朝向、大小或位置不合适，请保留文件并告诉维护者文件名和想放的位置，由维护者调整。

## 替换唱片音乐

1. 把音频放进 `client/public/basement/music/`。
2. 在 `client/src/components/basement/basement_vinyl_catalog.ts` 的 `VINYL_ALBUMS` 中修改专辑名、艺术家和 `src`。例如 `src: '/basement/music/my-record.mp3'`。
3. 刷新页面，在「休息区」点击唱片盒选专辑，或者点击唱片机机身进入近景。按下机身右前方的小圆钮，松手后落针播放。再按一次会抬针停止。点击柜子外的背景可退出近景，音乐会继续播放。

封面由专辑名、`color`、`ink` 和 `motif` 绘制。目录里的试听曲由 `tools/generate_basement_vinyl.py` 合成。

## 交互代码入口

- 页面按钮、空间卡片和语言选择：`client/src/page/basement_preview.tsx`
- 三维热点点击、街机拖拽与篮球投掷：`client/src/components/basement/basement_licensed_scene.tsx`
- 摇杆与街机按键映射：`client/src/components/basement/basement_arcade_controls.ts`
- 篮球抓取、计时、计分：`client/src/components/basement/basement_basketball_game.ts`。
- 篮球重力、篮圈／篮板／地面碰撞与得分判定：`client/src/components/basement/basement_basketball_physics.ts`。最高分仅保存在本机。
