import React, { createContext, useContext, useState, useCallback } from 'react';

const BookmarkContext = createContext(null);

function readInitialBookmarks() {
  try {
    return JSON.parse(localStorage.getItem('tdmu_read_later') || '[]');
  } catch {
    return [];
  }
}

export function BookmarkProvider({ children }) {
  const [bookmarks, setBookmarks] = useState(readInitialBookmarks);

  const saveBookmarksToStorage = useCallback((newList) => {
    setBookmarks(newList);
    try {
      localStorage.setItem('tdmu_read_later', JSON.stringify(newList));
    } catch (err) {
      console.warn('LocalStorage save error:', err);
    }
  }, []);

  const toggleBookmark = useCallback((article) => {
    if (!article) return false;
    const articleId = parseInt(article.id || article.article_id, 10);
    const exists = bookmarks.some((b) => b.id == articleId || b.article_id == articleId);

    if (exists) {
      const updated = bookmarks.filter((b) => b.id != articleId && b.article_id != articleId);
      saveBookmarksToStorage(updated);
      return false;
    }

    const item = {
      id: articleId,
      article_id: articleId,
      title: article.title || article.tieu_de || 'Bài viết Công đoàn',
      thumbnail: article.thumbImage || article.image || article.thumbnail || '/images/banner.jpg',
      date: article.createdAt || article.date || new Date().toISOString()
    };
    saveBookmarksToStorage([item, ...bookmarks]);
    return true;
  }, [bookmarks, saveBookmarksToStorage]);

  const removeBookmark = useCallback((articleId) => {
    const updated = bookmarks.filter((b) => b.id != articleId && b.article_id != articleId);
    saveBookmarksToStorage(updated);
  }, [bookmarks, saveBookmarksToStorage]);

  const isBookmarked = useCallback((articleId) => {
    if (!articleId) return false;
    return bookmarks.some((b) => b.id == articleId || b.article_id == articleId);
  }, [bookmarks]);

  return (
    <BookmarkContext.Provider value={{ bookmarks, toggleBookmark, removeBookmark, isBookmarked }}>
      {children}
    </BookmarkContext.Provider>
  );
}

export const useBookmarks = () => useContext(BookmarkContext);
