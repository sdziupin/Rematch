import { isCoachWorkoutId } from '../domain/coach';

/** Who you are up against. One card per workout, by slug; the drawings live in src/monsters. */
export interface MonsterCard {
  /** What it is, in a few words. */
  species: string;
  /** What it says before the fight. */
  taunt: string;
  /** How to beat it: one practical hint about pace or form. */
  tip: string;
}

const card = (species: string, taunt: string, tip: string): MonsterCard => ({ species, taunt, tip });

export const MONSTER_CARDS: Record<string, MonsterCard> = {
  // Clouds, storms and other weather
  tempest: card('Thundercloud with anger issues', "I've been holding this in all week.", 'The burpees decide it. Pick a speed at which you could still say hello, and go straight from squats to push-ups.'),
  ember: card('Small flame, huge ego', "I'm not small. I'm concentrated.", 'Squeeze your legs in the plank and keep breathing. The lunges go by faster if you never look at the clock.'),
  riptide: card('Wave with opinions', 'Everybody comes in. Not everybody comes out.', 'The numbers only get smaller. Cruise through the jacks and keep your push for the last 30 reps.'),
  avalanche: card('Snowball with a grudge', 'I started small too.', 'Your legs will ask for a break in round three. Give them five breaths, not a minute, or it only gets bigger.'),
  summit: card('Passive-aggressive mountain', "No, no, take your time. I'll just stand here. Being tall.", 'The squats never change, so breathe there. Split the burpees in halves from round seven, before you need to.'),
  drift: card('Ghost in a bedsheet', 'Boo. That was your warm-up.', "Light feet, loose shoulders. If you can hear yourself land, you're working too hard."),
  flare: card('Overheated sun', "I'm not angry. This is just my temperature.", 'Shake out your wrists between moves, and split the dips in two before your arms ask you to.'),
  cascade: card('Overflowing slime', "I'd stop if I could. I can't. Look at me.", 'Slow and tidy on the single-leg hinges, then let it run downhill. There are only six jumps.'),
  gale: card('Pocket tornado', 'I can do this for twenty minutes. Can you? Be honest.', 'Find a lap you could do while chatting and repeat it. Whoever wins the first five minutes loses the last ten.'),
  frost: card('Cold-hearted icicle', 'Chill out. I insist.', 'Never hold your breath in the plank. If your lower back lifts during leg raises, bend your knees.'),
  surge: card('Overcharged battery', "I'm at 100 percent. You're at what, twelve?", 'Eight out of ten in the first lap. The rests only work if you really rest in them.'),
  horizon: card('Sunset with an attitude', "The further you walk, the further I am. It's called physics.", "Reach long in every inchworm, it's the only stretch you get. Then lunge like you have all evening."),
  eclipse: card('Moon in a mood', "I covered the whole sun once. You're not a problem.", 'All push-ups, all the time. Sets of eight, and two reps left in your arms until round four.'),
  nova: card('Star about to blow', 'I could go off any second. Or in a billion years.', 'Short rounds, big jumps. Take your breath before the broad jumps, not after them.'),
  squall: card('Seagull after your chips', 'Are you going to finish that minute?', 'Twelve reps, then a real rest. Stay that calm for ten minutes and it flies off.'),
  thunder: card('Thunder chicken', "BAWK. (That means I'm coming.)", 'Land softly, breathe at the top of every push-up, and make the six tuck jumps six good ones.'),
  monsoon: card('Frog who loves this weather', 'Lovely day. For me.', "Swings are for power, burpees are for patience. Don't mix them up."),
  cyclone: card('Spinning top without brakes', "I'd love to stop. I was never shown how.", 'Put the bell where the push-ups end. Walking to it is the slowest exercise in here.'),
  meteor: card('Meteor with bad aim', 'I was going for the ocean. Hi.', 'Breathe at the top of every rep, and put the weight down as soon as the set is done.'),
  aurora: card('Disco jellyfish', 'No brain, great lighting.', 'Stare at one spot on the floor in the single-leg hinges. In the side plank take your time to turn over: the clock waits.'),
  ebb: card('Jellyfish who is fine', 'No bones, no problems.', 'Sink a little deeper on every breath out. If you catch yourself holding your breath, back off a bit.'),
  zephyr: card('Escaped balloon', "Nobody's holding my string.", "Long, easy side lunges. This is the one for days when you didn't feel like anything."),
  tide: card('Whale on a schedule', 'I arrive every minute. On the minute.', "Finish each set with fifteen seconds to spare. If you can't, drop two reps before it takes ten."),
  torrent: card('River crocodile', 'I skipped breakfast for you.', 'Small sets, lots of laps. Come off the bar with one rep still in your arms.'),
  undertow: card('Ball of rubber bands', 'The harder you pull, the closer I get.', 'The band is your rest. Use it to open your chest before the next push-ups.'),
  current: card('Electric eel', 'Shocking, I know. I say it to everyone.', "Small, quick jumps. If the rope wins, keep hopping without it. It can't tell."),
  spindrift: card('Unhinged snow bunny', "I've had three sugars and no nap.", 'Jump low and quick, and drop your shoulders every time the rope comes back.'),

  // Rocks, fire and heavy things
  quake: card('Boulder with big feet', 'Do you hear stomping? That was me being quiet.', 'Land softly, as if you were sneaking. Quiet jumps cost less, and there are a lot of them.'),
  cinder: card('Grumpy lump of coal', "I've been under pressure since the dinosaurs.", 'When the hollow hold breaks, bend your knees and keep going. A smaller shape still counts.'),
  flint: card('Caveman rock', 'Me rock. You soft.', 'Squats are the friendly ones, so go hard there. In the climbers, keep your hips down.'),
  granite: card('Gorilla made of stone', "I don't have a weak spot. I checked.", 'Four different minutes, over and over. Nothing here is a sprint, so make each rep look like the demo.'),
  cairn: card('Unstable stack of stones', 'Nobody sneeze.', 'It climbs to the middle and comes back down. Reach the top calm and the second half is a gift.'),
  pebble: card('Stone in your shoe', "You'll notice me on every single step.", 'Pick a weight that feels a bit too light. By round three it will be perfect.'),
  basalt: card('Very serious columns', "I haven't laughed since the volcano.", 'Same weight for five rounds. Leave one rep in reserve and the last round looks like the first.'),
  mesa: card('Flat-headed cowboy', "This room ain't big enough for the two of us.", 'The split squats are the duel. Change legs without a pause and the rest is a walk into the sunset.'),
  obsidian: card('One-eyed black glass', 'I see everything. Only in 2D, though.', 'Pistol squats to a chair are still pistol squats. Six rounds is long, so start as if it were ten.'),
  quarry: card('Golem on overtime', "Nobody told me it's Friday.", 'Swings go down as push-ups go up. Round five is the worst one, and after it you are over the hill.'),
  magma: card('Volcano with heartburn', "I'm not mad. I'm erupting. There's a difference.", 'The hard part is in the middle. Break the devil presses into fives before they break you.'),
  bastion: card('Castle with knees', 'My walls have stood for 900 years. My knees, less.', 'Sets of six on the push-ups from the very start. Castles fall slowly.'),
  sandbar: card('King of the sandcastle', 'The tide was my only enemy. And now you.', 'The first two moves are more than half of the job. After them it only gets shorter.'),
  beacon: card('One-eyed lighthouse', 'I have my eye on your posture.', 'Shoulders down, chin level, band slow. If it feels almost too easy, you are doing it right.'),
  anvil: card('Anvil with ambition', "People have hit me for centuries. I'm fine.", 'Choose a weight you could press twelve times in a row. By the sixth interval it weighs double.'),
  forge: card('Bull in a leather apron', "I've been hammering since five. You?", 'Lay the weights out before you start. Catch your breath in the rows, because burpees come last.'),
  kiln: card('Very hungry pizza oven', "You'll be crispy in eighteen minutes.", 'One pair of weights does everything, so choose it for the press. Never put it down mid-set.'),
  crucible: card('Cauldron of regret', 'Add one athlete. Stir until tired.', 'If your lower back starts talking, make the rock smaller. Small and tight beats big and wobbly.'),
  rust: card('Robot past its warranty', 'My left knee is from 1987.', "Two long holds and a few push-ups. Relax your face in the holds, it saves more than you'd think."),
  crag: card('Goat with no fear', "Where I stand, there's no floor.", 'Single chin-ups with a breath in between are fine. The goat also takes it one hoof at a time.'),

  // Beasts, fish, bugs and birds
  ridge: card('Backyard dinosaur', "My arms are short. What's your excuse?", 'Three quick rounds, but politely quick. Step back in the half burpees if jumping feels loud.'),
  kaiju: card('Lizard the size of a city', 'Sorry about the bridge. And the other bridge.', 'You recover in the stance at the end of each round. Sit down into it like it is a throne.'),
  mammoth: card('Freshly thawed mammoth', 'What did I miss? Who invented Mondays?', 'Three seconds down, one second still. Take the whole 75 seconds of rest: heavy things need time.'),
  apex: card('Shark with legs', "They said I'd never walk. They ran.", 'Never more than ten in a row. Four neat sets of ten beat one heroic set of forty.'),
  dune: card('Baby sandworm', "You're standing on my house.", 'Use the wall sit to get your breath back. Yes, really. Breathe out slowly and stare it down.'),
  shoal: card('Worried puffer fish', "I'm not scared. This is just my face.", 'Perfect reps at an easy speed. Finish feeling that you could have done one more round.'),
  onyx: card('Black cat with a plan', 'I crossed your path. On purpose.', 'Crab walk with your hips high, and everything after it feels easier.'),
  tiger: card('House tiger', "I'm a very big cat in a very small flat.", 'Knuckles on something soft, wrists straight. Breathe out at the top of every sit-up punch.'),
  reef: card('Crab with strict boundaries', 'This is my personal space. So is that.', 'Count breaths, not seconds. Everything else here is just the way from one breath to the next.'),
  lobster: card('Lobster on arm day', 'Do these come in a bigger size? I grew.', 'Elbows glued to your ribs in the curls, shoulders down in everything. Slow returns build the claws.'),
  echo: card('Bat that repeats itself', 'One more. One more. One more.', "Do the early minutes slowly on purpose. You'll want that air after minute nine."),
  abyss: card('Deep-sea angler', "Come closer. It's only a night light.", 'Squats fast, push-ups in small sets. The clock only bites when you stand still.'),
  lagoon: card('Thing from the paddling pool', "It's shallow, but I'm deep.", 'Ten easy minutes. Keep moving even when it is slow, and say each lap out loud.'),
  trench: card('Mole on the night shift', "I can't see you, but I can hear your abs complaining.", 'Forty seconds each. When a move falls apart, make it smaller, not faster.'),
  overhang: card('Spider above your bed', "Don't get up. I'm just hanging out.", 'Three seconds down on every negative, then step back up. The way down is the workout.'),
  keel: card('Captain Walrus', 'My ship. My deck. My tempo.', 'Slow on the way down, every time. Keep the band within reach and the breaks short.'),
  'keel-lite': card('Sailor seal, first day', 'I was told there would be fish.', "Two rounds. That's all of it. A short day still counts as a day."),
  mast: card('Parrot who took the ship', 'Walk the plank? Nobody does planks here.', 'Hinge from the hips with a long back. The bird dogs should be slower than you think they are.'),
  'mast-lite': card('Parrot, still in the egg', "I can't see you, but I'm judging.", 'Five minutes. Do it before your brain gets a vote.'),
  katana: card('Mantis with two swords', 'I sharpened them for you.', 'Explode, sink, strike. If you finish with less than ten seconds left, take one rep off every move.'),
  shogun: card('Beetle in full armour', 'It took me an hour to get dressed.', 'Keep the kicks low and tidy from the start, and there will be nothing to fix at the top.'),
  hundred: card('Centipede in a hundred shoes', 'I tied them all myself this morning.', 'Ten of each, ten times. Nobody said it has to be fast, only that it has to be a hundred.'),
  sloth: card('Sloth in no hurry', "I'll be there on... what day is it?", 'If you think you are moving slowly, halve it. Breathe out as you sink into each shape.'),
  turbo: card('Snail with a jet engine', "I'm late. I've been late since birth.", 'Eight out of ten, never ten. If you can still grin in the third lap, the speed is right.'),
  buzz: card('Mosquito at 3 a.m.', 'Bzzz. Asleep? Bzzz. How about now?', 'Quick feet, soft landings. Hold the same count in all eight and it gets bored before you do.'),
  shrimp: card('Shrimp with desk posture', "I've been sitting like this since 2019.", 'Pull your elbows toward your back pockets. You should finish taller than you started.'),
  turtle: card('Turtle who never skips a day', 'I beat a hare once. He still talks about it.', 'Two seconds out and three seconds back on the band. Nobody ever won this one by hurrying.'),
  crane: card('Crane who is showing off', 'I sleep like this, by the way.', "Stare at one point on the wall and squeeze the standing leg. The wobble isn't failing, it's the exercise."),
  kraken: card('Eight arms, no mercy', 'I could do all eight at once, you know.', "Eight is a small number, so don't stop inside a round. Rest between rounds, and rest properly."),
  hydra: card('Hydra (do not cut)', 'Go on, knock one out. See what happens.', 'The first three rounds are a warm-up. Save your legs, because round six has a bit of everything.'),
  goose: card('Extremely angry goose', 'HONK.', 'Do not run. Kick at a height you can control and stay low in the duck walk. It respects commitment.'),
  peacock: card('Peacock, obviously', "Go on, take a picture. I'll wait.", 'Count your curls in the first interval and defend that number. Elbows still, chest proud.'),
  ledge: card('Pigeon on your ledge', 'I live here now.', 'Change legs every ten on the step-ups. The push-ups come last and there are only ten, so smile.'),
  lull: card('Sheep you can count', "One. That's me. Keep going.", 'Five slow stretches. You may close your eyes in all of them.'),
  swivel: card('Owl with a flexible neck', 'I saw that. And that. And that.', "Turn slowly and stop while it's still comfortable. You are not an owl."),
  'bow-in': card('Polite penguin', 'After you. No, please. After you.', 'Loose hands, light feet. By the last interval the punches should feel easy and your shirt warm.'),
  'bow-out': card('Retired panda', 'I used to fight. Now I lie down. Professionally.', 'Work up from the hips, and let the last minute be nothing but breathing.'),
  daybreak: card('Disgustingly early bird', 'The worm was at five. You missed it.', 'Nothing to win here. Each interval should feel a little warmer than the one before.'),
  hatchling: card('Brand new year, no manual', "Hi! What are we? What's a year?", "Go gently and finish smiling. This isn't about today, it's about coming back tomorrow."),

  // Things with a grudge, food and people from the gym
  vortex: card('Washing machine on full spin', "I ate a sock once. I'd do it again.", 'Stay low between the squat thrusts and the push-ups. Standing up twice wastes a round.'),
  inferno: card('Literal dumpster fire', 'Everything is under control. Look at it.', 'Keep the jumps small and quick. You win this by surviving the last lap, not the first.'),
  fuse: card('Bomb with a short temper', "Don't rush me. DO NOT rush me.", 'Twenty seconds hard, ten seconds still. Match your first count every time and it just fizzles out.'),
  pulse: card('Heart that runs marathons', 'I never take a day off. Literally never.', 'Four minutes. When the knees get low, pump your arms and they will follow.'),
  scorch: card('Small, angry chili', "I'm only four minutes long. So is regret.", 'The one fight where holding back is a mistake. Go.'),
  pinnacle: card('Pineapple of doom', 'I do not belong on pizza. I belong on top.', 'One, two, three is free. From round six, split everything in half and rest on purpose.'),
  spar: card('Punching bag with feelings', 'That hurt. Emotionally.', 'Hands go back to your cheeks after every punch. Breathe out on each one, out loud if you dare.'),
  dojo: card('Fed-up training dummy', 'Everyone hits me. Nobody asks how I am.', 'Sit into the stance and breathe through your nose. Pull the kick back faster than it went out.'),
  ronin: card('Wandering rice ball', "I walk alone. I'm also delicious.", 'Stay low when the duck walk ends and you are already in your stance for the punches.'),
  titan: card('Mostly shoulders', 'I had to take the door off to get in.', 'Go heavy on the squats and light on the punches. The punch is won on the way back.'),
  thaw: card('Snowman running out of time', 'Is it warm in here, or is it you?', 'Get into each position, then keep moving around in it. Stillness is for later.'),
  spark: card('Little match, big plans', 'Careful. I peak early.', 'Thirty seconds each. Roll the shoulders, open the chest, and you are lit.'),
  kindling: card('Log that means well', "I'm just here to help you burn.", 'Start at walking speed. The high knees are the first place where you should breathe hard.'),
  plumb: card('Extremely upright plum', 'Slouching? In front of me?', 'Shoulders down before every move. Here, standing up straight is the entire job.'),
  still: card('Rock at peace', "I haven't moved since the ice age. Join me.", "The longest breath out wins, and nobody's counting."),
  mirage: card('Suspicious cactus', 'Free hug?', 'Slower is harder here, and better. Press your lower back down before each rep.'),
  meridian: card('Globe that never rests', "It's always leg day somewhere.", 'Pull-ups first, in one go if you can. Spend the rest of the minute breathing, not pacing around.'),
  maelstrom: card('Kettlebell with a grudge', 'You left me in that corner for two years.', 'The power is in the hips: snap, float, breathe. Put the bell down the second you finish.'),
  zenith: card('Giraffe with high standards', 'I expected more. From up here I always do.', 'Push through your heel on the step-ups, and keep the bear crawl low. It hates low.'),
  dusk: card('Yawning moon', "I'm going down. Come with me.", 'Make every breath out longer than the breath in. That is the whole trick.'),
  stratus: card('Flat cloud, flatter mood', "I don't do drama. I do drizzle. For hours.", 'Keep your hips quiet in the shoulder taps, as if somebody had put tea on your back.'),
  gargoyle: card('Gargoyle between shifts', "I've stood still for 800 years. Your turn.", 'Breathe out slowly in the holds, and count down instead of up. Shaking means it works.'),
  bouncer: card('Bouncer with a short list', 'Not in those shoes.', 'Steady, tall, polite. Do the push-ups in one set every round and it has to let you in.'),
  snooze: card('Alarm clock, always 5:59', 'Five more minutes? I also have five more.', 'Round one is slow on purpose. Get through it without thinking and the other two are already awake.'),
  couch: card('Couch with strong arms', 'Sit. Just for a second. Or a season.', "Every second left in the minute is rest you earned. Just don't sit down. That's how it wins."),
  popcorn: card('Popcorn under pressure', 'It starts with one. It always starts with one.', 'The first five minutes are a gift, so walk and breathe. Do the squats first: they are the faster half.'),
  elevator: card('Elevator stuck between floors', 'Going up? So is your heart rate.', 'Go up without hurrying. On floor seven take two big breaths, then ride it all the way down.'),
  noodle: card('Noodle without a core', "I have no core. I'll need to borrow yours.", 'Ribs down, belly tight, and move only as far as your back stays flat.'),
  joker: card('Joker from the bottom of the deck', "Pick a card. It's push-ups.", 'Sixteen cards. Take one breath when you turn a new one over, and never read ahead.'),
  ufo: card('Visitors from leg day', 'We come in peace. We leave in eighteen minutes.', 'Do lap one at the speed of lap five. Keep the band ready: that is where the time gets lost.'),
  jackpot: card('Slot machine with a temper', 'Seven. Seven. Seven. You lose. Again?', 'Seven push-ups without stopping, every round. Let the lunges be your rest, if you dare call it that.'),
  puddle: card('Puddle with potential', 'I used to be a cloud.', 'Take the whole time on each side. Getting up too early is the only way to lose.'),
  pillow: card('Pillow that wins every morning', 'Shhh. You already lost this one at 6 a.m.', 'You never have to stand up. Move so softly that nobody next to you would wake.'),
  teapot: card('Short, stout and very strict', 'Elbows down. Pinkies up.', 'Nothing here should pull. Small circles, long neck, and the kettle decides when you are done.'),
  toaster: card('Toaster with trust issues', "You'll jump. They always jump.", 'Lightly toasted is the goal. Get bigger with every interval, not faster.'),
  bathtub: card('Bathtub (the duck is in charge)', 'Shoes off. The duck insists.', 'Breathe out as if you were blowing bubbles. The clock waits while you turn over, so nobody has to splash.'),
  midnight: card('Disco ball at 23:59', 'Ten! Nine! Why did you stop?', 'The first four rounds are more than half of the work. After seven it falls faster than you expect.'),
  cupid: card('Overpaid cupid', 'I never miss. I just hit the wrong people.', 'Fourteen of almost everything. Keep the same speed all the way through, as if you meant it.'),
  pumpkin: card('Pumpkin with candle breath', 'Trick or squat?', 'Tiptoeing wakes up your ankles for the squats. In the statue, look at something that is not moving.'),
  gingerbread: card('Overconfident gingerbread', 'Nobody has ever caught me. Ask the milk.', 'Same lap time on every lap. There are only six push-ups, so never split them.'),
  ninja: card("Ninja (you didn't see it)", "I'm behind you. Don't look. It's dramatic.", 'On your toes, knees soft, breath quiet. Save the noise for after the last round.'),
  // The second generation of daily monsters
  'lava-lamp': card('Lava lamp from 1974', 'Everything I do, I do slowly. And upside down.', 'Let every move finish before the next one starts. If a blob would lose patience, you are going at the right speed.'),
  bonsai: card('Very patient tree', "I've been working on this leaf since March.", 'Pick one spot on the wall and look at it while you balance. Shoulders low, jaw loose, roots in the floor.'),
  inbox: card('Inbox with 4,386 unread', 'You have one new me.', 'One message at a time. Use the wall sit to calm your breathing, and save your arms for "reply all".'),
  piano: card('Grand piano, no elevator', 'Eighty-eight keys. All of them heavy.', 'One rep per key, 88 a round. Let the squats set the rhythm and keep the rows slow on the way back.'),
  parcel: card('Parcel on the run', 'Sorry we missed you. We were not sorry.', 'Nobody wins a chase in the first minute. Quick feet, soft landings, and keep a big breath for the lift.'),
  squirrel: card('Squirrel after eleven coffees', 'Did you hear that? What was that? NUTS.', 'Find a lap you can repeat and let the squirrel run ahead. It has no plan. You do.'),
  traffic: card('Traffic light with power issues', 'Green! Just kidding.', 'Green is for speed, yellow is for depth, red is for breathing. Freeze properly on red and you get everything back.'),
  umbrella: card('Umbrella with trust issues', 'I only open up to the right people.', 'Start every pull from the shoulder blades. If your hands do all the work, the band is winning.'),
  meerkat: card('Meerkat on lookout', 'Somebody is coming! Oh. It is only you.', 'Grow taller at the top of every rep, as if somebody pulled a string. Then use the rest of the minute, all of it.'),
  cobra: card('Cobra in a basket', 'Play something slow. I stand up for slow.', 'One rung at a time with a long spine. On the hinges the hips go back and the neck stays out of it.'),
  raccoon: card('Raccoon with a floor plan', 'You never saw me. You never saw the cheese.', 'The slow steps are your rest, so take them slowly and spend the energy on the kicks and the ropes.'),
  knight: card('Knight whose horse quit', 'Halt! Who goes there? Ow, my knees.', 'Reach long in the lunge and push back off the front heel. In the horse stance you are the horse. Breathe like one.'),
  kangaroo: card('Heavyweight with a pocket', 'Ding ding! The little one keeps the score.', 'Work first, then rest until the bell. If the rest drops under fifteen seconds, take two reps off and stay elegant.'),
  burger: card('Burger, double everything', 'Nobody has ever finished me with dignity.', 'One layer at a time. The two patties are the big sets, so split them before your arms make that decision.'),
  accordion: card('Accordion nobody invited', 'I know one song. It is long.', 'Slow out and slower back, with shoulders low. The set of sixteen is the chorus, and singers never hold their breath.'),
  shaker: card('Shaker from the bottom of the bag', 'Open me. I dare you.', 'For five minutes, do your scoop and then rest for real. After that, curls go first if the push-ups start to look sad.'),
  manager: card('Middle manager, weekend edition', 'Do you have a quick minute? It takes eighteen.', 'Four phases, each longer than the last, like the meetings. Stay polite until phase three, then stop being polite.'),
  cerberus: card('Three very good boys', 'Woof! Grr. (The third one is asleep.)', 'One head at a time. Use every second between the phases, because the last head has been waiting for this walk all day.'),
  wizard: card('Wizard without a spell book', 'Abra... something. Give me a second.', 'Two spells of strength, one of balance, then everything at once. Go into the last one with your breath back.'),
  pie: card('Pie that goes on forever', 'Three point one four one five... sit down, this takes a while.', 'Keep the push-ups in one piece and do the wall slides slowly. After that it is only decimals.'),
  mirror: card('Mirror with seven bad years', 'You again. Every single time.', 'You will do almost everything twice, so set a pace in the first half that you would like to meet again in the second.'),

  // On their feet: a chair, a wall and a household name
  fridge: card('Fridge that keeps count', "You've opened me four times tonight.", 'Sit down slower than you stand up. The last few centimetres before the chair are where the strength lives.'),
  jukebox: card('Jukebox with no off switch', "No requests. You'll dance to what I've got.", 'Small steps, big arms. The fourth song is always yours, so dance it as if nobody could see you.'),
  scarecrow: card('Scarecrow, employee of the month', 'Standing up straight is my whole career.', 'Grow a little taller before every move. The wall never lies, so keep your ribs and your head on it.'),
  pinata: card('Piñata, blissfully unaware', "Is this party for me? What's the stick for?", 'A good punch comes home faster than it left. March to get your breath back, and dance when something falls out.'),
  printer: card('Printer with a paper jam', "I can't print black. I'm out of magenta.", 'One page a minute, and the rest of the minute is yours. If a page runs long, take two reps off the next one.'),
  cuckoo: card('Cuckoo clock, always on time', "It's later than you think. Cuckoo!", 'A dozen is two sixes, and two sixes are easy. Take the whole rest between phases; the bird needs it more than you.'),
  sunflower: card('Sunflower that follows you around', 'I turn around once a day. No rush.', 'Lean toward the light, breathe out, come back. Nothing here should pull harder than the sun does.'),
  radiator: card('Radiator that takes its time', "I'll be warm by spring. Start without me.", 'Start embarrassingly slowly. By the last two intervals you should be looking for a window.'),
  slippers: card('Two slippers, two opinions', "We don't go outside. Neither do you.", 'Sit tall, lean slowly, breathe out long. If a stretch makes you pull a face, do half of it.'),
};

