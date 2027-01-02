// @lat: [[lat.md/interface#Interface#Commanders on the radio]]
import { Team } from './types';
import type { Voice } from './services/voice';

// The computer's commanders as people: what they say over the radio and when.
// Pure data-in/data-out and presentation only. The engine reports what happened
// as cues (GameState.cues); nothing in the sim reads anything from here. How a
// commander FIGHTS is CPU_PERSONALITY in GameCanvas.

export type CommanderId = 'balanced' | 'ivan' | 'anna' | 'kenji' | 'frederick';

export type CueKey = 'open' | 'counter' | 'match' | 'nuke' | 'train' | 'derail' | 'streak' | 'ace' | 'flag' | 'banner' | 'double' | 'nature' | 'boss' | 'bossdown' | 'assault' | 'repelled';
/** Something worth a remark. `team` is the side that did it. */
export interface Cue { id: number; key: CueKey; team?: Team }

// How much a cue matters. A line is cut off only by a weightier one.
const WEIGHT: Record<CueKey, number> = { open: 3, counter: 3, match: 4, nuke: 4, train: 1, derail: 2, streak: 2, ace: 1, flag: 1, banner: 2, double: 2, nature: 2, boss: 3, bossdown: 3, assault: 3, repelled: 2 };
export const LINE_MS = 6000;
// Sim ms of silence owed since the last line began, by weight
const QUIET_MS = [0, 26000, 14000, LINE_MS, 0];

type Moment = 'open' | 'train' | 'double' | 'nature' | 'assault' | 'repelled' | `${'counter' | 'match' | 'nuke' | 'derail' | 'streak' | 'ace' | 'flag' | 'banner' | 'boss' | 'bossdown'}${'Mine' | 'Yours'}` | 'won' | 'lost';
export type Mood = 'calm' | 'glad' | 'angry';
const MOOD: Record<Moment, Mood> = {
  open: 'calm', train: 'calm', double: 'calm', nature: 'angry', assault: 'glad', repelled: 'angry', // his own, always
  counterMine: 'angry', counterYours: 'calm', matchMine: 'glad', matchYours: 'angry', nukeMine: 'glad', nukeYours: 'angry',
  derailMine: 'glad', derailYours: 'angry', streakMine: 'glad', streakYours: 'angry', aceMine: 'glad', aceYours: 'angry',
  bossMine: 'glad', bossYours: 'angry', bossdownMine: 'glad', bossdownYours: 'angry',
  flagMine: 'glad', flagYours: 'calm', bannerMine: 'glad', bannerYours: 'angry', won: 'glad', lost: 'angry',
};

