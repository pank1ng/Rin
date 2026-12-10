import type { BasementRoomId } from './basement_original_scenes'

export const BASEMENT_LANGUAGES = ['zh-CN', 'en', 'ja'] as const
export type BasementLanguage = typeof BASEMENT_LANGUAGES[number]
export type LocalText = readonly [string, string, string]
export const languageIndex = (lang: BasementLanguage) => BASEMENT_LANGUAGES.indexOf(lang)
export function getBasementLanguage(): BasementLanguage {
  try {
    const value = localStorage.getItem('soyverse-basement-language')
    return BASEMENT_LANGUAGES.find(lang => value === lang) ?? 'zh-CN'
  } catch { return 'zh-CN' }
}
export const ROOM_NAMES: Record<BasementRoomId, LocalText> = {
  room: ['首页', 'HOME', 'ホーム'], services: ['休息区', 'LOUNGE', '休憩室'],
  showcase: ['收藏架', 'COLLECTION', 'コレクション棚'], people: ['人物', 'PEOPLE', '人物'],
  blog: ['博客', 'BLOG', 'ブログ'], lab: ['实验室', 'LAB', 'ラボ'],
  basketball: ['篮球', 'BASKETBALL', 'バスケ']
}
export const ROOM_SUMMARIES: Record<BasementRoomId, readonly [LocalText, LocalText]> = {
  room: [['从这里进入地下室的各个空间。','Start here and explore the basement.','ここから地下室の各スペースへ。'],['在楼梯、玻璃房和街机之间自由探索。','Explore the stairs, glass room and arcade.','階段、ガラスの部屋、アーケードを巡れます。']],
  services: [['坐一会儿，或在木柜前听一面黑胶。','Take a seat, or listen to a side of vinyl.','ひと休みして、レコードを片面聴いてみませんか。'],['靠近唱片机，从旁边的唱片盒挑一张。','Step up to the turntable and choose a sleeve from the crate.','プレーヤーに近づき、隣の箱から一枚選べます。']],
  showcase: [['沿二楼陈列墙浏览收藏。','Browse the collection along the upstairs wall.','二階の壁に沿ってコレクションを巡ります。'],['收藏架为书、唱片和其他物件留着位置。','The shelves leave room for books, records and other objects.','棚には本やレコード、小物のための場所を残しています。']],
  people: [['二楼的工作与交流空间。','The upstairs workspace and meeting area.','二階のワークスペースと交流エリア。'],['从这里可以前往博客区。','Continue from here to the blog room.','ここからブログ室へ進めます。']],
  blog: [['Soyverse 的写作与档案。','The Soyverse writing archive.','Soyverse の執筆アーカイブ。'],['在这里阅读本站的文章与空间笔记。','Read the articles and field notes published here.','記事とフィールドノートをここで読む。']],
  lab: [['在复古街机上探索互动实验。','Explore interactive experiments on the retro arcade.','レトロな筐体でインタラクティブな実験を体験。'],['支持键盘、鼠标和触屏操作。','Supports keyboard, pointer and touch.','キーボード、マウス、タッチ操作に対応。']],
  basketball: [['挑战 24 秒投篮。','Try the 24-second shooting challenge.','24秒のシュートチャレンジ。'],['最高分只保存在本机。','Your best score stays on this device.','最高得点はこの端末にのみ保存されます。']]
}

