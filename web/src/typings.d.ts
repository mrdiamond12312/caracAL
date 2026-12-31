// the game's data.js, loaded before the app by index.html
declare const G: Record<string, any>;

declare namespace API {
  type TItem = { name: string; q?: number; level?: number; p?: string } | null;

  type TEntity = {
    id: string;
    name?: string;
    mtype?: string;
    ctype?: string;
    skin: string;
    cx?: Record<string, string>;
    x: number;
    y: number;
    angle?: number;
    moving?: boolean;
    hp: number;
    max_hp: number;
    mp?: number;
    max_mp?: number;
    level?: number;
    party?: string;
    owner?: string;
    /** other players: false while someone is at the keyboard */
    afk?: boolean | 'code' | 'bot';
    pdps?: number;
    s?: TConditions;
    target?: string;
    rip?: boolean;
    /** channels, `town` while town() charges */
    c?: Record<string, unknown>;
    /** set when it arrived by teleport */
    tp?: unknown;
    /** the server's blink / arrival motion */
    motion?: {
      id?: string;
      kind?: string;
      dx: number;
      dy: number;
      duration?: number;
      delay?: number;
      age?: number;
    };
    /** its key in G.npcs */
    npc?: string;
    /** npcs only: the way the client has them face */
    direction?: number;
    speed?: number;
    /** merchant stand, `stand0` and so on */
    stand?: string | false;
    /** the client's measure of shiny gear, 4 and up glows */
    pzazz?: number;
    /** degrees it last walked in, worked out on the page */
    heading?: number;
    /** only the weapons, for drawing them in hand */
    slots?: Record<string, TItem | undefined>;
    in?: string;
  };

  type TBeat = {
    rip: boolean;
    hp: number;
    max_hp: number;
    mp: number;
    max_mp: number;
    level: number;
    xp: number;
    max_xp: number;
    gold: number;
    party?: string;
    isize: number;
    esize: number;
    cc: number;
    ping: number;
    ctype: string;
    map: string;
    in: string;
    skin: string;
    cx: Record<string, string>;
    angle?: number;
    moving?: boolean;
    target?: string;
    items: TItem[];
    slots: Record<string, TItem>;
    x: number;
    y: number;
    t_name: string | null;
    current_status?: string;
    entities: TEntity[];
    /** chests dropped on this map, not opened yet */
    chests?: { id: string; x: number; y: number; chest: string }[];
    pdps?: number;
    s?: TConditions;
    c?: Record<string, unknown>;
    speed?: number;
    stand?: string | false;
    pzazz?: number;
    attack?: number;
    frequency?: number;
    range?: number;
    armor?: number;
    resistance?: number;
    crit?: number;
    evasion?: number;
    lifesteal?: number;
    /** multipliers, 1 without any bonus */
    goldm?: number;
    luckm?: number;
    xpm?: number;
  };

  /** one 30s sample of every running character, from caracAL's history file */
  type THistorySample = {
    at: number;
    chars: Record<
      string,
      { ctype?: string; gold: number; level: number; xp: number; pdps?: number; dps: number; taken?: number; healed?: number }
    >;
  };

  /** the bots' gold ledger (gold_ledger.62.js), kept in /storage as `tradeLog:<name>` */
  type TTradeRow = {
    /** start of the hour */
    at: number;
    kind: 'buy' | 'sell' | 'craft' | 'dismantle' | 'shoot' | 'loot' | 'exchange';
    /** the mtype for shoot */
    item: string;
    level: number;
    player: string | null;
    event: string | null;
    q: number;
    /** for the whole q, always positive */
    gold: number;
    /** loot only: about what those chests pay at goldm 1 */
    baseGold?: number | null;
  };

  /** `killLog:<name>` of the gold ledger; the whole party logs each kill, never sum them over characters */
  type TKillRow = {
    /** start of the hour */
    at: number;
    /** mtype */
    mob: string;
    server: string;
    kills: number;
    /** luck the drops rolled at, summed over the kills; 100 a kill is no bonus */
    luckPct: number;
  };

