/**
 * Shared live in-memory chunk cache for the knowledge base.
 * The state is module-private; every submodule reads and writes it through
 * these accessors so they all observe the same, current cache.
 */
'use strict';

let memoryChunksCache = [];
let cacheLoadedAt = 0;
let lastSyncStats = null;
let embeddingsLoaded = false;

function getMemoryChunks() {
  return memoryChunksCache;
}

/** Replaces the chunk cache and stamps the load time. */
function setMemoryChunks(chunks, { hasEmbeddings = true } = {}) {
  memoryChunksCache = chunks;
  cacheLoadedAt = Date.now();
  embeddingsLoaded = Boolean(hasEmbeddings);
}

function areEmbeddingsLoaded() {
  return embeddingsLoaded;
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
  areEmbeddingsLoaded,
  getCacheLoadedAt,
  getLastSyncStats,
  setLastSyncStats
};