/** For workouts the athlete built: the monster is theirs too. */
const HOMEMADE: MonsterCard[] = [
  card('Homemade monster', 'You made me. Now deal with me.', 'You wrote this one, so you know where it hurts. Start slower than you planned.'),
  card('One of a kind, thankfully', "I'm built from your own ideas. Scared?", 'The first try is only a measurement. Beat that number next time.'),
  card('Escaped from your notebook', "I read your plan. It's cute.", 'Keep the first round easy, and you will learn what the workout is really like.'),
  card('Your own creation', 'Nobody else has one like me. Lucky them.', 'If the last round looks like the first, make it harder next time.'),
  card('Experiment number one', 'It worked on paper, right?', 'Write down how it felt right after. That is how the next version gets better.'),
];

/** For workouts the coach sent: somebody else made these, so nobody says "you made me". */
export const COACH_CARD: MonsterCard = card('Sent by your coach', 'Your coach sent me. Good luck.', 'Your coach put every move here for a reason. Start slower than you want to.');

const hash = (text: string) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
};

export function monsterCard(workoutId: string): MonsterCard {
  if (isCoachWorkoutId(workoutId)) return COACH_CARD;
  return MONSTER_CARDS[workoutId.replace(/^w-/, '')] ?? HOMEMADE[hash(workoutId) % HOMEMADE.length];
}

