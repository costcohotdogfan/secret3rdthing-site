// dialogue.js — Elfcom contacts and calls, and Evidence card text. (Luke)
//
// Seeded by Jamie from DESIGN.md so the Elfcom has something to play; Luke
// owns it from here. Lines marked "adapted" were changed to fit the hard
// lines in CLAUDE.md (no captives, deep Caribbean); rewrite them however.
//
// A line is ['who', 'text'] or ['who', 'text', 'vo-clip']. Calls:
//   when: 'newgame' | 'start' (floor start) | 'evidence' (first pickup on
//         the floor) | 'trigger' (+ trigger: id from levels.js) | 'clear'
//         | 'flag' (+ flag: 'mast_cut', 'boss_down', 'keycard'...)
//         | 'spotted' (the first time a guard's "!!" goes off this game)
//         | 'call' (optional: the player dials who)
//   floor: level id; leave out for any floor
//   ring: true   rings until the player presses C, instead of cutting in
//   near: [x, y, radius]   optional calls only: Santa has to be this close
//   off: 'reason'   switched off, not played
// Heard once per game: every call and cutscene plays once per game, across
// floors (and Continue keeps the list), so a control or mechanic is explained
// once, wherever it first comes up. Floor-start calls on later floors carry
// story and objectives only. Optional calls (dialled with C) stay available
// and repeat when there's nothing new.
//
// Guard barks are short lines spoken out loud in the world — no portrait, no
// CRT screen. They live in `barks` at the bottom of this file.

