// stand-in for enhance-comm-ui src/host/globals.ts: the types the effects model reads
export type StatusLike = {
  ms?: number;
  s?: number;
  id?: string;
  p?: number;
  skin?: string;
  [key: string]: any;
};

export type EntityLike = {
  id: string;
  name?: string;
  /** `monster` hides what every one of its kind has */
  type?: string;
  s?: Record<string, StatusLike | undefined>;
};

export type GConditionDef = {
  name?: string;
  skin?: string;
  ui?: boolean;
  buff?: boolean;
  debuff?: boolean;
  [key: string]: any;
};