export const COMMANDERS: Record<CommanderId, { name: string; title: string; voice: Voice; lines: Record<Moment, string[]> }> = {
  balanced: {
    name: 'The General Staff', title: 'By the book', voice: { pitch: 142, pace: 1.08, sway: 0.05, rough: 0.05, breath: 0, tract: 1.04 }, // reads it out
    lines: {
      open: ['Gentlemen, page one of the manual. Begin.', 'This battle has been scheduled. Kindly lose on time.', 'We have a plan for you. It is in a binder.'],
      train: ['The 14:05 is on time. Everyone be civil about it.', 'Gold on the rails. Form 27-B, then robbery.'],
      nature: ['Force majeure. Page 212: take cover.', 'Nobody signed for this. Nobody.'],
      double: ['Points now count for more. Accounting has been told.'],
      assault: ['Item four: the attack. Everyone to the assembly point.', 'Form up, two lines, no pushing. Then: pushing.'],
      repelled: ['The attack is postponed. For lack of attackers.'],
      counterMine: ['Reserves, please. All of them. In triplicate.', 'Appendix C: hit back.'],
      counterYours: ['That was not in the briefing.', 'Reserves? How irregular of you.'],
      matchMine: ['The victory speech is typed. Two copies.', 'Nearly done. Someone sharpen the medals.'],
      matchYours: ['Hold the line! That is an order, with a stamp on it!', 'This would look very bad in the report.'],
      nukeMine: ['Last page of the manual. I had hoped to skip it.'],
      nukeYours: ['Everybody under a desk. A regulation desk.'],
      derailMine: ['The train is cancelled. We apologise to passengers.'],
      derailYours: ['You broke the timetable. There will be a letter.'],
      streakMine: ['Satisfactory. Carry on being satisfactory.', 'The chart is going up. I like this chart.'],
      streakYours: ['The chart is upside down. Tell me it is upside down.', 'We will describe this as a learning day.'],
      aceMine: ['Give that one a medal. Sign here.'],
      aceYours: ['Who is that? Find out who that is.'],
      bossMine: ['Page 340. I never thought we would open page 340.', 'It took nine committees to build that. Mind the paint.'],
      bossYours: ['That is not on the list of permitted vehicles.', 'Is there a form for this? There must be a form.'],
      bossdownMine: ['Oh, well filled in. Very well filled in.'],
      bossdownYours: ['Nine committees. Nine.'],
      flagMine: ['The middle is ours, as planned.'],
      flagYours: ['You may borrow the flag. Return it.'],
      bannerMine: ['We have your flag. You will get a receipt.'],
      bannerYours: ['That flag is signed for. Bring it back!'],
      won: ['As planned. File it under W.', 'A textbook win. We wrote the textbook.'],
      lost: ['The manual will be revised.', 'We were not beaten. We were out of forms.'],
    },
  },
  ivan: {
    name: 'Ironclad Ivan', title: 'Armor first', voice: { pitch: 78, pace: 0.88, sway: 0.13, rough: 1, breath: 0.1, tract: 0.84 }, // idles like a diesel
    lines: {
      open: ['I brought tanks. What did you bring?', 'Hear that rumble? It is not the weather.', 'Good ground here. Soft. It will show the tracks.'],
      train: ['Ha! A train! Almost as good as a tank.', 'My men will walk to the gold. My tanks will watch.'],
      nature: ['I have parked in worse.', 'Nature is only another army. A bigger one.'],
      double: ['Now it counts double. Now I drive faster.'],
      assault: ['Everybody behind me. We go together!', 'Knock, knock. All of us.'],
      repelled: ['Hm. That was most of my fists.'],
      counterMine: ['Enough. Every engine, now!', 'You pushed me. I weigh forty tons. Watch.'],
      counterYours: ['So you do have teeth. Good!', 'Come, come! I was getting bored.'],
      matchMine: ['One more push and we park in your kitchen.', 'I can smell your headquarters. Someone made soup.'],
      matchYours: ['Nobody gets past this hull. Nobody!', 'Reverse gear? I had it removed.'],
      nukeMine: ['Close the hatches. This one is loud.'],
      nukeYours: ['Hatches shut! Heads down!'],
      derailMine: ['It would not move over. So.'],
      derailYours: ['You broke a beautiful machine. I take this personally.'],
      streakMine: ['Crunch, crunch, crunch.', 'You keep sending them. I keep driving.'],
      streakYours: ['Those were good engines!', 'My mechanics are crying. I am not. It is oil.'],
      aceMine: ['That crew drinks for free tonight.'],
      aceYours: ['That one can shoot. I want that one on my side.'],
      bossMine: ['Look at it. Look at it and weep.', 'I have waited all winter for this one.'],
      bossYours: ['Now that is a machine. I almost do not want to shoot it.'],
      bossdownMine: ['Big. It made a good noise.'],
      bossdownYours: ['My beautiful one! You will pay for every rivet.'],
      flagMine: ['I parked on the flag. It is mine now.'],
      flagYours: ['Keep the flag warm for me.'],
      bannerMine: ['I have your flag. It looks good on a tank.'],
      bannerYours: ['My flag! After that one! Everything that has wheels!'],
      won: ['You fought well. Your fences did not.', 'Good fight! Now help me find a spare track.'],
      lost: ['Bah. I ran out of road.', 'You stopped Ivan. Tell your grandchildren.'],
    },
  },
  anna: {
    name: 'Aviator Anna', title: 'Owns the sky', voice: { pitch: 212, pace: 1.14, sway: 0.2, rough: 0, breath: 0.12, tract: 1.17 },
    lines: {
      open: ['Lovely visibility today. I can see your mistakes from here.', 'Look up. No, higher.', 'Tower, one more for the scoreboard.'],
      train: ['From up here it looks like a toy.', 'Gold train, two o\'clock. Boots, that one is yours.'],
      nature: ['I am told that is not one of mine.', 'Everybody up! Or down. Whichever is further from it.'],
      double: ['Double points. Throttle open.'],
      assault: ['Boots, form up. I will keep the engine running.', 'One big wave. Try to keep count.'],
      repelled: ['Ouch. Somebody check who is still flying.'],
      counterMine: ['All squadrons, dive!', 'You have been enjoying the sun. I am about to block it.'],
      counterYours: ['Oh, now it is a proper air show.', 'Bold. Did you check above you?'],
      matchMine: ['Final approach. Seat belts, please.', 'I am already planning the flypast.'],
      matchYours: ['Mayday is a word for other people. Climb!', 'I have landed worse than this. Hold on!'],
      nukeMine: ['Bomb bay open. Do not look at it.'],
      nukeYours: ['Break, break! Get away from the middle!'],
      derailMine: ['Direct hit on a moving train. Put it on my jacket.'],
      derailYours: ['I had that one lined up!'],
      streakMine: ['Too easy. Turn the radio up.', 'Somebody count those for me, I am busy.'],
      streakYours: ['Who left the flak switched on?', 'All right. Now I am coming down there.'],
      aceMine: ['Five down. Welcome to the club.'],
      aceYours: ['Nice shooting. I will remember that one.'],
      bossMine: ['She is slow, she is loud, and she is mine.', 'Everybody wave. Then duck.'],
      bossYours: ['A target that size? You are spoiling me.', 'I could hit that with my eyes shut. I will keep them open.'],
      bossdownMine: ['Timber! Mind your heads.'],
      bossdownYours: ['Do you know how long it takes to paint one of those?'],
      flagMine: ['Our flag. It looks good from the air.'],
      flagYours: ['Enjoy the flag. I have the clouds.'],
      bannerMine: ['Got your flag. Try to keep up.'],
      bannerYours: ['Who is watching my flag? Nobody? Lovely.'],
      won: ['Clean sweep. Drinks in the hangar.', 'And that is a landing.'],
      lost: ['Engine trouble. Obviously.', 'You win the ground. I am keeping the sky.'],
    },
  },
  kenji: {
    name: 'Shadow Kenji', title: 'Seen too late', voice: { pitch: 112, pace: 0.8, sway: 0.04, rough: 0, breath: 0.75, tract: 0.98 }, // hardly more than a whisper
    lines: {
      open: ['You have looked at my men twice already.', 'Quiet field. I would not trust it.', 'Do not mind the bushes.'],
      train: ['A train is loud. That is useful.', 'Watch the gold. Everyone watches the gold.'],
      nature: ['It does not take sides. How restful.', 'Something bigger than us is awake.'],
      double: ['Every step costs double now. Step carefully.'],
      assault: ['We are gathering. You will not like where.', 'Many shadows, one place.'],
      repelled: ['You were waiting for us. Well done.'],
      counterMine: ['Now. All of them. From everywhere.', 'You came far enough in.'],
      counterYours: ['So that is where you kept them.', 'Good. I prefer it when you come to me.'],
      matchMine: ['It was over some time ago. I was being polite.', 'One more shadow, then the lamp goes out.'],
      matchYours: ['No more hiding. Hold here.', 'You found the door. I am standing behind it.'],
      nukeMine: ['For once, something loud.'],
      nukeYours: ['Scatter. Now.'],
      derailMine: ['Somebody left something on the rails.'],
      derailYours: ['A mine. I approve. I also mind.'],
      streakMine: ['They never looked up from the road.', 'Shh. Listen to how quiet it got.'],
      streakYours: ['You are learning where to look.', 'That was my good hiding place.'],
      aceMine: ['You will not find that one.'],
      aceYours: ['That one sees in the dark. Careful.'],
      bossMine: ['It is not my way. But it does draw the eye.', 'While you look at that, do not look behind you.'],
      bossYours: ['You brought something large. Large things have a back.', 'I hear it. The birds left an hour ago.'],
      bossdownMine: ['It fell. They all do, if you wait.'],
      bossdownYours: ['Loud things end loudly.'],
      flagMine: ['The flag changed hands. You may not have noticed.'],
      flagYours: ['Stand by the flag, then. Stand very still.'],
      bannerMine: ['Count your flags again.'],
      bannerYours: ['Quick hands. Now close the way home.'],
      won: ['You did well. You almost saw us.', 'We were never here.'],
      lost: ['You saw me. Few do.', 'Then I will vanish again.'],
    },
  },
  frederick: {
    name: 'Fortress Frederick', title: 'Will not be moved', voice: { pitch: 98, pace: 0.94, sway: 0.18, rough: 0.4, breath: 0.05, tract: 0.91 },
    lines: {
      open: ['I have dug a hole. It is an excellent hole.', 'Come in, come in. Mind the wire.', 'My walls are three meters thick. How are yours?'],
      train: ['A wall that moves. What will they think of next?', 'Gold. Good. Concrete is expensive.'],
      nature: ['This is why I build in concrete.', 'Now the ground attacks as well. Typical.'],
      double: ['Double points. Double sandbags.'],
      assault: ['Gates open. Everybody out, in good order.', 'Today the wall walks.'],
      repelled: ['Back inside. Whoever is left.'],
      counterMine: ['Open the gates. All of them!', 'I dislike going outside. You made me.'],
      counterYours: ['Run at my walls. Others have.', 'Guns, wake up. Visitors.'],
      matchMine: ['Slowly, slowly, and here we are.', 'The last stone goes in. It is a nice stone.'],
      matchYours: ['Bar the door! Bar the window! Bar the other door!', 'These walls have stood worse. Probably.'],
      nukeMine: ['Everyone below. The big gun speaks once.'],
      nukeYours: ['Deeper! Dig deeper!'],
      derailMine: ['It leaned on my mine.'],
      derailYours: ['Now who will bring my cement?'],
      streakMine: ['The guns are warm. Keep them warm.', 'You are filling my moat.'],
      streakYours: ['Patch that. And that. And that.', 'I will need more sandbags. Many more.'],
      aceMine: ['Name a bunker after that one.'],
      aceYours: ['For that one I build a special wall.'],
      bossMine: ['I put wheels on a fortress. Go on, storm it.', 'At last, a wall that comes to you.'],
      bossYours: ['Somebody is driving their fortress at my fortress.', 'More concrete. Quickly, more concrete.'],
      bossdownMine: ['It broke on the wall. Everything breaks on the wall.'],
      bossdownYours: ['That was my best wall!'],
      flagMine: ['A flag. I shall build around it.'],
      flagYours: ['Take the flag. I have the hill. I have seen you look at it.'],
      bannerMine: ['Your flag needs a wall around it. I have one.'],
      bannerYours: ['My flag! Shut the gates! No, the other gates!'],
      won: ['They always break on the wall.', 'Patience. And concrete.'],
      lost: ['Every wall has a door. You found it.', 'I should have dug deeper.'],
    },
  },
};