const Dialogue = {
  contacts: {
    mistletoe: { name: 'MISTLETOE', freq: '125.12', idle: ['Stay on mission, Kringle.', 'Less talking. More list.'] },
    jellybeans: { name: 'JELLYBEANS', freq: '141.80', idle: ["I'm here. Emotionally, no. But I'm here.", 'No tips. Just vibes. Bad ones.'] },
    mrs_claus: {
      name: 'MRS. CLAUS', freq: '140.96',
      idle: ['The chimneys are lit, Nicholas. Stop by one to save and grab a fresh kit. Sit up straight.'],
      // Task 70: one proverb per save, shown under her portrait on the save
      // screen (DESIGN.md: "Save, then a proverb"). Mei Ling's proverbs, but
      // they are about your back. TEXT ONLY — the save screen is task 52.
      // Playtest 2: read mid-play, and shown while he's still picking a kit, so each is one short
      // joke (42 characters at most) that works before the save as well as after it.
      saves: [
        'Sit up straight. Then pick a kit.',
        'Stretch first. I can hear your back.',
        'Save often. Floss more often than that.',
        'Water, Nicholas. Eggnog is not water.',
        'You visit chimneys more than you call.',
        'Take a kit. Take your vitamins.',
        "The list can wait. Your posture can't.",
        'A green candy cane is not a vegetable.',
        'Save first. Be a hero second.',
        'Call your wife. This does not count.',
        'Blink, dear. Even the guards blink.',
        'You walk like a question mark.',
        'Wear sunblock. Yes, even at night.',
        "You're doing well. Tell no one I said so.",
        'Your knees called. They want a lawyer.',
        'Breathe out. All the way. There.',
        'Come home in one piece. Not several.',
        'Warm up by the fire. Not in it.',
        "Don't make me use your full name.",
        "Still alive? You're welcome. Sit up.",
      ],
    },
  },
  // Task 178, PLACEHOLDER (Jamie records the hushed, dying takes): what Santa gets out as he goes
  // down, one picked per death (port3d/death.js). ['santa', 'text'] or ['santa', 'text', 'vo-clip'].
  dying: [
    ['santa', 'Ho... ho... oh.', 'vo-san-dying-01'],
    ['santa', 'Not... on my list.', 'vo-san-dying-02'],
    ['santa', "Tell Mrs. Claus... I'll see her when I get home.", 'vo-san-dying-03'],
    // Task 185: Santa's one hushed line in each death cutscene (port3d/deaths.js).
    ['santa', '...ho.', 'vo-san-death-shot', 'shot'],                        // shot while lit: on the exhale, as RUDOLF flickers out
    ['santa', 'Not... the hat.', 'vo-san-death-dog', 'dog'],                 // the dog trots off with it
    ['santa', 'That one... was fragile.', 'vo-san-death-wrench', 'wrench'],  // the present rolls to the camera
    ['santa', '(cough) I miss... chimneys.', 'vo-san-death-blast', 'blast'], // over the beard-shaped scorch mark
    ['santa', '(cough) Not again... Not again.', 'vo-san-death-boss', 'boss'], // the Yachtmaster's bowler tips
  ],
  speakers: {
    santa: { name: 'SANTA' },
    yachtmaster: { name: 'THE YACHTMASTER' },
  },

  // Single lines heard outside a call (no portrait, no CRT): a subtitle and, once
  // recorded, the VO clip (assets/audio/vo/<clip>_a.mp3).
  //   rudolf_card: task 179, under the R.U.D.O.L.F. acronym card the first time
  //   Santa's chest lamp comes on in the dark. PLACEHOLDER words and clip name:
  //   Jamie records Santa's hushed line; rewrite freely, keep the key.
  moments: {
    rudolf_card: ['santa', 'Easy, Rudolf. Just enough to see by.', 'vo-san-rudolf-card'],
  },

  // Task 194, PLACEHOLDER (Jamie records later; rewrite freely, keep the keys and the
  // order): Jellybeans on the radio while Santa sets the four charges, the boss
  // fight's third part (port3d/part3.js). Live lines in a strip with her portrait,
  // not an Elfcom call: the 30 s clock keeps running under them, so keep each one
  // short (under about 90 characters reads in the time it has).
  // The third item is the VO clip: record it as assets/audio/vo/<clip>_a.mp3
  // (p3_obj_01_jellybeans_a.mp3 ...), the Elfcom's own naming; until the file is
  // there the line is typed out.
  //   object: her objections, in order, as the clock runs (at 5%, 30%, 55% and 78%
  //           of it gone: PART3.objections), escalating
  //   armed:  one per charge, 1 to 4, the moment it's armed (cuts in over an objection)
  //   fail:   the clock ran out short of four, a dud; one per failed try, in turn
  //   won:    not played yet (the last charge's own line is armed[3]); for the rope
  part3: {
    object: [
      ['jellybeans', "Charges? Nobody said charges. I'd have remembered charges.", 'p3_obj_01_jellybeans'],
      ['jellybeans', "Santa. That is a four-hundred-foot yacht and you are standing on it.", 'p3_obj_02_jellybeans'],
      ['jellybeans', "I'm not saying stop. I'm saying I'm filing a complaint. In advance.", 'p3_obj_03_jellybeans'],
      ['jellybeans', "Don't blow the server deck, Kringle! There's too much info!", 'p3_obj_04_jellybeans'],
    ],
    armed: [
      ['jellybeans', "That's ONE. One is plenty. One is a statement.", 'p3_armed_1_jellybeans'],
      ['jellybeans', "That's TWO. Two is a pattern, Santa.", 'p3_armed_2_jellybeans'],
      ['jellybeans', "That's THREE. Three is premeditated.", 'p3_armed_3_jellybeans'],
      ['jellybeans', "That's FOUR. Oh no. That's all of them. Why are you smiling?", 'p3_armed_4_jellybeans'],
    ],
    fail: [
      ['jellybeans', "They didn't go off. Oh no. What a shame. Don't do it again.", 'p3_fail_01_jellybeans'],
      ['jellybeans', "A dud. Again. I think the yacht likes you. Take the hint.", 'p3_fail_02_jellybeans'],
      ['jellybeans', "Still nothing. I'm choosing to read that as a sign.", 'p3_fail_03_jellybeans'],
    ],
    won: [
      ['jellybeans', "There's a rope on the port rail. Use it. I'm going to lie down. I'm very sick to my stomach.", 'p3_won_01_jellybeans'],
    ],
  },

  calls: [
    {
      id: 'briefing', when: 'start', floor: 'floor1_yacht', who: 'mistletoe',
      // Luke, 2026-11-26: the Level 1 open video (assets/video/intro__level1_open.mp4) takes this call's place,
      // so the game goes from the video straight to the drop. Delete this line to bring the call back.
      off: 'replaced by the Level 1 open video',
      lines: [
        ['mistletoe', 'Kringle. You awake?'],
        ['santa', "I've been awake since the Middle Ages, Mistletoe."],
        // adapted: "The bottle checked out. Little St. Nick, U.S. Virgin Islands."
        ['mistletoe', 'The tip checked out. Little St. Nick, deep Caribbean. Private compound, owned by one Baron Jeffrey von Wolfepstein. Financier. Philanthropist. Collector of... guests. A superyacht is bringing a fresh boatload of them in tonight.'],
        // adapted: was "And the people being held there?"
        ['santa', 'And the Coast Guard?'],
        ['mistletoe', "Coast Guard elves are standing by offshore. The second you cut the island's comms, they go in. That's not your job. Your job is the Ledger: every guest, every flight, every date. It's in a vault under the compound."],
        ['santa', 'And the guests?'],
        ['mistletoe', "That's where it gets... administrative. Washington sent your Naughty List this morning."],
        ['santa', "It's redacted."],
        ['mistletoe', "Seventy percent redacted. National security, privacy, \"ongoing matters.\" You can only act against a confirmed name. Touch an unconfirmed guest and the whole mission's void. So is your pension."],
        ['santa', 'The law says I check it twice.'],
        ['mistletoe', "(pause) You'll check it once, Kringle. The second check is above your pay grade. That's an order. Now, the redactions mean we need proof. Anything that ties a name to that island, you bag it. Gift tags, manifests, monograms. We call it Evidence."],
        ['jellybeans', "Hi. Jellybeans, tech support. I'll be in your ear the whole time, which is honestly the most meaningful thing I've done since the toy factory automated. Quick gear rundown."],
        ['jellybeans', 'The gift box. Get in, stand still, guards walk past. Some will try to open it, because they\'re greedy. That\'s a design feature.'],
        ['jellybeans', "The suit jingles. Run and the bells ring; that's the Jingle Meter. Walk. You're ancient. You were going to walk anyway."],
        ['santa', 'Weapons?'],
        ['jellybeans', "Candy-cane shiv. Coal, for throwing, and for stunning anyone not on the list. And present grenades, later. Guards stop to pick them up. Every time. I've stopped being surprised by people."],
        ['mrs_claus', 'Nicholas. Call me on 140.96 when you want to save your progress. And wear the thermal undershirt.'],
        ['santa', "It's eighty-five degrees in the Caribbean."],
        ['mrs_claus', "Then you'll have saved and you'll be warm. That's two things."],
        ['mistletoe', "Drop zone in sixty seconds. Good luck, Kringle. And... don't look too closely at anything that isn't on your list."],
      ],
    },
    {
      // The spec's t_landing (task 73), now out of the Customs Shed onto the pier (task 99).
      // Tightened so it finishes on the pier instead of bleeding deep into the fuel depot.
      id: 'yacht_landing', when: 'trigger', trigger: 't_landing', floor: 'floor1_yacht', who: 'mistletoe',
      lines: [
        ['mistletoe', "Kringle, that's the yacht at the end of the pier.", 'yacht_landing_01_mistletoe'],
        ['mistletoe', "There's a radio mast in the yard north of the depot. Cut it, and the boat's all yours.", 'yacht_landing_04_mistletoe'],
        ['mistletoe', "Those dock workers aren't on the naughty list. Stun 'em, sneak past, but don't kill.", 'yacht_landing_05_mistletoe'],
        ['santa', "Sorry, Mistletoe, you're breaking up. I couldn't hear you. Something about kill them all?", 'yacht_landing_06_santa'],
        ['jellybeans', "Coal's ready, Santa. Lob a lump. It lands loud, and whoever hears it goes to check.", 'yacht_landing_07_jellybeans'],
      ],
    },
    {
      // Task 72: the first "!!", explained. Fires once per game, so on floor 1.
      id: 'first_spotted', when: 'spotted', who: 'jellybeans',
      lines: [
        ['jellybeans', "You've still got time, Santa. Quick, before he gets his radio.", 'first_spotted_01_jellybeans'],
        ['mistletoe', "If that call goes through, every guard's on alert. Put him down, or get in the box.", 'first_spotted_02_mistletoe'],
        ['jellybeans', "Crackle means there's still time. A klaxon means there isn't. No pressure. Well. Some pressure.", 'first_spotted_03_jellybeans'],
      ],
    },
    {
      id: 'first_evidence', when: 'evidence', who: 'mistletoe',
      lines: [
        ['mistletoe', "That's Evidence, Santa. Bag it and move on.", 'first_evidence_01_mistletoe'],
        ['santa', "Seems to be clues. I'm checking it twice.", 'first_evidence_02_santa'],
      ],
    },
    {
      // Task 156 (Jamie's playtest): what the dish is for. Fired by the port, not a
      // levels.js trigger: Santa within ~6 tiles of the dish, or Space on the locked
      // yacht door, whichever comes first. No VO yet. Luke: rewrite freely.
      id: 'mast_hint', when: 'trigger', trigger: 't_mast_hint', floor: 'floor1_yacht', who: 'mistletoe',
      lines: [['mistletoe', "Time to put the radio to bed, Santa.", 'mast_hint_01_mistletoe']],
    },
    // Task 235 (Luke's map of 2026-11-16), DRAFTS for Luke to rewrite; keep the ids and triggers.
    // The Records Office off shed room 4, then the Dock Manager's Office and its shrine.
    {
      id: 'records_office', when: 'trigger', trigger: 't_records_office', floor: 'floor1_yacht', who: 'jellybeans',
      lines: [
        ['jellybeans', "Santa, we're getting readings for a hidden room on the north wall.", 'records_office_01_jellybeans'],
        ['santa', "Let's unwrap this present.", 'records_office_02_santa'],
        ['jellybeans', "Files on the desk. Mostly black marker. Read what's left.", 'records_office_06_jellybeans'],
        ['santa', "You telling me they redacted their own filing?", 'records_office_07_santa'],
        ['santa', "I'm gonna redact them.", 'records_office_08_santa'],
      ],
    },
    {
      id: 'moloch_sigil', when: 'trigger', trigger: 'records_first_desk_done', floor: 'floor1_yacht', who: 'jellybeans',
      lines: [
        ['jellybeans', "What's with the graffiti, Santa?", 'moloch_sigil_01_jellybeans'],
        ['santa', "It's a sigil. Sigil of Moloch.", 'moloch_sigil_02_santa'],
        ['jellybeans', "Is it one of those tech guys?", 'moloch_sigil_03_jellybeans'],
        ['santa', "Close. He's an ancient evil. Older than me, even.", 'moloch_sigil_04_santa'],
        ['jellybeans', "And you're pretty old.", 'moloch_sigil_05_jellybeans'],
        ['santa', "Too old to be dealing with these goddamn demons.", 'moloch_sigil_06_santa'],
      ],
    },
    {
      id: 'dock_office', when: 'trigger', trigger: 't_dock_office', floor: 'floor1_yacht', who: 'jellybeans',
      lines: [
        ['mistletoe', "Dock manager's office. Why don't you have a look around?", 'dock_office_01_mistletoe'],
        ['santa', "It's cold in here. And that's coming from me.", 'dock_office_02_santa'],
        ['jellybeans', "It's eighty-five degrees outside, Santa.", 'dock_office_03_jellybeans'],
        ['santa', "Not in here. It's cold. Cold as hell. And dusty, except those filing cabinets.", 'dock_office_04_santa'],
      ],
    },
    {
      id: 'bookcase_open', when: 'flag', flag: 'bookcase_open', floor: 'floor1_yacht', who: 'jellybeans',
      off: 'covered by Dock Manager Intro A/B video cutscenes',
      lines: [
        ['santa', "Looks like the bookshelves aren't bookshelves. They're a door.", 'bookcase_open_01_santa'],
        ['jellybeans', "I'm looking at the plans, Santa. There's not supposed to be a room.", 'bookcase_open_02_jellybeans'],
        ['santa', "And yet... here we are.", 'bookcase_open_03_santa'],
      ],
    },
    {
      id: 'moloch_shrine', when: 'trigger', trigger: 't_shrine', floor: 'floor1_yacht', who: 'jellybeans',
      off: 'covered by Dock Manager Intro A/B video cutscenes',
      lines: [
        ['santa', "It's what I thought. It's a shrine. To Moloch. I hate shrines to Moloch.", 'moloch_shrine_01_santa'],
        ['jellybeans', "Thermal's showing nothing. No heat at all. That's not how candles work.", 'moloch_shrine_02_jellybeans'],
        ['mistletoe', "Kringle, this isn't on your list. Leave it alone.", 'moloch_shrine_03_mistletoe'],
        ['santa', "Some things are on an older list, Mistletoe.", 'moloch_shrine_04_santa'],
      ],
    },
    {
      // The fight's lead-in: it rings as the shrine is defiled, then the DOCK MANAGER card and first person
      // (levels.js `setpieces`, port3d/doomrooms.js).
      id: 'shrine_defiled', when: 'flag', flag: 'shrine_defiled', floor: 'floor1_yacht', who: 'jellybeans',
      off: 'covered by Dock Manager Intro A/B video cutscenes',
      lines: [
        ['jellybeans', "Heads up, Santa. You've got company.", 'shrine_defiled_01_jellybeans'],
        ['santa', "He's growing arms where they shouldn't be. And he's talking backwards. I've seen this before.", 'shrine_defiled_02_santa'],
        ['jellybeans', "Quick, Kringle. The further he morphs, the stronger he gets. Shut him down.", 'shrine_defiled_03_jellybeans'],
      ],
    },
    {
      id: 'mast_cut', when: 'flag', flag: 'mast_cut', floor: 'floor1_yacht', who: 'mistletoe',
      lines: [
        ['mistletoe', "Comms are down. Yacht's open for operations. The gangplank's on the pier.", 'mast_cut_01_mistletoe'],
        ['santa', "What's the matter? Yachts don't have chimneys?", 'mast_cut_02_santa'],
        ['jellybeans', "Actually, some yachts do have chimneys.", 'mast_cut_03_jellybeans'],
        ['santa', "Who said that?", 'mast_cut_04_santa'],
        ['mistletoe', "That was Jellybeans.", 'mast_cut_05_mistletoe'],
        ['santa', "Mistletoe, how did Washington get the list so fast?", 'mast_cut_06_santa'],
        ['mistletoe', "Drop it, Kringle. Just get on the yacht.", 'mast_cut_07_mistletoe'],
      ],
    },
    {
      id: 'engine_room_banter', when: 'trigger', trigger: 't_engine_room', floor: 'floor1_yacht', who: 'jellybeans',
      lines: [
        ['santa', "Check. Roger.", 'yacht_landing_08_santa'],
        ['jellybeans', "It's actually Jellybeans, but we just met.", 'yacht_landing_09_jellybeans'],
        ['santa', "Jellybeans. Keep the quips to a minimum.", 'yacht_landing_10_santa'],
      ],
    },
    {
      id: 'deck2_banter', when: 'trigger', trigger: 't_deck2_entry', floor: 'floor1_yacht', who: 'jellybeans',
      lines: [
        ['jellybeans', "That means somebody wanted it kept secret.", 'records_office_04_jellybeans'],
        ['santa', "There's no secrets from Santa. They should know that.", 'records_office_05_santa'],
        ['jellybeans', "On Little St. Nick, the files redact you.", 'records_office_09_jellybeans'],
        ['santa', "Damn it, Jellybeans. Stay focused.", 'records_office_10_santa'],
      ],
    },
    {
      id: 'galley_intro', when: 'trigger', trigger: 't_galley_intro', floor: 'floor1_yacht', who: 'jellybeans',
      lines: [
        ['jellybeans', "Heads up, Santa — yacht's Head Chef in the galley. This guy's got knives, a real attitude... and a ponytail.", 'galley_intro_01_jellybeans'],
        ['mistletoe', "Put the chef down, Santa. He's on the list.", 'galley_chef_mistletoe'],
        ['jellybeans', "Santa, give this chef a terrible Yelp review.", 'galley_chef_yelp_jellybeans'],
        ['santa', "Usually I deliver. Tonight I collect.", 'vo-san-act-124'],
      ],
    },
    {
      id: 'galley_cleared_banter', when: 'flag', flag: 'galley_chef_down', floor: 'floor1_yacht', who: 'mistletoe',
      lines: [
        ['mistletoe', "Stay frosty, Santa.", 'stay_frosty_01_mistletoe'],
        ['santa', "I'm always frosty.", 'vo-san-riff-122'],
      ],
    },

    // Optional calls.
    {
      id: 'yacht_jellybeans', when: 'call', who: 'jellybeans', floor: 'floor1_yacht',
      lines: [['jellybeans', 'That yacht cost more than the entire elf pension fund. I looked it up. Then I lay on the floor for a while.']],
    },
    {
      id: 'pier_mrs_claus', when: 'call', who: 'mrs_claus', floor: 'floor1_yacht',
      lines: [['mrs_claus', "Are you crouching with your back or your knees, Nicholas? Your knees. A saint who can't stand up is just a man in a costume."]],
    },

    // Room calls. DESIGN.md: "Every room has bonus calls. Jellybeans's are
    // bleakest; Mrs. Claus only talks about your posture." `near` is
    // [x, y, radius] in tiles on floor1_yacht — the depot is x 65-95, y 22-42 and
    // the engine room x 139-150, y 34-52 (task 99: Luke's full map, spec x + 59)
    // — so these outrank the floor-wide calls above whenever Santa is standing in
    // the room (near scores 2, floor 1). The radii are a circle over a
    // rectangular room, so they spill a little at the corners. Tune freely.
    {
      id: 'depot_jellybeans', when: 'call', who: 'jellybeans', floor: 'floor1_yacht', near: [80, 32, 15],
      lines: [['jellybeans', "A fuel depot. Barrels stacked in a maze. Whoever laid this out either wanted intruders confused or wanted one very big fire. I've stopped asking which."]],
    },
    {
      id: 'depot_mistletoe', when: 'call', who: 'mistletoe', floor: 'floor1_yacht', near: [80, 32, 15],
      lines: [['mistletoe', "Depot. The passenger manifest is on the office desk. Bag it. Don't read it, just bag it. And keep your coal away from the barrels."]],
    },
    {
      id: 'depot_mrs_claus', when: 'call', who: 'mrs_claus', floor: 'floor1_yacht', near: [80, 32, 15],
      lines: [['mrs_claus', "Are you leading with your stomach again, Nicholas? Barrels on both sides and you're still waddling. Chest up. You are a saint, not a wheelbarrow."]],
    },
    {
      id: 'engine_room_jellybeans', when: 'call', who: 'jellybeans', floor: 'floor1_yacht', near: [144, 43, 9],
      lines: [['jellybeans', "Engine room. Hot, loud, and it never stops shaking. The only part of this yacht that does an honest day's work."]],
    },
    {
      id: 'engine_room_mistletoe', when: 'call', who: 'mistletoe', floor: 'floor1_yacht', near: [144, 43, 9],
      lines: [['mistletoe', "You're under the party. Keep low and keep climbing. Who's on the sun deck is above your pay grade, Kringle. For now."]],
    },
    {
      id: 'engine_room_mrs_claus', when: 'call', who: 'mrs_claus', floor: 'floor1_yacht', near: [144, 43, 9],
      lines: [['mrs_claus', "It's hot down there, Nicholas. Drink some water. And engine noise is no excuse for slouching. I can hear you slouching."]],
    },

    // --- the opening, The Customs Shed (task 95) ----------------------------
    // Tight Room 1 opener alternating between Mistletoe and Jellybeans each run;
    // subsequent rooms keep one crisp idea each so calls never pile up behind play.
    {
      id: 'op_cone', when: 'trigger', trigger: 't_op_cone', floor: 'floor1_yacht', who: 'mistletoe',
      lines: [
        ['santa', "Mistletoe, I'm in.", 'vo-san-riff-120'],
        ['mistletoe', "Stay hidden, Santa.", 'op_cone_mistletoe_stay'],
      ],
      alternates: [
        {
          who: 'mistletoe',
          lines: [
            ['santa', "Mistletoe, I'm in.", 'vo-san-riff-120'],
            ['mistletoe', "Stay hidden, Santa.", 'op_cone_mistletoe_stay'],
          ],
        },
        {
          who: 'jellybeans',
          lines: [
            ['santa', "Jellybeans, I'm in.", 'op_cone_jellybeans_in'],
            ['jellybeans', "Stay hidden, Santa.", 'op_cone_jellybeans_stay'],
          ],
        },
      ],
    },
    {
      id: 'op_clock', when: 'trigger', trigger: 't_op_clock', floor: 'floor1_yacht', who: 'mistletoe',
      lines: [
        ['mistletoe', "All right, Santa. Get the timing down and sneak past. We don't need a trail of bodies on the docks.", 'op_clock_01_mistletoe'],
        ['santa', "Who's we?", 'op_clock_02_santa'],
      ],
    },
    {
      id: 'op_two', when: 'trigger', trigger: 't_op_two', floor: 'floor1_yacht', who: 'jellybeans',
      lines: [
        ['jellybeans', "Two guards. Getting a little trickier. Take your time, Santa.", 'op_two_01_jellybeans'],
        ['santa', "Ho.", 'op_two_02_santa'],
      ],
    },
    {
      // Task 131 (Jamie): was the box lesson; Santa always has his box. Now the sack swing.
      id: 'op_box', when: 'trigger', trigger: 't_op_box', floor: 'floor1_yacht', who: 'jellybeans',
      lines: [
        ['jellybeans', "If you get behind him and sneak up close, you can put him in the sack.", 'op_box_01_jellybeans'],
        ['santa', "Trust me, I know my way around the sack.", 'op_box_02_santa'],
        ['jellybeans', "Get three in there and it stops being a sack. It's a wrecking ball.", 'op_box_04_jellybeans'],
        ['santa', "Wreck these balls with lots of holly.", 'op_box_05_santa'],
      ],
    },
    {
      id: 'op_routes', when: 'trigger', trigger: 't_op_routes', floor: 'floor1_yacht', who: 'mistletoe',
      lines: [
        ['mistletoe', "Two ways across. The short one is past him, so it's timed. The long one is safe and slow. Your call, Kringle.", 'op_routes_01_mistletoe'],
      ],
    },
    {
      // Earns the bell (task 96, levels.js unlocks).
      id: 'op_end', when: 'trigger', trigger: 't_op_end', floor: 'floor1_yacht', who: 'jellybeans',
      lines: [
        ['jellybeans', "Careful, Kringle. This one's tricky.", 'op_end_01_jellybeans'],
        ['jellybeans', "He's blocking the only way out. You'll have to lure him away from the door.", 'op_end_02_jellybeans'],
        ['jellybeans', "Shake the bells once, on purpose. He'll come to see what jingled. Don't stand where you're jingling.", 'op_end_03_jellybeans'],
        ['santa', "Time for a little Kringle jingle.", 'op_end_04_santa'],
      ],
    },

    // --- move unlocks (task 96) ---------------------------------------------
    // One per move earned on floor 1, fired by the unlock's trigger. Drafted
    // for Luke, as above.
    {
      id: 'unlock_cookie', when: 'trigger', trigger: 't_pier_dog', floor: 'floor1_yacht', who: 'jellybeans',
      lines: [
        ['jellybeans', "There's a dog by the luggage carts. Dogs hear you before they see you. So quiet.", 'unlock_cookie_01_jellybeans'],
        ['jellybeans', 'Throw it a cookie. It eats, you walk. It works every time, and I find that embarrassing for dogs.', 'unlock_cookie_02_jellybeans'],
      ],
    },
    {
      id: 'unlock_grab', when: 'trigger', trigger: 't_depot', floor: 'floor1_yacht', who: 'mistletoe',
      lines: [
        ['mistletoe', "That dockhand walks a little square inside the door. Wait till his back is turned.", 'unlock_grab_01_mistletoe'],
        ['mistletoe', "Sack him. Bag him. Quietly.", 'unlock_grab_02_mistletoe'],
      ],
    },
    {
      id: 'unlock_fight', when: 'trigger', trigger: 't_lower_decks', floor: 'floor1_yacht', who: 'mistletoe',
      lines: [
        ['mistletoe', "Santa, everyone here is on the naughty list. Proceed with\u2014", 'unlock_fight_01_mistletoe', { after: 0 }],
        ['santa', "Vengeance.", 'unlock_fight_02_santa'],
        ['jellybeans', "Okay. But just remember, the gun is louder than the gift box.", 'unlock_fight_03_jellybeans'],
      ],
    },
    {
      // Task 162 (Jamie got lost in the cabin maze): which way through the yacht.
      // Draft for Luke to rewrite. No VO yet.
      id: 'yacht_route', when: 'trigger', trigger: 't_lower_decks', floor: 'floor1_yacht', who: 'mistletoe',
      lines: [['mistletoe', "Engine room's aft. Stairs to the sun deck are past it.", 'yacht_route_01_mistletoe']],
    },

    // --- teaching calls (task 69) -----------------------------------------
    // Each plays once, the first time its move is useful: engine.js fires the
    // trigger (task 88), at most one teaching call every 15 s. No `floor` on
    // purpose: they land wherever the mechanic first comes up.
    {
      id: 'teach_grab', when: 'trigger', trigger: 't_teach_grab', who: 'jellybeans',
      lines: [
        // Task 131: was the grab. Draft, Luke to rewrite.
        ['jellybeans', "Behind him. Nobody's looking. Swing the sack."],
        ['santa', 'I have been swinging this sack for eight hundred years.'],
        ['jellybeans', 'Not at people, Santa.'],
      ],
    },
    {
      id: 'teach_drag', when: 'trigger', trigger: 't_teach_drag', who: 'jellybeans',
      lines: [
        ['jellybeans', "He's out. Now he's furniture, and furniture has to be moved."],
        ['santa', "He's heavier than he looks."],
        ['jellybeans', 'Everybody is. Drag him somewhere nobody walks. The floor is loud.'],
      ],
    },
    {
      id: 'teach_sack', when: 'trigger', trigger: 't_teach_sack', who: 'jellybeans',
      lines: [
        ['jellybeans', 'Throw him in the sack. Nobody looks in the sack.'],
        ['santa', 'The children look in the sack.'],
        ['jellybeans', 'The children are not here, Santa.'],
        ['jellybeans', "Get three in there and it stops being a sack. It's a wrecking ball."],   // task 131, draft
      ],
    },
    {
      id: 'teach_dust', when: 'trigger', trigger: 't_teach_dust', who: 'jellybeans',
      lines: [
        ['jellybeans', 'Sleep dust. Close range. He sneezes, he sits, he has a lovely nap.'],
        ['santa', 'Is it safe?'],
        ['jellybeans', 'He wakes up. Probably on the floor. Probably confused. Safe enough.'],
      ],
    },
    {
      id: 'teach_hook', when: 'trigger', trigger: 't_teach_hook', who: 'jellybeans',
      lines: [
        ['jellybeans', "Candy-cane hook. Anything you can't reach, you pull to you."],
        ['santa', 'That is a fishing rod.'],
        ['jellybeans', "It's a tactical fishing rod. Don't be old about it."],
      ],
    },
    {
      id: 'teach_finale', when: 'trigger', trigger: 't_teach_finale', who: 'mistletoe',
      lines: [
        ['mistletoe', "That's the Yachtmaster. Pompous, tuxedo-wearing, handing out grenades like they're Dom Perignons.", 'teach_finale_01_mistletoe'],
        ['jellybeans', "Everything I've got is in your hands now. The flares, the coal, all of it. You have the whole kit.", 'teach_finale_02_jellybeans'],
        ['mistletoe', "He's between you and the gangway. Don't be polite.", 'teach_finale_03_mistletoe'],
      ],
    },
    // Task 101: CHECKED THRICE. DESIGN.md line 54: collecting all 24 Evidence
    // unlocks the rank (task 93/100) and a bonus call. It fires on the floor
    // clear that takes Santa past 24 — engine.js already emits the event
    // (Elfcom.event('clear')), so deleting the `off:` line is the whole wiring.
    // Left off on purpose: a draft for Luke, and nothing fires it until he
    // approves the reward beat. Written to pay off the briefing's "you'll check
    // it once, Kringle — the second check is above your pay grade."
    {
      id: 'checked_thrice', when: 'clear', who: 'jellybeans',
      off: 'draft for Luke: nothing fires it yet',
      lines: [
        ['jellybeans', "Kringle. Twenty-four pieces of Evidence. Manifests, monograms, one receipt for a hat nobody wore twice. I've read all of it. I'd like to lie down."],
        ['santa', 'Every guest, every flight, every date. The list is confirmed.', 'checked_thrice_02_santa'],
        ['mistletoe', 'Confirmed. Twice was the standard, Kringle. You went back a third time. I am choosing not to file that.'],
        ['jellybeans', "For the record, the Coast Guard elves are arguing about who knocks first. Very festive. Nobody is smiling."],
        ['mrs_claus', 'Twenty-four items, Nicholas, and not one of them was your posture. Stand up straight. You have earned the right to.'],
        ['santa', 'Mistletoe. The second check was above my pay grade.'],
        ['mistletoe', "(beat) It was. I've written it up as the third. Nobody upstairs needs to know which one you actually did."],
        ['mistletoe', "Get to the vault. And Kringle — good work. That's the whole sentence. Don't make it weird."],
      ],
    },
  ],

  // ------------------------------------------------------------- guard barks
  // What a guard says out loud, in the world: no portrait, no Elfcom screen.
  // The engine floats the line over his head as a subtitle (and plays a VO clip
  // once they exist). Keep every line to 8 words or fewer; pick one at random.
  //
  //   barks[event][voice] = [ ... ]
  //
  //   event  'question'    the "?" beat — he stops and looks around
  //          'spotted'     the "!!" beat — he has seen Santa
  //          'radio'       while he calls it in, before the floor goes ALERT
  //          'gave_up'     the search is over: "Must've been the eggnog."
  //          'buddy_down'  he walks up on a knocked-out colleague
  //
  //   The six below are for the moves added after task 34. They are TEXT ONLY:
  //   nothing fires them yet, and a TASKS.md row asks the coding window to wire
  //   the events. The event names are the ones to use.
  //
  //          'grabbed'     he has just been grabbed from behind
  //          'choked'      mid-choke, going under
  //          'waking'      coming round after sleep dust
  //          'sacked'      muffled, inside Santa's sack
  //          'shield'      held in front of Santa while the others shoot
  //          'hooked'      yanked off his feet by the candy-cane hook
  //   voice  'dockhand'    pier and depot workers   (levels.js type 'dockhand')
  //          'mercenary'   the men with guns       (levels.js types 'guard', 'officer')
  //          'steward'     the yacht's crew        (levels.js type 'steward')
  //
  // The voices: dockhands are bored, blue-collar and a bit superstitious;
  // mercenaries are clipped and professional and talk like an MGS radio; the
  // stewards are service staff having the worst shift of their lives. Christmas
  // puns welcome. Dogs don't talk.
  barks: {
    question: {
      dockhand: [
        "Huh? Must've been the eggnog.",
        'Who left the reindeer out?',
        'Is that... tinsel? Moving tinsel?',
        "Hello? Dock's closed, buddy.",
        'I heard jingle bells. Small ones.',
        'Sounded like a sleigh. Down here.',
      ],
      mercenary: [
        "Movement. Ten o'clock. Hold.",
        "Who's there? Show yourself.",
        'Huh. Probably the wind.',
        "I'll check it out. Stay put.",
        "Something's off. Sweep the crates.",
        'Just a box. Probably a box.',
      ],
      steward: [
        "Hello? Guests aren't due yet.",
        'Sir? This deck is closed.',
        'Was that the ice machine?',
        "I'll just... check the corridor.",
        'Housekeeping. Is someone there?',
        "If that's a guest, I'm off duty.",
      ],
    },

    spotted: {
      dockhand: [
        "Hey! Who's that?",
        'Intruder! On the dock!',
        "Get him! He's got a sack!",
        "You're not on the manifest!",
        'Boss! We got a problem!',
        "Who's the guy in red?",
      ],
      mercenary: [
        'Contact! Sector four!',
        'Target acquired. Engaging.',
        'Red suit. White beard. Confirm?',
        'On me! Moving in!',
        'Negative ID. Weapons free.',
        "He's in a costume. Doesn't matter.",
      ],
      steward: [
        'Oh no. Oh no no no.',
        'Security! Security, please!',
        "I'm not trained for this!",
        "There's a man in the galley!",
        'Someone! Anyone! Help!',
        'This is not in my contract!',
      ],
    },

    radio: {
      dockhand: [
        'Base, this is Dock Three.',
        'We got a jumper on the pier.',
        'Send everyone. Send everyone now.',
        "Copy. I don't copy. Over.",
        'Is this thing on? Over.',
        'Yeah, uh. Over.',
      ],
      mercenary: [
        'Actual, this is Two. Contact.',
        'One intruder. Pier side. Backup.',
        "He's fast. Old, but fast.",
        "Say again? Negative, he's gone.",
        'All units, converge on me.',
        'Code Tinsel. Repeat, Code Tinsel.',
      ],
      steward: [
        'Bridge, we have a situation.',
        'Yes. An actual situation.',
        "He's in the corridors. Advise.",
        'I said. Please. Advise.',
        "I'm putting the canapés down.",
        'Tell the Yachtmaster. Not me.',
      ],
    },

    gave_up: {
      dockhand: [
        "Must've been the eggnog.",
        'Nothing here. Back to work.',
        'I need a nap. Or a raise.',
        'Probably rats. Big festive rats.',
        'Forget it. Not my job.',
        "If it comes back, it's yours.",
      ],
      mercenary: [
        'False alarm. All clear.',
        'Sector clear. Returning to post.',
        'Nothing. Log it and move.',
        "He's gone. Ghost protocol.",
        'I hate this island.',
        'This was not the wind.',
      ],
      steward: [
        'Nothing. Of course nothing.',
        "I'll just finish the canapés.",
        'Guests do this. Guests do worse.',
        'Back to the galley, then.',
        "I'm telling no one about this.",
        'Probably just the pipes again.',
      ],
    },

    buddy_down: {
      dockhand: [
        'Danny? Danny! Wake up!',
        "Oh, he's out cold.",
        'Who did this? Danny, who?',
        'Not Danny. Not on Christmas.',
        "He's breathing. That's something.",
        'Get a blanket. And a doctor.',
      ],
      mercenary: [
        'Man down. Man down!',
        'No blood. Just... asleep.',
        'Someone got through here.',
        "He's alive. Lucky.",
        'Sound the alarm. No, wait—',
        'Not the wind. Not this time.',
      ],
      steward: [
        "Oh! Oh, he's sleeping.",
        'Sir? Sir, are you well?',
        'Who leaves a man on the floor?',
        "I'll fetch a blanket. And security.",
        'Someone left a candy cane here.',
        'I am not paid enough for this.',
      ],
    },

    // --- the new moves (task 68) ------------------------------------------
    grabbed: {
      dockhand: [
        'Hey— hey! What the—',
        'Hands! Hands on me!',
        'Who grabs a man at work?',
        "Let go! I'm on break!",
        'Oh no. Oh no no.',
        "It's got me. Something's got me.",
      ],
      mercenary: [
        'Contact. Behind. Behind me—',
        "Negative. Negative, I'm grabbed.",
        'Hostile has me. Confirm.',
        'Not like this. Not like this.',
        "He's strong. Old, but strong.",
        "Break contact. Can't. Can't break.",
      ],
      steward: [
        'Sir! Sir, please!',
        "I'm being grabbed. By a guest.",
        "A guest thing? It's a guest thing.",
        'Let go of the jacket! Please!',
        'This is very rude. Very.',
        'I only started last week.',
      ],
    },

    choked: {
      dockhand: [
        "Can't— can't breathe—",
        "Lettin' go. I'm lettin' go.",
        'Okay. Okay okay okay.',
        'Tell my shift I—',
        'Eggnog. It was the eggnog.',
        'Night. Night, then.',
      ],
      mercenary: [
        'Air. Air—',
        'Losing. Losing it.',
        'This is. Not. In. The. Manual.',
        'Tell base I. Held.',
        'Sleep. Not sleep. Not—',
        "Should've. Stayed. Home.",
      ],
      steward: [
        "I can't— I can't—",
        'Someone. Anyone. Please.',
        "I'm going. Going down.",
        'Not the throat. I sing.',
        'Tell the chef. About the fish.',
        'Union. I want a union.',
      ],
    },

    waking: {
      dockhand: [
        "Wha— where's my crate?",
        "Did I drink? I didn't drink.",
        "Why's the floor so close?",
        'Who moved the dock?',
        'I had the weirdest dream.',
        'Am I still on the clock?',
      ],
      mercenary: [
        "Report. Report, I'm up.",
        'Time check. Time check.',
        'I was not asleep. Was I.',
        "Who's on me? Nobody.",
        'Dreamt of paperwork. Actual paperwork.',
        "Weapon. Where's my weapon.",
      ],
      steward: [
        'Oh. Oh, the floor.',
        'Did I faint? I fainted.',
        'The guests saw. Oh no.',
        'Someone put a candy cane in my hand.',
        "I'm on shift. I'm on shift!",
        'Was it the prawns?',
      ],
    },

    sacked: {
      dockhand: [
        "Hey! Hey, it's dark in here!",
        "Something's on my head!",
        'Let me out! I got a shift!',
        'It smells like a sack in here.',
        "There's a candy cane in my back!",
        "I'm in a bag. A bag!",
      ],
      mercenary: [
        "I'm bagged. Say again, bagged.",
        'Extraction. Requesting extraction.',
        'Cramped. Very cramped. Over.',
        "There's tinsel. Actual tinsel.",
        'Tell command I was sacked.',
        'I can hear presents in here.',
      ],
      steward: [
        'Hello? Hello, is anyone—',
        "I'm in a bag. A nice bag.",
        'This is not in my contract!',
        'It smells of biscuits in here.',
        "If this is the guests, I'm off duty.",
        "There's a gift tag on me.",
      ],
    },

    shield: {
      dockhand: [
        "Don't shoot! Don't shoot!",
        "That's me! That's me you're aiming at!",
        'Hold your fire, you idiots!',
        "I'm on your side! Your side!",
        'Shoot the fat one! Not me!',
        "He's using me! I'm being used!",
      ],
      mercenary: [
        'Hold fire! Hold fire!',
        'Friendly! Friendly, you idiots!',
        "He's behind me. Don't. Don't.",
        'Check your targets! Check them!',
        "I'm armour now. Great.",
        "If you hit me, I'm haunting you.",
      ],
      steward: [
        "Don't shoot the staff! Please!",
        "I'm a steward! I do drinks!",
        'Aim higher! Aim higher!',
        "I'm holding a tray somewhere!",
        'This is the worst party.',
        'I have a family. And a cat.',
      ],
    },

    hooked: {
      dockhand: [
        "Whoa— what's on me?",
        "Something's hooked my belt!",
        "I'm moving! I'm not moving!",
        'Legs! Where are my legs going?',
        "It's a cane! A giant cane!",
        "I'm being reeled in like a fish!",
      ],
      mercenary: [
        "I'm being pulled. Pulled!",
        'Something has my vest!',
        "Dragging. I'm being dragged.",
        'Not the boots. Not the boots.',
        'This is undignified. Highly undignified.',
        'Cut the line! Cut the—',
      ],
      steward: [
        "Oh! Oh, I'm sliding!",
        'My shoes! My good shoes!',
        "Something's got my apron!",
        "I'm being dragged. By a cane.",
        'This is not how you treat staff!',
        "I'll be back. I'll be—",
      ],
    },
  },

  // ---------------------------------------------------------- evidence cards
  //
  // Card text, by artifact id from levels.js. Floor 1 only: the six items in
  // LEVELS/LEVEL 1/LEVEL_DESIGN.md, in the EVIDENCE_STYLE.md voice. Three
  // options each — set `pick` to 0, 1 or 2. Option 0 was Hermes's favourite;
  // `pick` holds Jamie's choice (2026-10-19). Unused options are spares for
  // later floors.
  //
  // engine.js reads only .title and .lines, and the loop at the bottom of this
  // file copies options[pick] into .lines. Nothing else needs to change.
  //
  // Each line is drawn as-is, one per array element, with no wrapping — a line
  // longer than ~48 characters runs off the card. Keep them under 46.
  //
  // Evidence 5, the life ring behind the engine-room pipes: DESIGN.md called it
  // the captive's note. Under the hard lines in CLAUDE.md it is now a printed
  // redacted email, and nothing is written from, by or about a captive. Its
  // `type` in levels.js is still 'drawing' — left alone on purpose. Task 28
  // holds the note that this text is ready.
  artifacts: {
    // Task 235: the Records Office's four files (Luke: "semi-redacted files that have clues if all
    // collected on how to beat the level"). DRAFTS: one option each; the facts are the level's own.
    records_file_lights: {
      title: 'FILE 1 OF 4: PIER LIGHTING',
      pick: 0,
      options: [[
        "RE: FLOODLIGHTS, ██████ PIER",
        "All five run off one breaker. It is on",
        "the ████ wall of the mast yard, WEST.",
        "Thrown, they stay dark for 30 seconds.",
        "Do not tell ████████ where it is.",
      ]],
    },
    records_file_depot: {
      title: 'FILE 2 OF 4: FUEL DEPOT',
      pick: 0,
      options: [[
        "RE: DEPOT SAFETY (THIRD NOTICE)",
        "One alarm panel. If a man reaches it,",
        "everyone comes. The barrels ██████",
        "if so much as a lump of coal hits one.",
        "Floor hatch, S.E. corner: to the yacht.",
      ]],
    },
    records_file_gangplank: {
      title: 'FILE 3 OF 4: BOARDING',
      pick: 0,
      options: [[
        "RE: BOARDING ORDER, M/Y ██████████",
        "The yacht door stays locked while the",
        "radio mast is up. Mast FIRST. Then the",
        "winch, pier north-east corner, runs",
        "the gangplank out. No ████ before then.",
      ]],
    },
    records_file_yachtmaster: {
      title: 'FILE 4 OF 4: THE YACHTMASTER',
      pick: 0,
      options: [[
        "RE: ██████████, YACHTMASTER",
        "Runs the sun deck. Hurt, he",
        "runs for the helipad and the helicopter",
        "rakes the sun deck in three lines.",
        "Stay behind the ████████ stacks.",
      ]],
    },
    yacht_luggage_tag: {
      title: 'MONOGRAMMED LUGGAGE TAG',
      pick: 2, // Jamie's pick
      options: [
        // 0 — Hermes's favourite
        [
          "LITTLE ST. NICK. NOT MY BAG.",
          "MONOGRAM: ██ (the usual one)",
          "If found, please lose it.",
          "— a Donor's assistant",
        ],
        // 1
        [
          "NAME: ██████████ ██████",
          "PRIORITY: ████ (above customs)",
          "Nobody asked who owns it. Nobody will.",
          "— the Yachtmaster (not his bag either)",
        ],
        // 2
        [
          "DESTINATION: LITTLE ST. NICK",
          "VIA: anywhere with no paperwork",
          "WEIGHT: ███ kg 'campaign donations'",
          "Do not x-ray. Do not ask.",
        ],
      ],
    },

    yacht_manifest: {
      title: 'PASSENGER MANIFEST',
      pick: 2, // Jamie's pick
      options: [
        // 0 — Hermes's favourite
        [
          "TONIGHT'S ARRIVALS: 1 senator (retired),",
          "2 senators (active), 1 'consultant',",
          "3 Baron 'cousins' (aged 70), 6 bags of ████,",
          "1 harpoon gun (the Yachtmaster's, again)",
        ],
        // 1
        [
          "MANIFEST — 40 guests, 1 island",
          "DURATION: 'the weekend' (open-ended)",
          "PAID BY: the Donor's office",
          "ALL 40, LISTED OCCUPATION: 'consultant'",
        ],
        // 2
        [
          "REVISED MANIFEST — 6 names removed",
          "Reason: 'wives read manifests'",
          "Removed by: the committee",
          "All 6 still coming. Just not listed.",
        ],
      ],
    },

    yacht_guest_book: {
      title: 'GUEST BOOK — TORN PAGE',
      pick: 1, // Jamie's pick
      options: [
        // 0 — Hermes's favourite
        [
          "Wonderful weekend! Island stunning,",
          "security very discreet. See you at",
          "the next ██████████. We were never",
          "here. — ♥ Guest #11 & #12 (not friends)",
        ],
        // 1
        [
          "Lovely time. Signed for the NDA,",
          "then signed again for the photo.",
          "The island never happened.",
          "— Guest #44 (not my real number)",
        ],
        // 2
        [
          "Best weekend of my life.",
          "Third best. The one in ████ was",
          "better, but we burned that island.",
          "— a Donor's assistant",
        ],
      ],
    },

    yacht_receipt: {
      title: 'CHAMPAGNE RECEIPT',
      pick: 3, // Playtest 2: points at the fight ahead (2 was Jamie's pick)
      options: [
        // 0 — Hermes's favourite
        [
          "400 × bottles, vintage ████. Bill to:",
          "'the list'. Tip: 0%. The Yachtmaster does",
          "not tip; the Yachtmaster IS the tip.",
        ],
        // 1
        [
          "400 × bottles (the good ████)",
          "DELIVERED TO: the Naughty Wing",
          "PAID BY: the committee, from the",
          "'hospitality' line, sub-line 'more'.",
        ],
        // 2
        [
          "400 bottles. 40 guests. 1 night.",
          "Shortfall: ████ bottles. Unexplained.",
          "Staff instructed: do not count.",
          "— Galley (unsigned, on purpose)",
        ],
        // 3 — Playtest 2: grenade tennis
        [
          "400 BOTTLES TO THE SUN DECK. TONIGHT.",
          "HOST: the Yachtmaster, plus harpoon gun.",
          "He'll be serving. Not the champagne.",
          "House rule: return every serve.",
        ],
      ],
    },

    yacht_life_ring: {
      title: 'REDACTED EMAIL',
      pick: 3, // Playtest 2: the Yachtmaster's orders (0 was Jamie's pick)
      options: [
        // 0 — Hermes's favourite
        [
          "FROM: ████████████",
          "SUBJECT: RE: RE: cash in the life rings",
          "Guests keep finding it. Put it in the vault,",
          "with the Ledger. — H",
        ],
        // 1
        [
          "FROM: the Counsel",
          "SUBJECT: the life rings, again",
          "The cash is not evidence. It is ballast.",
          "Stop finding it.",
        ],
        // 2
        [
          "FROM: Engineering",
          "SUBJECT: the gold bars behind the pipes",
          "They have been there since the refit.",
          "They are structural. Stop reporting them.",
        ],
        // 3 — Playtest 2: the gun, then the chopper
        [
          "TO: THE YACHTMASTER   FROM: ████████",
          "RE: IF KRINGLE REACHES THE SUN DECK",
          "Harpoon him. If that fails, chopper.",
          "The yacht is insured. You are not.",
        ],
      ],
    },

    yacht_hostess_scarf: {
      title: 'HOSTESS SCARF',
      pick: 3, // Playtest 2: tied to the showdown (2 was Jamie's pick)
      options: [
        // 0 — Hermes's favourite
        [
          "A scarf. Silk. Monogrammed gold H.",
          "Not on the manifest, not on staff.",
          "Everyone here knows who H is.",
          "Nobody has ever met her.",
        ],
        // 1
        [
          "Silk scarf. Monogram: H. Dry clean only.",
          "Found behind the hot tub.",
          "Return it to her and the invitations",
          "stop. Nobody has ever returned it.",
        ],
        // 2
        [
          "SCARF — RETURN TO: H",
          "Staff file: none. Guest file: none.",
          "She wrote all 40 guest lists.",
          "None of them has her name.",
        ],
        // 3 — Playtest 2: her orders to him
        [
          "KNOTTED IN THE SILK, ONE PRINTED CARD:",
          "'Yachtmaster: the man in red is not on",
          "my list. He does not leave your deck,",
          "or you are never invited again. — H'",
        ],
      ],
    },
  },

  // Task 93: the stats-screen ranks (DESIGN.md screen 15: "Rank from 'Lump of Coal'
  // up to 'Rudolph'"; "Checked Thrice" for all the Evidence). Worst first, best
  // last. stats.js already grades a floor S/A/B/C/D from time, alerts and kills, so
  // `grade` says which letter each rank replaces — the coding window draws the name
  // and the line where it draws the letter today. TEXT ONLY: nothing draws these
  // yet, and the wiring is task 100.
  //
  // Lengths are the engine's, measured at a 1280x800 window (fs 28, panel 756px
  // wide, 644px of usable inner width):
  //   - the rank itself is drawn at fs*4.2, which fits NINE characters. The longest
  //     name here is 15 ('STOCKING FILLER'), so the font has to come down to about
  //     fs*2.5 or fillText needs a maxWidth. 'RUDOLPH' is the only one that fits as
  //     the letter is drawn today.
  //   - `line` is one line at fs*0.8, which fits 48 characters. All of these are 46
  //     or fewer.
  ranks: [
    { id: 'lump_of_coal', grade: 'D', name: 'LUMP OF COAL',
      line: 'Coal, unwrapped. That is not an oversight.' },
    { id: 'stocking_filler', grade: 'C', name: 'STOCKING FILLER',
      line: 'Not a gift. It fills where a gift would be.' },
    { id: 'provisional', grade: 'B', name: 'PROVISIONAL',
      line: 'Provisional. Nobody has ever been upgraded.' },
    { id: 'sleigh_ready', grade: 'A', name: 'SLEIGH-READY',
      line: 'Cleared for departure. The reindeer know.' },
    { id: 'rudolph', grade: 'S', name: 'RUDOLPH',
      line: 'You are the nose. The operation is behind you.' },
  ],

  // All 24 Evidence, across the game (DESIGN.md line 54). This replaces whatever
  // the grade earned, wherever it is shown. It is not a letter grade, so it has no
  // `grade`. DESIGN.md also owes it a bonus Elfcom call; that is not this data.
  checkedThrice: {
    name: 'CHECKED THRICE',
    line: 'Twice is the standard. You went back again.',
  },

};

// engine.js reads only .title and .lines on a card, so fill .lines from the
// option that `pick` points at. Change `pick`; nothing else needs touching.
for (const card of Object.values(Dialogue.artifacts)) card.lines = card.options[card.pick];
