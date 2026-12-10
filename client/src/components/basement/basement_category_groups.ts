import type { BasementArticle } from './basement_blog_content'
import type { BlogCategory } from './use_basement_categories'

export function articleCategories(post: BasementArticle): string[] {
  // Remote posts without tags must stay unclassified, not recreate a deleted
  // category from the display-only fallback `kind`.
  return post.tags !== undefined ? [...new Set(post.tags.filter(Boolean))] : post.kind ? [post.kind] : []
}

export function categoryGroups(articles: readonly BasementArticle[], categories: readonly BlogCategory[]) {
  const groups = new Map<string, BasementArticle[]>(categories.map(category => [category.name, []]))
  for (const post of articles) for (const name of articleCategories(post)) {
    const group = groups.get(name)
    if (group) group.push(post)
    else groups.set(name, [post])
  }
  return groups
}
