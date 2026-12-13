import type { SectionBackground } from "@/lib/types";

type Props = {
  background: SectionBackground;
  speed?: string;
};

/** Section photos are turned off. The page uses a solid white ground. */
export function SectionBackdrop(_props: Props) {
  return null;
}
