// 3D view of decision 15's shared move data in levels.js and saves.js.
window.PortMoves = (function () {
  'use strict';
  const FINALE_MOVES = new Set(['fight', 'coal', 'dust', 'hook']);
  // His from the first room of floor 1, before any trigger: his fists and the silenced .22 (combat.js's Silent Night).
  // 'fight' is a move saves.js knows, so it is earned like any other: a save carries it and the lower decks' unlock
  // finds it already his. 'pistol' is not in Saves.MOVES, and saves.js refuses a whole save whose moves it does not
  // know, so it never goes in `earned` or a snapshot: can() just says yes. (List it in Saves.MOVES and it becomes an
  // ordinary earned move here with no other change.)
  const START_MOVES = ['fight', 'pistol'];
  function create(levels, floorIndex, all = false) {
    const earned = new Set(all ? Saves.ALL_MOVES : []);
    const builtin = new Set(START_MOVES.filter(move => !Saves.MOVES[move]));
    function grant(move) {
      if (!Saves.MOVES[move] || earned.has(move)) return false;
      earned.add(move); return true;
    }
    const grantStart = () => { for (const move of START_MOVES) grant(move); };
    grantStart();
    levels.forEach((def, i) => {
      if (i > floorIndex) return;
      for (const move of def.moves || []) grant(move);
      if (i < floorIndex) for (const unlock of def.unlocks || []) grant(unlock.move);
    });
    function can(move, mode = 'sneak') {
      return earned.has(move) || builtin.has(move) || (mode === 'finale' && FINALE_MOVES.has(move));
    }
    function onTrigger(def, id) {
      const granted = [];
      for (const unlock of def.unlocks || []) if (unlock.trigger === id && grant(unlock.move)) granted.push(unlock.move);
      return granted;
    }
    function restore(saved) {
      if (!saved) return;
      earned.clear();
      for (const move of saved) grant(move);
      grantStart();   // a save from before he started with them
    }
    function controls(mode = 'sneak') {
      return Object.entries(Saves.MOVES).filter(([id]) => can(id, mode)).map(([id, move]) => ({id, ...move}));
    }
    return {earned, grant, can, onTrigger, restore, controls, snapshot: () => [...earned]};
  }
  return {create};
}());
