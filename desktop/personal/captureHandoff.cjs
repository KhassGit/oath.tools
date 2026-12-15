function createCaptureHandoff() {
  let pending;
  return {
    prepare(id, restore) {
      pending = { id, restore };
    },
    cancel() {
      pending = undefined;
    },
    expire(id) {
      if (!pending || pending.id !== id) return;
      const { restore } = pending;
      pending = undefined;
      return { restore };
    },
  };
}

module.exports = { createCaptureHandoff };
