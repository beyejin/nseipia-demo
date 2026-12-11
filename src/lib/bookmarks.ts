// 북마크 폴더는 이 브라우저(localStorage)에만 저장합니다. 계정·서버 저장은 없습니다.
export type BookmarkItem = { id: string; src: string; label: string };
export type Folder = { id: string; name: string; items: BookmarkItem[] };

const KEY = "nseipia.bookmarks.v1";

export function loadFolders(): Folder[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Folder[];
  } catch {}
  return [{ id: "default", name: "기본 폴더", items: [] }];
}

// 저장 공간(보통 5MB)이 차면 false를 돌려줍니다.
export function saveFolders(folders: Folder[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(folders));
    return true;
  } catch {
    return false;
  }
}

export const newId = () => Math.random().toString(36).slice(2, 10);
