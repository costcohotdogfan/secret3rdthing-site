// cutscenes.js — cutscenes played by elfcom.js. (Luke)
//
// Seeded by Jamie. Cutscene 02's text is a Whisper transcript of take A of
// the VO in assets/audio/vo, so check the wording. Set take: 'b' to hear the
// other takes. Beat formats are listed at the top of elfcom.js.
// A scene plays once per game, on: when + floor (+ trigger for zones, flag for flags).

const Cutscenes = {
  take: 'a',
  scenes: {
    cold_open: {
      when: 'newgame',
      // Luke, 2026-11-26: the cold open is in the game as it is, played by the front end before the difficulty pick
      // (slot cold-open, port3d/frontend.js). This scene stays off only so it does not play a second time.
      off: 'played by the front end (slot cold-open) before the difficulty pick',
      beats: [{ video: 'assets/video/vid-cold-open.mp4' }],
    },

    cs02_welcome_friends: {
      when: 'trigger', trigger: 't_sun_deck', floor: 'floor1_yacht',
      beats: [
        { heading: '1. STAIRWELL' },
        { focus: 'santa' },
        ['mistletoe', "Hold at the top of the stairs, Kringle. Pull the manifest and exfil. Do not engage the deck.", 'cs02_stair_01_mistletoe'],
        ['jellybeans', "Hold, please, Santa — give me ten seconds to mirror the yacht's servers first!", 'cs02_stair_02_jellybeans'],
        { heading: '2. THE DECK' },
        ['santa', "Up on the housetop, click, click, click.", 'vo-san-riff-106'],
        ['santa', "Claus out. Santa's locked and loaded.", 'vo-san-riff-117'],
        { heading: '3. THE YACHTMASTER' },
        { focus: 'yachtmaster' },
        ['yachtmaster', 'I say, my good man, you seem to have done damage to my mast.', 'cs02_boss_01_yachtmaster'],
        ['santa', 'It was on my to-do list.', 'cs02_boss_02_santa'],
        ['yachtmaster', "Oh, that! Everyone who's ever walked that gangway was a friend of mine. Senators, businessmen, hostesses, a man who makes a very popular podcast. None of them walked back.", 'cs02_boss_03_yachtmaster'],
        ['santa', "If they're on this island, they're naughty. I'm taking 'em out.", 'vo-san-riff-123'],
        ['santa', "You've been very naughty, haven't you?", 'cs02_boss_04_santa'],
        { heading: '4. BELL' },
        ['yachtmaster', "Then, I suppose I'll have to double down!", 'cs02_boss_05_yachtmaster'],
        { focus: 'santa' },
        ['mistletoe', "He's in the open and you're not. Keep it that way.", 'cs02_boss_06_mistletoe'],
      ],
    },

    // DESIGN.md's dying confession: MGS espionage pivot + confrontation before Part 3.
    cs02_confession: {
      when: 'flag', flag: 'boss_down', floor: 'floor1_yacht',
      beats: [
        { focus: 'yachtmaster' },
        { wait: 0.6 },
        ['yachtmaster', 'I brought them in. Every guest, every season. Harbor police waved me through. Even your own people cleared my manifest, Kringle. Nobody ever checks twice.', 'cs02_confession_01_yachtmaster'],
        ['santa', "I do. It's the law.", 'cs02_confession_02_santa'],
        ['mistletoe', "Stand down, Kringle! Leave that yacht intact. Washington wants it untouched — that's an order.", 'cs02_confession_03_mistletoe'],
        ['santa', "Too late. I'm sinking it.", 'cs02_confession_04_santa'],
        { focus: 'santa' },
      ],
    },
  },
};
