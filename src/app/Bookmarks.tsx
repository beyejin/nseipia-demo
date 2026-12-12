"use client";

import { useEffect, useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { HStack } from "@astryxdesign/core/HStack";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Thumbnail } from "@astryxdesign/core/Thumbnail";
import { VStack } from "@astryxdesign/core/VStack";
import { loadFolders, newId, saveFolders, type BookmarkItem, type Folder } from "@/lib/bookmarks";
import { MAX_IMAGES } from "@/lib/options";

type Input = { src: string; label: string };

// 게임의 폴더처럼 마음에 드는 캡처·그림을 폴더별로 모아 두고, 눌러서 주문 재료로 넣습니다.
export function Bookmarks({ current, onPick }: { current: Input[]; onPick: (item: Input) => void }) {
  const [folders, setFolders] = useState<Folder[]>([]);
  const [folderId, setFolderId] = useState("default");
  const [newName, setNewName] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => setFolders(loadFolders()), []);

  function update(next: Folder[]) {
    if (!saveFolders(next)) {
      setNotice("브라우저 저장 공간이 가득 찼습니다. 안 쓰는 북마크를 지워 주세요.");
      return;
    }
    setFolders(next);
    setNotice(null);
  }

  const folder = folders.find((f) => f.id === folderId) ?? folders[0];
  if (!folder) return null;

  function addFolder() {
    const name = newName.trim();
    if (!name) return;
    const created = { id: newId(), name, items: [] };
    update([...folders, created]);
    setFolderId(created.id);
    setNewName("");
  }

  function saveCurrent() {
    const known = new Set(folder.items.map((i) => i.src));
    const added: BookmarkItem[] = current.filter((c) => !known.has(c.src)).map((c) => ({ ...c, id: newId() }));
    update(folders.map((f) => (f.id === folder.id ? { ...f, items: [...f.items, ...added] } : f)));
    setNotice(added.length ? `${folder.name}에 ${added.length}개를 저장했습니다.` : "이미 저장한 것들입니다.");
  }

  function removeItem(id: string) {
    update(folders.map((f) => (f.id === folder.id ? { ...f, items: f.items.filter((i) => i.id !== id) } : f)));
  }

  return (
    <VStack gap={4}>
      <Selector
        label="폴더"
        options={folders.map((f) => ({ value: f.id, label: `${f.name} (${f.items.length})` }))}
        value={folder.id}
        onChange={setFolderId}
      />
      <HStack gap={2} vAlign="end">
        <TextInput label="새 폴더 이름" placeholder="예: 천사 느낌, 겨울 코디" value={newName} onChange={setNewName} />
        <Button label="만들기" isDisabled={!newName.trim()} onClick={addFolder} />
      </HStack>

      {folder.items.length === 0 ? (
        <Text type="supporting">아직 비어 있습니다. 입력창에 캡처나 그림을 넣은 뒤 여기서 &quot;지금 넣은 것 이 폴더에 저장&quot;을 누르세요.</Text>
      ) : (
        <VStack gap={2}>
          <Text type="supporting">누르면 주문 재료로 넣습니다 (최대 {MAX_IMAGES}개).</Text>
          <HStack gap={3} wrap="wrap">
            {folder.items.map((item) => (
              <Thumbnail
                key={item.id}
                src={item.src}
                alt={item.label}
                label={item.label}
                onClick={() => onPick(item)}
                onRemove={() => removeItem(item.id)}
              />
            ))}
          </HStack>
        </VStack>
      )}

      <Button
        width="100%"
        label="지금 넣은 것 이 폴더에 저장"
        isDisabled={current.length === 0}
        onClick={saveCurrent}
      />
      {notice && <Banner status="info" title={notice} />}
    </VStack>
  );
}
