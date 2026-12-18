/* THE BORROWED RING - story draft (general storyline, first playable).
   Format: see ../SPEC.md. All `lesson` slots are intentionally null: the students fill them in.
   Choice `if` objects are AND-ed: every listed flag must equal the given value. */
var STORY = {
  title: 'The Borrowed Ring',
  start: 'n1',

  flags: {
    whistle: false,   // n1: you whistled the three falling notes
    ring: false,      // n3: you showed the ring to the child (the news runs ahead of you)
    cloak: false,     // n4: you found the tarred cloak at the old ford
    tablet: false,    // n7c: bridge fault caught -> you carry the Measurer's wax tablet
    claim: 'none',    // n10: 'measurer' | 'lost'
    witness: false,   // n13c: remedy fault caught -> the wounded man lives and can speak
    name: false,      // you have heard the name "Aru"
    orsu: false,      // n14: you let Orsu believe you are bought
    gate: false       // n18c: gate fault caught
  },

  characters: {
    you:      { name: 'You',                 sprite: 'hero' },
    child:    { name: 'Pim, a goatherd',     sprite: 'child' },
    elder:    { name: 'Hadu, bridge keeper', sprite: 'elder' },
    smith:    { name: 'Brann, the smith',    sprite: 'smith' },
    woman:    { name: 'Mira, the healer',    sprite: 'woman' },
    merchant: { name: 'Orsu, the merchant',  sprite: 'merchant' },
    knight:   { name: 'The rider',           sprite: 'knight' },
    stranger: { name: 'The tall man',        sprite: 'stranger' }
  },

  areas: {
    pond: {
      name: 'The Mirror Pond', terrain: 'meadow', seed: 7, mood: 'day',
      w: 64, h: 44, spawn: { x: 20, y: 24 },
      markers: {
        horse: { x: 44, y: 20, sprite: 'horse',    label: 'A saddled horse' },
        child: { x: 50, y: 10, sprite: 'child',    label: 'A small figure on the rise' },
        post:  { x: 58, y: 8,  sprite: 'signpost', label: "To Hadu's Crossing" }
      }
    },
    river: {
      name: "Hadu's Crossing", terrain: 'river', seed: 23, mood: 'dusk',
      w: 64, h: 44, spawn: { x: 6, y: 22 },
      markers: {
        elder:    { x: 22, y: 18, sprite: 'elder',    label: 'The bridge keeper' },
        bridge:   { x: 30, y: 20, sprite: 'bridge',   label: 'The rope bridge' },
        boat:     { x: 26, y: 34, sprite: 'boat',     label: 'The old ford' },
        campfire: { x: 50, y: 24, sprite: 'campfire', label: 'A fire on the far bank' }
      }
    },
    village: {
      name: 'Tellmar', terrain: 'village', seed: 41, mood: 'night',
      w: 64, h: 44, spawn: { x: 5, y: 24 },
      markers: {
        gate:     { x: 8,  y: 17, sprite: 'gate',     label: 'Village gate' },
        smith:    { x: 14, y: 22, sprite: 'smith',    label: 'A man with a hammer' },
        well:     { x: 30, y: 20, sprite: 'well',     label: 'The well' },
        healer:   { x: 36, y: 12, sprite: 'woman',    label: "The healer's hut" },
        merchant: { x: 44, y: 28, sprite: 'merchant', label: 'A lamp by a cart' },
        cart:     { x: 47, y: 29, sprite: 'cart',     label: "Orsu's cart" },
        road:     { x: 58, y: 18, sprite: 'signpost', label: 'The road to the pass' }
      }
    },
    stones: {
      name: 'The Measuring Stones', terrain: 'ruins', seed: 58, mood: 'dusk',
      w: 64, h: 44, spawn: { x: 6, y: 36 },
      markers: {
        cart:   { x: 14, y: 34, sprite: 'cart',   label: 'The salt caravan' },
        rider:  { x: 26, y: 24, sprite: 'knight', label: 'The rider with no lantern' },
        gate:   { x: 30, y: 20, sprite: 'gate',   label: 'The pass gate' },
        shrine: { x: 50, y: 10, sprite: 'shrine', label: 'The seal-stone' }
      }
    }
  },

  nodes: {

    /* ---------- AREA 1: THE MIRROR POND (on foot) ---------- */

    n1: {
      area: 'pond', marker: null, speaker: null, mounted: false,
      lines: [
        'Cold water at your lips. You are lying half in a pond, and your own name is not where you left it.',
        'The face on the water looks up like a stranger waiting to be introduced.',
        'A bronze ring hangs on a cord at your neck, far too large for any of your fingers. Your left sleeve is burned black.',
        'Across the pond, a saddled horse is watching you.'
      ],
      choices: [
        { label: 'Whistle. Your lips seem to know three falling notes.', next: 'n2', set: { whistle: true } },
        { label: 'Walk slowly round the water toward the horse', next: 'n2', set: { whistle: false } }
      ],
      lesson: null
    },

    n2: {
      area: 'pond', marker: 'horse', speaker: null, mounted: false, gain: 'horse',   // the horse follows from here on
      lines: [
        'The horse lets you take the rein, then leans away from your hand. It knows something about you that you do not.',
        'The saddle is fine red leather, stamped with the same mark as the ring. The stirrups hang too long for your legs.',
        'It will carry the saddle. It will not yet carry you. It follows instead, a few paces behind.'
      ],
      choices: [
        { label: 'Go toward the small figure on the rise', next: 'n3' }
      ],
      lesson: null
    },

    n3: {
      area: 'pond', marker: 'child', speaker: 'child', mounted: false,
      lines: [
        'I saw you come down the stream in the night. Two went into the water up at the crossing. Only you came out here.',
        "Is that the Measurer's ring? Nothing can cross anything till the Measurer says it's sound. Everybody's waiting."
      ],
      choices: [
        { label: "Hold up the ring. 'Then run and tell them the Measurer is coming.'", next: 'n5', set: { ring: true } },
        { label: "Tuck the ring inside your shirt. 'Tell them nothing. Which way is the crossing?'", next: 'n5', set: { ring: false } }
      ],
      lesson: null
    },

    /* ---------- AREA 2: HADU'S CROSSING (on foot, then the horse lets you ride) ---------- */

    n5: {
      area: 'river', marker: 'elder', speaker: 'elder', mounted: false,
      lines: [
        'New ropes, new planks. Orsu the merchant paid for every strand, and the salt caravan crosses at the new moon.',
        'My rule is plain: she holds any load up to three hundred kilos, wet or dry.',
        'Something went through her last night all the same, in the rain. I only heard it. Planks washed up at the old ford.'
      ],
      choices: [
        { label: 'Test his rule before anyone else walks on it', next: 'n6' },
        { label: 'Climb down to the old ford first and see what washed up', next: 'n4' }
      ],
      lesson: null
    },

    n4: {
      area: 'river', marker: 'boat', speaker: null, mounted: false,
      lines: [
        'A plank turns in the eddy, one end snapped clean. The rope still knotted to it is swollen and black with rain.',
        'Caught on the ferry pole: a plain wool cloak, tar on the hem. You put it on without thinking.',
        'It fits your shoulders exactly. The fine saddle did not.'
      ],
      choices: [
        { label: 'Keep the cloak. Climb back up and test the bridge', next: 'n6', set: { cloak: true } }
      ],
      lesson: null
    },

    n6: {
      area: 'river', marker: 'bridge', speaker: 'elder', mounted: false,
      lines: [
        'Pile stones, pour water, do whatever your kind does. But say first what you expect. Then we both watch.'
      ],
      choices: [],
      test: 'bridge',
      lesson: null
    },

    n7c: {
      area: 'river', marker: null, speaker: null, mounted: false, bridge: 'closed',   // roped off from here on
      lines: [
        "'Dry, she's a rock. Soaked and loaded, she lets go.' Hadu breathes out. 'So that is what took the two of them.'",
        "He pulls a saddlebag from under his bench. 'Fished this out at dawn. Yours, if that ring is.'",
        "Inside, a wax tablet: columns of counts in a narrow hand. The last line reads, 'Gate: count again at forty.'",
        "'Odd thing,' Hadu says. 'Someone was piling stones on her yesterday, before the rain. That one had your voice.'"
      ],
      choices: [
        { label: 'Take the tablet and cross by the ford', next: 'n8', set: { tablet: true } }
      ],
      lesson: null
    },

    n7m: {
      area: 'river', marker: null, speaker: null, mounted: false, bridge: 'broken',   // gone from here on
      lines: [
        'Every case you tried held. You lead the horse onto the planks. Spray has soaked the ropes black.',
        'A sound like a bowstring. The far side tilts, and the river takes the saddlebag off the horse before Hadu hauls you both back.',
        "'That's twice,' the old man says, white-faced. 'That's twice she has done that to you.'"
      ],
      choices: [
        { label: 'Cross by the ford, soaked, with nothing left but the ring', next: 'n8', set: { tablet: false } }
      ],
      lesson: null
    },

    n8: {
      area: 'river', marker: 'campfire', speaker: null, mounted: true,
      lines: [
        "You cross the ford in the saddle; the horse allows it now. Someone's old fire still smokes by the road.",
        "The rein snapped in the river. Your hands splice it without asking you: a rope-maker's splice, ugly and strong.",
        "Across the water a rider with no lantern has stopped. 'You swim well for a dead man,' he calls.",
        "'Orsu wants that ring pressed on his bridge and his gate by the new moon. Press it and be rich. Or be found out.'"
      ],
      choices: [
        { label: 'Ride for the village lights. Found out as what?', next: 'n10' }
      ],
      lesson: null
    },

    /* ---------- AREA 3: TELLMAR (night) ---------- */

    n10: {
      area: 'village', marker: 'smith', speaker: 'smith', mounted: true,
      lines: [
        "Late to be riding. And that is the Measurer's horse under you.",
        'Whole village has sat up three nights waiting for the Measurer. So. Who am I opening the road for?'
      ],
      choices: [
        { label: "The child's news got here before you. Hold up the ring. 'The Measurer.'", next: 'n11', set: { claim: 'measurer' }, if: { ring: true } },
        { label: "Hold up the ring. 'The Measurer.'", next: 'n11', set: { claim: 'measurer' }, if: { ring: false } },
        { label: "'I woke by a pond with no name. The horse found me, not the other way round.'", next: 'n11', set: { claim: 'lost' }, if: { ring: false } }
      ],
      lesson: null
    },

    n11: {
      area: 'village', marker: 'healer', speaker: null, mounted: false,
      lines: [
        "Mira the healer does not look at the ring. She looks at your burned sleeve. 'Come. He is asking for water again.'",
        'In her hut lies a tall man pulled from the reeds at dawn, burning with fever. Long legs. Soft, inky hands.',
        'No ring on any finger. Only a pale band of skin where one sat for years.',
        "'My rule for the fever draught: safe for anyone of forty kilos or more, from two drops to six. He is big. He gets six.'"
      ],
      choices: [
        { label: "'Before he drinks it, let me test that rule.'", next: 'n12' }
      ],
      lesson: null
    },

    n12: {
      area: 'village', marker: null, speaker: 'woman', mounted: false,
      lines: [
        'Reed-paper blackens when a dose would harm a body of the weight you name. Say what you expect. Then we look.'
      ],
      choices: [],
      test: 'remedy',
      lesson: null
    },

    n13c: {
      area: 'village', marker: null, speaker: null, mounted: false,
      lines: [
        "At six drops the reed-paper goes black. Mira stares. 'My mother's rhyme said stop before six. I have said up to six for years.'",
        'She gives him five. By midnight the fever breaks. His eyes open and find the ring at your neck.',
        "'Aru,' he whispers, almost smiling. 'You kept it dry.' Then he sleeps, properly this time."
      ],
      choices: [
        { label: 'Step outside, saying the name under your breath: Aru', next: 'n14m', set: { witness: true, name: true }, if: { claim: 'measurer' } },
        { label: 'Step outside, saying the name under your breath: Aru', next: 'n14l', set: { witness: true, name: true }, if: { claim: 'lost' } }
      ],
      lesson: null
    },

    n13m: {
      area: 'village', marker: null, speaker: null, mounted: false,
      lines: [
        'Every strip you tried stays white. Mira counts six drops between his lips.',
        "By midnight his breathing is slow and far away. 'He should have woken,' she says. 'He will not, before the new moon.'",
        'Whatever he knew about that pale band of skin, and about you, has gone down with him.'
      ],
      choices: [
        { label: 'Step outside into the dark', next: 'n14m', set: { witness: false }, if: { claim: 'measurer' } },
        { label: 'Step outside into the dark', next: 'n14l', set: { witness: false }, if: { claim: 'lost' } }
      ],
      lesson: null
    },

    n14m: {
      area: 'village', marker: 'merchant', speaker: 'merchant', mounted: false,
      lines: [
        'Measurer. An honour. Forgive me, I am staring at your hands. Such rope scars, for a keeper of tablets.',
        'My bridge is sound. My gate is sound. Press the ring on both at the Measuring Stones tomorrow, and this purse rides home with you.',
        'We both know what that ring is worth on that neck. So let us both be generous.'
      ],
      choices: [
        { label: 'Take the purse', next: 'n15', set: { orsu: true } },
        { label: "'I will count the gate first.'", next: 'n15', set: { orsu: false } }
      ],
      lesson: null
    },

    n14l: {
      area: 'village', marker: 'merchant', speaker: 'merchant', mounted: false,
      lines: [
        'Lost? You? Aru, my own rope-maker, lost! You spun every strand of that bridge with those hands.',
        'The Measurer meant to fail it. You rode out with him that night. Now he lies in the reeds and you wear his ring.',
        'People will draw a line between those two things. Press the ring on my gate tomorrow, and I never saw you.'
      ],
      choices: [
        { label: 'Nod. Let him believe you are bought.', next: 'n15', set: { orsu: true, name: true } },
        { label: "'Then say all of that at the Stones, in front of everyone.'", next: 'n15', set: { orsu: false, name: true } }
      ],
      lesson: null
    },

    n15: {
      area: 'village', marker: 'smith', speaker: 'smith', mounted: true,
      lines: [
        'I cast the wheel for the pass gate. Orsu had one tooth recut afterward. Just the one.',
        "Bright bronze among green, somewhere near the middle of the chain's travel. I never liked it.",
        "That is the caravan's dust on the plain already. Ride."
      ],
      choices: [
        { label: 'Ride for the pass', next: 'n16' }
      ],
      lesson: null
    },

    /* ---------- AREA 4: THE MEASURING STONES (on horseback, dusk) ---------- */

    n16: {
      area: 'stones', marker: 'rider', speaker: 'knight', mounted: true,
      lines: [
        "Orsu's rule: any counterweight from twenty stones to sixty, and the gate stays up. Each cart hangs its own basket on the chain.",
        'The first salt cart goes under at dusk. Seal the gate before then, and we are friends.'
      ],
      choices: [
        { label: 'Dismount and test the gate', next: 'n17' },
        { label: "Test the gate with the tablet open at its last line: 'count again at forty'", next: 'n17', if: { tablet: true } }
      ],
      lesson: null
    },

    n17: {
      area: 'stones', marker: 'gate', speaker: null, mounted: false,
      lines: [
        'You load the counterweight basket stone by stone. Say what you expect. Then let the chain run.'
      ],
      choices: [],
      test: 'gate',
      lesson: null
    },

    n18c: {
      area: 'stones', marker: null, speaker: null, mounted: false,
      lines: [
        "At the middle of the chain's travel the bright tooth slips. The gate drops like an axe onto the empty road.",
        'Someone filed that tooth so the gate would pass a quick count at twenty and at sixty, and nowhere between.',
        'Orsu arrives at a run. The whole caravan is watching your hands, and the ring.'
      ],
      choices: [
        { label: 'Walk to the seal-stone', next: 'n19', set: { gate: true } }
      ],
      lesson: null
    },

    n18m: {
      area: 'stones', marker: null, speaker: null, mounted: false,
      lines: [
        'The gate stays up for every count you try. The rider nods and sheathes his sword.',
        'Below, the first salt cart starts up the slope. Its basket is loaded to the middle mark of the chain.',
        'You have until it reaches the arch to decide what the ring will say.'
      ],
      choices: [
        { label: 'Walk to the seal-stone', next: 'n19', set: { gate: false } }
      ],
      lesson: null
    },

    n19: {
      area: 'stones', marker: 'shrine', speaker: null, mounted: false,
      lines: [
        "The seal-stone is a bowl of rainwater with a ring-shaped socket at its centre. Your face floats in it, still a stranger's.",
        "Press the ring here and the works are sound by the King's word. Whose hand presses it is the only question left."
      ],
      choices: [
        { label: 'Wait. Two people are carrying a third up the path.', next: 'e_count', if: { gate: true, witness: true } },
        { label: "Set the ring down unpressed. 'My name is Aru. I spun the bridge ropes. Here is what I found.'", next: 'e_aru', if: { gate: true, name: true } },
        { label: 'The cloak fits; the ring never did. Set the ring down and speak as whoever wore the cloak.', next: 'e_aru', if: { gate: true, name: false, cloak: true } },
        { label: 'Whistle the three falling notes across the caravan, and see who answers', next: 'e_aru', if: { gate: true, name: false, cloak: false, whistle: true } },
        { label: "Close your fist on the ring. 'The Measurer fails this gate. And the bridge.'", next: 'e_veshan', if: { gate: true, claim: 'measurer', witness: false } },
        { label: "Press the ring, for Orsu's purse", next: 'e_orsu', if: { orsu: true } },
        { label: 'Press the ring. Every count you made stayed up.', next: 'e_false', if: { gate: false } },
        { label: 'Drop the ring into the rainwater and ride away from every name', next: 'e_nameless' }
      ],
      lesson: null
    },

    /* ---------- ENDINGS ---------- */

    e_count: {
      area: 'stones', marker: null, speaker: null, mounted: false,
      lines: [
        'Mira and Brann carry the tall man up between them. He looks at the fallen gate, then at you, and laughs until it hurts him.',
        "'Aru brought me a frayed strand and said: fail my bridge. I rode onto it in the rain. Aru's torch arm came in after me.'",
        "He closes your fingers round the ring. 'It never fit me well either. It fits whoever finishes the count.'",
        "In the rainwater the stranger's face is gone. It is only yours."
      ],
      choices: [],
      ending: { title: 'The Count Is Finished', identity: "Aru the rope-maker, named the King's Measurer by the man whose ring you carried" },
      lesson: null
    },

    e_aru: {
      area: 'stones', marker: null, speaker: null, mounted: false,
      lines: [
        "The ring rings once on the stone. The caravan's rope-hands know you before you finish: Aru, who spun Hadu's bridge.",
        'Aru, who found the cheap strands swelling in the wet, and rode to the Measurer to have that bridge failed.',
        'You leave the ring for whoever has the right to it and turn the horse downhill. There is a bridge to spin again, properly.'
      ],
      choices: [],
      ending: { title: 'Aru of the Rope-Walk', identity: 'Aru, the rope-maker who asked for the bridge to be failed. Not the Measurer, and never was' },
      lesson: null
    },

    e_veshan: {
      area: 'stones', marker: null, speaker: null, mounted: false,
      lines: [
        "'The Measurer fails this gate, and the bridge.' Nobody argues with the ring. Orsu's rider is already gone.",
        "They cheer a name that is not yours. The tall man in Mira's hut does not wake to correct them.",
        'You ride on to the next work, and the next. The ring stays on its cord. It will never fit a finger.'
      ],
      choices: [],
      ending: { title: 'A Name Worn Loose', identity: "Veshan the Measurer, by everyone's word except your own" },
      lesson: null
    },

    e_orsu: {
      area: 'stones', marker: null, speaker: null, mounted: false,
      lines: [
        'The wax takes the mark. The purse is heavier than the ring ever was.',
        'Somewhere ahead, a counterweight will sit at the middle of the chain on a wet night. You will hear of it wherever you are.',
        'You know exactly who you are now. You pressed it yourself.'
      ],
      choices: [],
      ending: { title: "Orsu's Seal", identity: "Orsu's creature: a hired hand under a borrowed ring" },
      lesson: null
    },

    e_false: {
      area: 'stones', marker: null, speaker: null, mounted: false,
      lines: [
        "You press the ring. Sound, by the King's word. The first salt cart rolls under the arch, its basket at the middle mark.",
        "The gate drops like an axe. The driver jumps clear. The cart, the salt and the seal's good name do not.",
        "'That is no Measurer,' someone shouts. They are right, and you still cannot tell them who it is instead."
      ],
      choices: [],
      ending: { title: 'The False Measurer', identity: 'An impostor with a borrowed ring, hunted on a borrowed horse' },
      lesson: null
    },

    e_nameless: {
      area: 'stones', marker: null, speaker: null, mounted: true,
      lines: [
        'The ring sinks through your reflection and breaks it into circles.',
        'Behind you they go on arguing about a gate, a bridge, a Measurer. None of those words pulls at you.',
        'You whistle three falling notes. The horse comes. Whoever you are next, you will have chosen it.'
      ],
      choices: [],
      ending: { title: 'Three Falling Notes', identity: 'No one yet: a rider who left every offered name in the water' },
      lesson: null
    }
  },

  tests: {

    /* Combination fault: the rule says "wet or dry", but wet ropes under a heavy load let go. */
    bridge: {
      object: 'Rope bridge',
      promise: "Hadu's rule: the bridge holds any load up to 300 kg, wet or dry.",
      params: [
        { id: 'load', label: 'Load on the planks', min: 50, max: 400, step: 50, unit: 'kg' },
        { id: 'wet',  label: 'Ropes soaked (0 = dry, 1 = wet)', min: 0, max: 1, step: 1, unit: '' }
      ],
      rule:   { p: 'load', op: '<=', v: 300 },
      actual: { all: [
        { p: 'load', op: '<=', v: 300 },
        { any: [ { p: 'wet', op: '==', v: 0 }, { p: 'load', op: '<', v: 250 } ] }
      ] },
      maxCases: 4,
      outcomeWords: ['holds', 'breaks'],
      onCaught: 'n7c',
      onMissed: 'n7m',
      hintAfter: "Hadu said 'wet or dry' as if it made no difference. It rained last night, and the rope at the ford was swollen black.",
      lesson: null
    },

    /* Boundary fault: the upper edge of the dose range is one drop too high. */
    remedy: {
      object: 'Fever draught',
      promise: "Mira's rule: the draught is safe for anyone of 40 kg or more, at 2 to 6 drops.",
      params: [
        { id: 'weight', label: 'Body weight', min: 30, max: 90, step: 10, unit: 'kg' },
        { id: 'drops',  label: 'Dose', min: 1, max: 8, step: 1, unit: 'drops' }
      ],
      rule:   { all: [ { p: 'weight', op: '>=', v: 40 }, { p: 'drops', op: '>=', v: 2 }, { p: 'drops', op: '<=', v: 6 } ] },
      actual: { all: [ { p: 'weight', op: '>=', v: 40 }, { p: 'drops', op: '>=', v: 2 }, { p: 'drops', op: '<=', v: 5 } ] },
      maxCases: 4,
      outcomeWords: ['safe', 'harmful'],
      onCaught: 'n13c',
      onMissed: 'n13m',
      hintAfter: 'A rule with two ends has edges. Mira means to give him exactly six. Did any of your cases stand exactly on an edge?',
      lesson: null
    },

    /* Hole in the middle: both ends of the range pass, a narrow band between them does not. */
    gate: {
      object: 'Pass gate',
      promise: "Orsu's rule: with any counterweight from 20 to 60 stones, the gate stays up.",
      params: [
        { id: 'stones', label: 'Counterweight in the basket', min: 10, max: 70, step: 5, unit: 'stones' }
      ],
      rule:   { all: [ { p: 'stones', op: '>=', v: 20 }, { p: 'stones', op: '<=', v: 60 } ] },
      actual: { all: [
        { p: 'stones', op: '>=', v: 20 }, { p: 'stones', op: '<=', v: 60 },
        { not: { all: [ { p: 'stones', op: '>=', v: 40 }, { p: 'stones', op: '<=', v: 45 } ] } }
      ] },
      maxCases: 4,
      outcomeWords: ['stays up', 'drops'],
      onCaught: 'n18c',
      onMissed: 'n18m',
      hintAfter: "Twenty and sixty are where anyone would look. Brann spoke of one bright tooth near the middle of the chain's travel.",
      lesson: null
    }
  }
};

if (typeof module !== 'undefined') module.exports = STORY;
