// src/components/Icons.tsx
// The landing page icons, drawn with react-native-svg (same paths as the website).

import { tc } from "@/constants/archive";
import Svg, { Path } from "react-native-svg";

type IconProps = { size?: number; color: string };

function Icon({ d, size = 24, color }: IconProps & { d: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d={d}
        stroke={tc(color)}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export const ArrowRight = (p: IconProps) => (
  <Icon {...p} d="M17 8l4 4m0 0l-4 4m4-4H3" />
);

// Catalogue: an open book
export const BookIcon = (p: IconProps) => (
  <Icon
    {...p}
    d="M12 6.5C10.3 5.2 7.8 4.5 4 4.5v13c3.8 0 6.3.7 8 2 1.7-1.3 4.2-2 8-2v-13c-3.8 0-6.3.7-8 2Zm0 0v13"
  />
);

// Sessions: a clock
export const ClockIcon = (p: IconProps) => (
  <Icon {...p} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
);

// Journal: a pen
export const PenIcon = (p: IconProps) => (
  <Icon
    {...p}
    d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"
  />
);