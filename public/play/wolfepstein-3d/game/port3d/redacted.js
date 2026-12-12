// Redacted emails (task 160): printed emails in the Customs Shed's first room with a black
// bar over every line. Nobody explains them: no Elfcom call, and they aren't part of
// Luke's Evidence count (play.js skips `redacted` for both). Added to def.artifacts when the
// floor loads, so levels.js and dialogue.js stay as Luke wrote them; level.js draws the bars
// on the paper, play.js draws them on the card.
// Each email is its `bars`: one entry per printed line, the bar's width as a share of the
// line (0 = a blank line). Spots are any open tile in the room; move them freely.
window.PortRedacted = (function () {
  'use strict';
  const PLACES = {
    floor1_yacht: [
      {id: 'shed_redacted_1', x: 2, y: 46,   // by the door, top corner
        bars: [.55, .7, .62, 0, .95, .9, .97, .6, 0, .92, .85, .4, 0, .3]},
      {id: 'shed_redacted_2', x: 2, y: 52,   // by the door, bottom corner
        bars: [.5, .66, .74, 0, .88, .97, .93, .95, .9, .72, 0, .25]},
      {id: 'shed_redacted_3', x: 9, y: 46,   // the far corner, past the dock worker's beat
        bars: [.6, .58, .8, 0, .96, .45, 0, .93, .98, .9, .94, .66, 0, .35, .2]},
    ],
  };
  function extend(def) {
    const add = PLACES[def.id];
    if (!add) return;
    def.artifacts = [...(def.artifacts || []), ...add.map(a => ({...a, type: 'email', redacted: true}))];
  }
  return {extend, PLACES};
}());
