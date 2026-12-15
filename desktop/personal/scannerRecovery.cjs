// One replacement per overlay session, only after the previous scanner has closed.
function scannerRecovery({ spawn, connect, disconnect, failed, stopping, schedule = setTimeout }) {
  let current;
  let retried = false;
  function start(allowRestart = true) {
    if (current || stopping()) return;
    let child;
    try {
      child = spawn();
    } catch (error) {
      failed(error);
      return;
    }
    current = child;
    let spawnError;
    child.on('error', (error) => {
      if (!child.pid) spawnError = error;
    });
    // The child can exit between a writable check and a write.
    child.stdin.on('error', () => {});
    child.once('close', () => {
      current = undefined;
      if (stopping()) return;
      disconnect(child);
      if (spawnError || retried || !allowRestart) {
        failed(spawnError);
        return;
      }
      retried = true;
      schedule(() => start(), 350);
    });
    connect(
      child,
      () =>
        child === current && !stopping() && child.exitCode === null && child.signalCode === null,
    );
  }
  return start;
}
module.exports = { scannerRecovery };