/** What the radio is doing. `said` counts lines per moment, so none repeats before the others had a turn. */
export interface Radio { seen: number; line?: { id: number; moment: Moment; text: string; mood: Mood; weight: number; at: number }; said: Partial<Record<Moment, number>> }
export const newRadio = (): Radio => ({ seen: 0, said: {} });

const momentOf = (cue: Cue, foe: Team): Moment =>
  cue.key === 'open' || cue.key === 'train' || cue.key === 'double' || cue.key === 'nature' || cue.key === 'assault' || cue.key === 'repelled' ? cue.key : `${cue.key}${cue.team === foe ? 'Mine' : 'Yours'}` as Moment;

/** Take in the latest cues; returns the same object when nothing changed. `start` (the match seed) varies the first pick. */
export const listen = (radio: Radio, cues: Cue[], nowMs: number, who: CommanderId, foe: Team, start = 0): Radio => {
  const fresh = cues.filter(c => c.id > radio.seen);
  if (!fresh.length) return radio;
  const seen = fresh[fresh.length - 1].id;
  const cue = fresh.reduce((a, b) => WEIGHT[b.key] >= WEIGHT[a.key] ? b : a);
  const weight = WEIGHT[cue.key], last = radio.line;
  if (last && nowMs - last.at < (weight > last.weight && weight > 1 ? 0 : QUIET_MS[weight])) return { ...radio, seen };
  const moment = momentOf(cue, foe), pool = COMMANDERS[who].lines[moment], n = radio.said[moment] ?? 0;
  return {
    seen, said: { ...radio.said, [moment]: n + 1 },
    line: { id: cue.id, moment, text: pool[(start + n) % pool.length], mood: MOOD[moment], weight, at: nowMs },
  };
};

export const verdict = (who: CommanderId, theyWon: boolean, start = 0) => {
  const moment = theyWon ? 'won' : 'lost', pool = COMMANDERS[who].lines[moment];
  return { text: pool[start % pool.length], mood: MOOD[moment] };
};