/** How it sounds when it is read out: somewhere between a mouse and a cement mixer. */
export function voiceOf(workoutId: string): { pitch: number; rate: number } {
  const n = hash(workoutId) % 9;
  return { pitch: [0.5, 1.7, 0.7, 1.45, 0.6, 1.9, 0.8, 1.6, 0.55][n], rate: [0.86, 1.12, 0.92, 1.05, 0.9, 1.16, 0.95, 1.08, 0.82][n] };
}

/** Lines that fit any monster, picked by how the fight is going. */
export const BANTER = {
  /** Between rounds, while it is still on top of things. */
  rest: [
    "Take your time. I'm not going anywhere.",
    "Drink something. I'm generous like that.",
    'You breathe very loudly, you know.',
    'Is that your resting face? Interesting.',
    'Good. Now do it again, but tired.',
    "I'd offer you a chair, but I ate it.",
    'I was told you would be scarier.',
    'Stretch, sip, stare at the wall. Classic.',
  ],
  /** Under half of its health. */
  half: [
    'Okay. That one I felt.',
    'Half of me is still fine!',
    'Hey. That was my good side.',
    'Do we have to finish? Asking for a friend.',
    "I'm not limping. This is a dance.",
    'Who taught you that? I want a word.',
  ],
  /** Nearly done for. */
  low: [
    'Wait. Wait, wait, wait.',
    "Let's call it a draw?",
    'I just remembered I have to be somewhere.',
    'We could be friends. I bake.',
    "You wouldn't hit someone with a cold, would you?",
    'Take the snacks. Take all of the snacks.',
  ],
  /** The athlete pressed pause. */
  paused: ["I'll hold this pose. No rush.", 'Doorbell? Phone? Second thoughts?', 'Pausing counts as cardio. For me.', "Fine. I'll guard your water."],
  /** Knocked out. */
  ko: [
    'Ow.',
    'Fine. Same time next month?',
    'I was about to retire anyway.',
    "Tell nobody. We'll say I slipped.",
    'Can somebody turn off the stars?',
    "I'll be back. After a nap.",
    'I let you win. (I did not.)',
    'Everything hurts. Even my shadow.',
  ],
  /** The athlete stopped early. */
  unfinished: [
    "Leaving? I'll keep your spot warm.",
    "Let's call that round one.",
    "Come back any time. I don't have hobbies.",
    'You were doing better than I hoped.',
    'Go on, rest. I will tell nobody.',
  ],
  /** The clock ran out with the monster still up. */
  capped: ['Saved by the clock. Again.', "Time! Oh, thank goodness.", 'So close. For you, I mean.', "Let's call that a draw. Please."],
  /** It has been beaten before. */
  rematch: [
    "You again. Good. I've been practising.",
    'Last time was luck. I read about luck.',
    'I watched the replay. All of it. Twice.',
    'New day, same me, better excuses.',
    'I brought a lucky pebble this time.',
  ],
  /** Somebody poked it. */
  poke: ['Hey.', 'Rude.', 'Hands off the art.', 'That tickles. Stop. Again.', 'I bite, you know. Sometimes.', 'Was that a rep? That was not a rep.', 'Do I poke you when you rest?', 'I am telling the others about this.', 'Boop yourself.', 'Careful. I am ticklish and powerful.'],
  /** Put to sleep by a cool-down or a slow flow. */
  asleep: ['Zzz...', 'Five more hours...', 'So... calm... good... night...', 'Mmm. Who turned off the gravity?'],
  /** Woken up by a warm-up. */
  awake: ["I'm up! I'm up. What are we fighting?", 'Oh, hello. Is it always this bright?', 'Good morning. I feel dangerous.', 'Right. Who is next?'],
} as const satisfies Record<string, readonly string[]>;

export type BanterKind = keyof typeof BANTER;

/** A line for the moment; the same seed always says the same thing. */
export function banter(kind: BanterKind, seed: string | number): string {
  const lines: readonly string[] = BANTER[kind];
  return lines[(typeof seed === 'number' ? Math.abs(Math.round(seed)) : hash(seed)) % lines.length];
}
