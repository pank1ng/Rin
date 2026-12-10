export type BasementRoomId =
  | 'room'
  | 'services'
  | 'showcase'
  | 'people'
  | 'blog'
  | 'lab'
  | 'basketball'

export type BasementVisualMode = 'room' | 'signal'

export type OriginalSceneDefinition = {
  sourceName: string
  position: readonly [number, number, number]
  target: readonly [number, number, number]
  fov: number
  parallax: number
}

export type OriginalRouteDefinition = {
  key: string
  scene: BasementRoomId
  destination: BasementRoomId
  mesh: string
  label: string
  techLabel: string
  index: string
}

// Camera values are copied from the public `scenes` payload. `room` is the
// local name for the source `home` scene so the existing URL remains stable.
export const ORIGINAL_SCENES: Record<BasementRoomId, OriginalSceneDefinition> = {
  room: {
    sourceName: 'home',
    position: [6.26, 1.16, -7.57],
    target: [5.93, 1.29, -8.51],
    fov: 64.65,
    parallax: 0.12
  },
  services: {
    sourceName: 'services',
    position: [6, 1.53, -10.21],
    target: [4.3, 1.53, -7.88],
    fov: 55,
    parallax: 0.12
  },
  showcase: {
    sourceName: 'showcase',
    position: [7.03, 4.89, -12.66],
    target: [4.03, 4.89, -12.66],
    fov: 29.39,
    parallax: 0.12
  },
  people: {
    sourceName: 'people',
    position: [2.41, 5.29, -28.77],
    target: [3.46, 5.23, -27.66],
    fov: 60.84,
    parallax: 0.07
  },
  blog: {
    sourceName: 'blog',
    position: [12.3, 4.27, -16.49],
    target: [11.43, 4.35, -16.93],
    fov: 45.74,
    parallax: 0.07
  },
  lab: {
    sourceName: 'lab',
    position: [2.96, 1.05, -12.89],
    target: [2.96, 1.25, -13.87],
    fov: 35.11,
    parallax: 0
  },
  basketball: {
    sourceName: 'basketball',
    position: [5.2, 1.65, -7.7],
    target: [5.2, 2.2, -12],
    fov: 50,
    parallax: 0
  }
}

// Every route mesh available in the public routing GLB is kept. Two Services
// entrances and the two Lab exits are intentionally separate hit regions.
export const ORIGINAL_ROUTES: readonly OriginalRouteDefinition[] = [
  { key: 'home-services-left', scene: 'room', destination: 'services', mesh: 'Services1_Hover', label: '进入休息区', techLabel: 'Go to Lounge', index: '01' },
  { key: 'home-showcase', scene: 'room', destination: 'showcase', mesh: 'Showcase_Hover', label: '进入收藏架', techLabel: 'Go to Collection', index: '02' },
  { key: 'home-lab', scene: 'room', destination: 'lab', mesh: 'Laboratory_Hover', label: '进入实验室', techLabel: 'Go to Lab', index: '05' },
  { key: 'home-people', scene: 'room', destination: 'people', mesh: 'People_Hover', label: '进入人物区', techLabel: 'Go to People', index: '03' },
  { key: 'home-basketball', scene: 'room', destination: 'basketball', mesh: 'Game_Hover', label: '开始篮球挑战', techLabel: 'Play Basketball', index: '06' },
  { key: 'home-blog', scene: 'room', destination: 'blog', mesh: 'Blog_Hover', label: '进入博客区', techLabel: 'Go to Blog', index: '04' },
  { key: 'home-services-right', scene: 'room', destination: 'services', mesh: 'Services2_Hover', label: '进入休息区', techLabel: 'Go to Lounge', index: '01' },

  { key: 'services-home', scene: 'services', destination: 'room', mesh: 'ServicesHome_Hover', label: '返回入口层', techLabel: 'Go Back Home', index: '00' },

  { key: 'showcase-home', scene: 'showcase', destination: 'room', mesh: 'ShowcaseHome_Hover', label: '返回入口层', techLabel: 'Go Back Home', index: '00' },
  { key: 'showcase-people', scene: 'showcase', destination: 'people', mesh: 'ShowcasePeople_Hover', label: '前往人物区', techLabel: 'Go to People', index: '03' },

  { key: 'people-home', scene: 'people', destination: 'room', mesh: 'PeopleHome_Hover', label: '返回入口层', techLabel: 'Go Back Home', index: '00' },
  { key: 'people-blog', scene: 'people', destination: 'blog', mesh: 'PeopleBlog_Hover', label: '前往博客区', techLabel: 'Go to Blog', index: '04' },

  { key: 'blog-showcase', scene: 'blog', destination: 'showcase', mesh: 'BlogShowcase_Hover', label: '前往收藏架', techLabel: 'Go to Collection', index: '02' },
  { key: 'blog-people', scene: 'blog', destination: 'people', mesh: 'BlogPeople_Hover', label: '前往人物区', techLabel: 'Go to People', index: '03' },

  { key: 'lab-home-left', scene: 'lab', destination: 'room', mesh: 'LaboratoryHome_HoverA', label: '返回入口层', techLabel: 'Go Back Home', index: '00' },
  { key: 'lab-home-right', scene: 'lab', destination: 'room', mesh: 'LaboratoryHome_HoverB', label: '返回入口层', techLabel: 'Go Back Home', index: '00' }
] as const
