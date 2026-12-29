/**
 * Shared live in-memory chunk cache for the knowledge base.
 * The state is module-private; every submodule reads and writes it through
 * these accessors so they all observe the same, current cache.
 */
'use strict';

let memoryChunksCache = [];
let cacheLoadedAt = 0;
let lastSyncStats = null;

function getMemoryChunks() {
  return memoryChunksCache;
}

/** Replaces the chunk cache and stamps the load time. */
function setMemoryChunks(chunks) {
  memoryChunksCache = chunks;
  cacheLoadedAt = Date.now();
}

function getCacheLoadedAt() {
  return cacheLoadedAt;
}

function getLastSyncStats() {
  return lastSyncStats;
}

function setLastSyncStats(stats) {
  lastSyncStats = stats;
}

module.exports = {
  getMemoryChunks,
  setMemoryChunks,
  getCacheLoadedAt,
  getLastSyncStats,
  setLastSyncStats
};
