// src/components/diary/BookThumb.tsx
// Small cover (your own photo first, then the catalogue cover), with the navy placeholder.

import BookCover from "@/components/library/BookCover";
import { bg } from "@/constants/archive";
import { coverSources } from "@/lib/library";
import { View } from "react-native";

export default function BookThumb({
  title,
  coverUrl,
  customCoverPath,
  width = 48,
}: {
  title: string;
  coverUrl: string | null;
  customCoverPath?: string | null;
  width?: number;
}) {
  return (
    <View
      style={{
        width,
        aspectRatio: 2 / 3,
        borderRadius: 8,
        overflow: "hidden",
        backgroundColor: bg("#0f172a"),
      }}
    >
      <BookCover
        sources={coverSources({
          cover_url: coverUrl,
          custom_cover_path: customCoverPath ?? null,
        })}
        title={title}
        author={null}
        tiny
      />
    </View>
  );
}