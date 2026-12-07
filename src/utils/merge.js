/** 规范化片名，便于同名合并 */
export function normalizeTitle(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[\s\u3000]+/g, '')
    .replace(/[《》【】\[\]（）()·・.。,，!！?？:：'"‘’“”]/g, '')
    .replace(/第?[0-9一二三四五六七八九十百千]+季/g, '')
    .replace(/第?[0-9一二三四五六七八九十百千]+部/g, '')
    .trim()
}

/**
 * 将扁平搜索结果按同名合并
 * @returns {{ key, name, pic, year, remarks, type, sources: item[] }[]}
 */
export function mergeByTitle(items) {
  const map = new Map()
  for (const item of items) {
    const key = normalizeTitle(item.name) || `${item.sourceId}-${item.vodId}`
    let group = map.get(key)
    if (!group) {
      group = {
        key,
        name: item.name,
        pic: item.pic || '',
        year: item.year || '',
        remarks: item.remarks || '',
        type: item.type || '',
        sources: [],
      }
      map.set(key, group)
    }
    if (!group.pic && item.pic) group.pic = item.pic
    if (!group.year && item.year) group.year = item.year
    if (!group.remarks && item.remarks) group.remarks = item.remarks
    // 同源同 id 去重
    const dup = group.sources.some(
      (s) => s.sourceId === item.sourceId && s.vodId === item.vodId,
    )
    if (!dup) group.sources.push(item)
  }

  return Array.from(map.values()).sort((a, b) =>
    String(a.name).localeCompare(String(b.name), 'zh-CN'),
  )
}
