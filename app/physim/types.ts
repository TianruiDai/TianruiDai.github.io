export type Vec3 = [number, number, number];
export type Body = {
  id: string;
  name: string;
  kind: "rigid" | "soft";
  shape: "sphere" | "box";
  color: string;
  size: Vec3;
  position: Vec3;
  velocity: Vec3;
  mass: number;
  friction: number;
  restitution: number;
  stiffness: number;
  fixed: boolean;
};
export type Scene = {
  schema: "physim/1";
  gravity: number;
  bodies: Body[];
};
export type Pose = [number,number,number,number,number,number,number];
export type Surface = { triangles: number[]; vertices: number[][] };
export type Replay = { meshes?: Record<string, Surface>; schema: "physim/replay/1"; scene: Scene; dt: number; frames: Pose[][] };
