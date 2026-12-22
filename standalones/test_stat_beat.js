// self-check of the stats the live map's cards get: node standalones/test_stat_beat.js
const assert = require("assert");
const { register_stat_beat } = require("../monitoring_util.js");

const g_con = {
  caracAL: {},
  G: { monsters: { goo: { attack: 5, frequency: 0.4 } } },
  character: { real_x: 0, real_y: 0, map: "main", goldm: 1.5, luckm: 2, attack: 100 },
  entities: {
    1: { id: "1", mtype: "goo", attack: 5, frequency: 0.6 },
    2: { id: "2", ctype: "mage", attack: 900 },
  },
};
process.send = (beat) => {
  clearInterval(g_con.caracAL.stat_beat);
  assert.deepEqual([beat.goldm, beat.luckm, beat.attack], [1.5, 2, 100]);
  const [goo, mage] = beat.entities;
  assert.equal(goo.frequency, 0.6);
  assert.ok(!("attack" in goo), "same as G.monsters, not sent");
  assert.ok(!("attack" in mage), "players' stats are not sent");
  console.log("ok");
};
register_stat_beat(g_con);
