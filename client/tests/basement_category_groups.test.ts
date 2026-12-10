import { describe, expect, test } from 'bun:test'
import { categoryGroups, articleCategories } from '../src/components/basement/basement_category_groups'
import { feedToArticle } from '../src/components/basement/basement_blog_api'

const post = feedToArticle({ id: 1, title: '文章', summary: '', createdAt: new Date(), hashtags: [{ name: '技术' }, { name: '收藏' }] })
describe('blog categories', () => {
  test('articles can appear in each existing tag category without losing content', () => {
    const groups = categoryGroups([post], [])
    expect(groups.get('技术')).toEqual([post])
    expect(groups.get('收藏')).toEqual([post])
  })
  test('a persisted empty category remains available for the next new post', () => {
    expect(categoryGroups([], [{ id: 1, name: '旅途', feeds: 0 }]).get('旅途')).toEqual([])
  })
  test('deduplicates tags and never resurrects a deleted category from kind', () => {
    expect(articleCategories({ ...post, tags: ['技术', '技术'] })).toEqual(['技术'])
    expect(articleCategories({ ...post, tags: [], kind: '已删除' })).toEqual([])
  })
  test('deleting a relation leaves the article in all posts and in its other categories', () => {
    const updated = { ...post, tags: ['收藏'] }
    const articles = [updated]
    const groups = categoryGroups(articles, [{ id: 2, name: '收藏', feeds: 1 }])
    expect(groups.has('技术')).toBe(false)
    expect(groups.get('收藏')?.length).toBe(1)
    expect(articles[0].title).toBe(post.title)
  })
})
