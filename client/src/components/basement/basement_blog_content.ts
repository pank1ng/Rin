export type BasementArticle = {
  slug: string
  number: string
  title: string
  kind: string
  year: string
  body: readonly string[]
  remoteId?: number
  remoteAlias?: string
  content?: string
  summary?: string
  tags?: readonly string[]
  draft?: boolean
  listed?: boolean
  createdAt?: Date
}

// 发布文章时添加一条记录，slug 使用唯一的小写短横线名称，body 每项写一段。
// kind 是博客侧栏的分类名。同名文章归在一组，分类按首次出现顺序显示。
export const BASEMENT_ARTICLES: readonly BasementArticle[] = [
  {
    slug: 'memory-in-space', number: '001', title: '把记忆放进空间', kind: '空间方法', year: '2026',
    body: ['我不想让收藏只出现在一个按时间倒序排列的列表里。走进地下室时，桌上的物件、墙上的照片都可以成为一篇文章的入口。',
      '这个博客保留两种阅读方式：HUMAN 让人先走进空间，MACHINE 则把同一个空间写成目录。']
  },
  {
    slug: 'stairs-as-navigation', number: '002', title: '让楼梯本身成为内容动线', kind: '空间叙事', year: '2026',
    body: ['楼梯不是一段需要跳过的过场。转过拐角后，视线先碰到扶手，再看到墙上的展品。空间里的遮挡与距离，决定了你先发现什么。',
      '在终端里，楼梯被变成可以进入的目录；读者也可以直接跳到自己想看的房间。']
  },
  {
    slug: 'building-a-visual-language', number: '003', title: '从 UI 素材到自己的视觉语言', kind: '网页实验', year: '2026',
    body: ['我想把复古终端做得像地下室里的一件设备：底色偏暖、信息排得紧凑，只用少量橙光提示正在发生的事情。']
  },
  {
    slug: 'keep-the-door-open', number: '004', title: '长期维护，而不是一次性装修', kind: '维护原则', year: '2026',
    body: ['地下室的展品和博客的文章会陆续更新。比起一次把房间填满，我更喜欢留出几个空位，等有东西值得放进去。']
  }
]
