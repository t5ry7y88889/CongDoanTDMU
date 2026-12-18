import { createContext, useContext } from 'react';

export const BookmarkContext = createContext(null);

export const useBookmarks = () => useContext(BookmarkContext);
