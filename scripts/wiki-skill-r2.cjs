// A private R2 binding, never a public r2.dev URL. No bucket is configured here.
function createR2SkillStore(bucket) {
  return {
    async get(key, maxBytes) {
      const item = await bucket.get(key);
      if (item === null) return null;
      if (!Number.isSafeInteger(item.size) || item.size < 0 || item.size > maxBytes || !item.etag) {
        await item.body?.cancel();
        throw Error('Invalid or oversized skill archive object');
      }
      const body = await item.text();
      if (new TextEncoder().encode(body).length > maxBytes) throw Error('Oversized skill archive body');
      return { body, etag: item.etag };
    },
    async put(key, body, condition) {
      const onlyIf = new Headers();
      if (condition.ifNoneMatch === '*' && !condition.ifMatch) onlyIf.set('If-None-Match', '*');
      else if (typeof condition.ifMatch === 'string' && !condition.ifNoneMatch && /^[a-zA-Z0-9-]+$/.test(condition.ifMatch))
        onlyIf.set('If-Match', '"' + condition.ifMatch + '"');
      else throw Error('Skill archive requires a conditional write');
      return (await bucket.put(key, body, { onlyIf, httpMetadata: { contentType: 'application/json' } })) !== null;
    },
  };
}

module.exports = { createR2SkillStore };