  /** `exchangeLog:<name>` of the gold ledger; its gold is already in the trades, never add it to them */
  type TExchangeRow = {
    /** start of the hour */
    at: number;
    from: string;
    fromLevel: number;
    /** item id, "gold", "shells" or a cosmetic; null for nothing */
    got: string | null;
    /** how often that prize came; bonus drops add prizes, so the sum can exceed the exchanges */
    times: number;
    /** how many in all, the amount for gold and shells */
    q: number;
  };

  /** `upgradeLog:<name>` of the gold ledger, kept 2 days; its gold is already in the trades, never add it to them */
  type TUpgradeRow = {
    /** start of the hour */
    at: number;
    item: string;
    /** before the try */
    level: number;
    /** upgrade, compound or stat scroll; null for an offering alone */
    scroll: string | null;
    offering: string | null;
    times: number;
    /** tries that did not break the item */
    wins: number;
    /** scrolls used */
    q: number;
    /** what those scrolls cost */
    gold: number;
  };

  /** `deathLog:<name>` of the gold ledger */
  type TDeathRow = {
    at: number;
    cause: 'mob' | 'player' | 'harakiri' | 'unknown';
    /** mtype or player name */
    by: string | null;
    harakiri: boolean;
    tome: boolean;
    /** already in the trades as the tome's buy, never add it to them */
    tomeGold: number;
    lostGold: number;
    lostXp: number;
    server: string;
    map: string;
    x: number;
    y: number;
    ping: number;
  };

  /** a pino entry from caracAL, as LogPrinter reads it */
  type TLogLine = {
    time?: number;
    level?: number;
    msg?: string;
    val?: unknown;
    id?: string;
    cname?: string;
    clid?: number;
    type?: string;
    func?: string;
    col?: string;
    [field: string]: unknown;
  };

  /** a socket `hit` as a character saw it, numbered by the coordinator */
  type THit = {
    seq: number;
    at: number;
    /** the character whose socket saw it */
    by: string;
    id?: string;
    hid?: string;
    damage?: number;
    heal?: number;
    crit?: number;
    evade?: boolean;
    miss?: boolean;
    avoid?: boolean;
    reflect?: number;
    goldsteal?: number;
    dreturn?: number;
    source?: string;
    pid?: string;
    aoe?: boolean;
    splash?: boolean;
    kill?: boolean;
    mp_damage?: number;
    mp_restored?: number;
    guardian?: string;
    guardian_mp?: number;
    lifesteal?: number;
    manasteal?: number;
    shield_reaction?: string;
    projectile?: string;
    stacked?: string[];
    x?: number;
    y?: number;
  };

  /** a socket `action`: someone attacked or healed, with the projectile they threw */
  type TAction = {
    seq: number;
    at: number;
    by: string;
    attacker: string;
    target?: string;
    projectile?: string;
    pid?: string;
    source?: string;
    heal?: number;
    x?: number;
    y?: number;
    /** shield_slam: the shield thrust at the target */
    shield?: { name: string; level?: number };
  };

  /** a server `disappearing_text`, painted with d_text by the client */
  type TText = {
    seq: number;
    at: number;
    by: string;
    message: string;
    id?: string;
    x?: number;
    y?: number;
    args?: Record<string, unknown>;
  };

  /** a socket `ui` event (skill effects) or an effect-bearing `disappear` */
  type TFx = {
    seq: number;
    at: number;
    by: string;
    event: 'ui' | 'disappear' | 'light' | 'upgrade' | 'tavern' | 'emote';
    type?: string;
    [field: string]: any;
  };

  /** live conditions: buffs, debuffs, burn intensity */
  type TConditions = Record<
    string,
    { intensity?: number; ms?: number; s?: number; f?: string; [field: string]: any } | undefined
  >;

  type TLiveFeed = {
    beats: Record<string, TBeat>;
    logs: Record<string, TLogLine[]>;
    hits: THit[];
    actions: TAction[];
    texts: TText[];
    fx: TFx[];
    /** every character caracAL runs, logged in or not */
    roster: { name: string; connected: boolean }[];
  };

  // raw cstore_ values as the bot scripts set() them, JSON strings
  type TStorage = {
    local: Record<string, string>;
    session: Record<string, string>;
  };
}
