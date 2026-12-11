declare module "@jscad/stl-serializer" {
  import type { Geom3 } from "@jscad/modeling/src/geometries/types";

  interface SerializeOptions {
    binary?: boolean;
  }

  export const mimeType: string;
  export function serialize(options: SerializeOptions, ...objects: Geom3[]): ArrayBuffer[];
}
