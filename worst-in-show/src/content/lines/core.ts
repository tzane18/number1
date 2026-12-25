import type { Lines } from './index';

/**
 * Lines used by the show itself rather than by one event.
 * These come round every evening, so each slot has plenty of variants and none of them outstays its welcome.
 */
export const CORE: Lines = {
  // ---------------------------------------------------------------- the lobby
  'join': [
    { w: 'R', t: '{p}!' }, { w: 'R', t: 'Welcome, {p}!' }, { w: 'R', t: 'Good heavens. {p}!' }, { w: 'R', t: 'At last. {p}!' }, { w: 'R', t: 'Make way for {p}!' },
    { w: 'R', t: 'Oh no. {p}!' }, { w: 'R', t: 'And here is {p}!' }, { w: 'R', t: 'Not again. {p}!' }, { w: 'R', t: 'We are honoured. {p}!' }, { w: 'R', t: 'Hide the good chairs. {p}!' },
  ],
  'lobby.idle': [
    { w: 'R', t: 'If you can hold a phone, you can compete.' }, { w: 'D', t: 'Come in, come in! There is cake. There was cake.' },
    { w: 'R', t: 'Point your camera at the square. It does not bite.' }, { w: 'D', t: 'Reginald, that one is looking at me.' },
    { w: 'R', t: 'The judges are ready. The judges have been ready since Tuesday.' }, { w: 'D', t: 'I love them all. I would not leave them alone with a sandwich.' },
    { w: 'R', t: 'No talent is required. We checked.' }, { w: 'D', t: 'Tap your phone! They jump! Look, they jump!' },
    { w: 'R', t: 'Kindly do not feed the contestants.' }, { w: 'D', t: 'Somebody give that one a cuddle.' },
  ],
  'lobby.full': [
    { w: 'D', t: 'Look at this turnout! We are going to need a bigger tent.' }, { w: 'R', t: 'Quite a crowd. I shall need more tea.' },
  ],

  // ---------------------------------------------------------------- the opening, one per venue
  'venue.0': [
    { w: 'R', t: 'Good evening, and welcome to the most prestigious competition in the world.' },
    { w: 'R', t: 'Ladies and gentlemen. The standards tonight could not be lower.' },
    { w: 'R', t: 'Welcome to the village show. Nobody has ever left it the same.' },
  ],
  'venue.1': [
    { w: 'R', t: 'Word has spread. Tonight, the whole county is watching.' },
    { w: 'R', t: 'We have moved to a bigger field. The old one asked us to.' },
  ],
  'venue.2': [
    { w: 'R', t: 'This is now, heaven help us, a national event.' },
    { w: 'R', t: 'The nation is watching. The nation has questions.' },
  ],
  'venue.3': [
    { w: 'R', t: 'We are live in every country that has not blocked us.' },
    { w: 'R', t: 'The world finals. I have ironed my whiskers.' },
  ],
  'venue.4': [
    { w: 'R', t: 'We are now live from the moon. Nobody asked for this.' },
    { w: 'R', t: 'There is nowhere bigger left to go. And yet, here you are.' },
  ],
  'show.open2': [
    { w: 'D', t: 'I have seen the contestants, Reginald. I have so many questions.' }, { w: 'D', t: 'They are all beautiful. In a very, very private way.' },
    { w: 'D', t: 'I have not slept. One of them was in my fridge.' }, { w: 'D', t: 'I made badges! Everybody gets a badge!' },
    { w: 'D', t: 'Somebody in this room is about to be a legend.' }, { w: 'D', t: 'I told my mother she could be on television tonight.' },
  ],
  'champion.back': [
    { w: 'R', t: 'Our champion returns. All eyes on {p}!' }, { w: 'R', t: 'Still wearing the crown, {p}!' }, { w: 'R', t: 'Tonight, everybody wants to beat {p}!' },
  ],

  // ---------------------------------------------------------------- after each event
  'best': [
    { w: 'R', t: 'Best in Show goes to {p}!' }, { w: 'R', t: 'The gold rosette. {p}!' }, { w: 'R', t: 'Magnificent. {p}!' }, { w: 'R', t: 'A masterclass from {p}!' },
    { w: 'R', t: 'It could only be {p}!' }, { w: 'R', t: 'I wept. Best in Show, {p}!' }, { w: 'R', t: 'Remember this moment. {p}!' }, { w: 'R', t: 'Somebody hold my monocle. {p}!' },
  ],
  'best.many': [
    { w: 'D', t: 'Everybody wins! Well, some of you win!' }, { w: 'R', t: 'We have run out of gold. Share it.' }, { w: 'D', t: 'So many winners! I need more ribbon!' },
  ],
  'worst': [
    { w: 'R', t: 'And Worst in Show, the great {p}!' }, { w: 'R', t: 'The purple rosette goes to {p}!' }, { w: 'R', t: 'And a glorious disaster from {p}!' }, { w: 'R', t: 'Worst in Show. Take a bow, {p}!' },
    { w: 'R', t: 'And now, the one we all came for. {p}!' }, { w: 'R', t: 'In forty years I have never seen anything like {p}!' }, { w: 'R', t: 'And the most beautiful mistake of all. {p}!' },
  ],
  'standings': [
    { w: 'R', t: 'Let us inspect the damage.' }, { w: 'D', t: 'Numbers! I love it when there are numbers!' }, { w: 'R', t: 'The scoreboard. My favourite piece of furniture.' },
    { w: 'D', t: 'Ooh, look at that! Look at all of that!' }, { w: 'R', t: 'I have checked these figures twice. I regret both times.' },
  ],
  'standings.lead': [
    { w: 'R', t: 'And wearing the crown, {p}!' }, { w: 'R', t: 'Somebody has to stop {p}!' }, { w: 'R', t: 'Out in front, {p}!' }, { w: 'R', t: 'The one to beat is {p}!' },
  ],
  'standings.close': [
    { w: 'D', t: 'There is nothing in it! You could cover them with a napkin!' }, { w: 'R', t: 'It is far too close. I need to sit down.' },
  ],
  'standings.climb': [
    { w: 'R', t: 'And look who is coming. {p}!' }, { w: 'R', t: 'The comeback has begun. {p}!' }, { w: 'R', t: 'Up, up, up goes {p}!' },
  ],

  // ---------------------------------------------------------------- the underdog chooses
  'choose': [
    { w: 'R', t: 'Our fate is in your hands, {p}!' }, { w: 'R', t: 'Choose wisely. Or do not. {p}!' }, { w: 'R', t: 'With great power comes {p}!' },
  ],
  'choose.done': [
    { w: 'R', t: 'So be it.' }, { w: 'D', t: 'Oh! Oh, that is a naughty choice.' }, { w: 'R', t: 'A bold decision. We shall all have to live with it.' }, { w: 'D', t: 'I was hoping you would say that!' }, { w: 'R', t: 'I was afraid of that one.' },
  ],
  'choose.none': [{ w: 'R', t: 'Silence. Then the committee will decide.' }, { w: 'D', t: 'I picked one! I closed my eyes!' }],

  // ---------------------------------------------------------------- that did not count
  'objection': [
    { w: 'R', t: 'Objection! From {p}!' }, { w: 'R', t: 'Stop the music! We have a complaint from {p}!' }, { w: 'R', t: 'I beg your pardon, {p}!' },
  ],
  'objection.plead': [
    { w: 'R', t: 'You have ten seconds. Persuade the room.' }, { w: 'R', t: 'Ten seconds. Speak from the heart. Or cry. Crying helps.' }, { w: 'D', t: 'Ooh! Stand up! Tell us everything! Ten seconds!' },
  ],
  'objection.yes': [
    { w: 'R', t: 'Good grief. We were holding the results upside down.' }, { w: 'D', t: 'It worked! I cannot believe that worked!' },
  ],
  // half a minute between two shows, and one question on every phone
  'again.vote': [{ w: 'D', t: 'One of these is coming back! You decide! Tap your favourite!' }, { w: 'D', t: 'Which one do you want again? Quick, on your phones!' }],
  // an event comes back with a twist
  edition: [{ w: 'R', t: 'You know this one. We have made it worse.' }, { w: 'D', t: 'Same game, brand new problem!' }, { w: 'R', t: 'We read your complaints. We ignored them.' }, { w: 'D', t: 'It is back! And something is wrong with it!' }, { w: 'R', t: 'An old favourite. Freshly ruined.' }],
  record: [{ w: 'D', t: 'Stop everything! That is a new record!' }, { w: 'R', t: 'A new record. {p} will be unbearable.' }, { w: 'R', t: 'Somebody wake the historians. {p} did it.' }],
  previously: [{ w: 'R', t: 'Previously, on Worst in Show.' }, { w: 'R', t: 'If you slept through the last one, good.' }, { w: 'D', t: 'Last time! Remember? I cried!' }],
  traps: [{ w: 'R', t: 'Our disasters may now ruin the final.' }, { w: 'D', t: 'If you were Worst, pick a trap! Any trap!' }, { w: 'R', t: 'Revenge is on your phones.' }],
  // three people make a poor jury, so the two of them settle it by counting
  'objection.duel': [{ w: 'R', t: 'You are too few for a jury. Trial by counting!' }, { w: 'R', t: 'Hold your button for five seconds. Exactly five.' }, { w: 'D', t: 'Everybody else, count out loud and ruin it!' }],
  // a house contestant crossed the line first, and house contestants work here
  'house.first': [{ w: 'R', t: '{p} was first. {p} is not a real person.' }, { w: 'R', t: 'And first is {p}. Who works here.' }, { w: 'D', t: 'The winner works for us! It does not count!' }, { w: 'R', t: '{p} wins nothing. {p} is furniture.' }],
  'house.asleep': [{ w: 'R', t: '{p} was first. {p} is fast asleep.' }, { w: 'D', t: 'First place, and nobody was holding the phone!' }],
  'house.sleep': [{ w: 'R', t: '{p} has gone to bed. {p} is competing anyway.' }, { w: 'R', t: 'Do not wake {p}. {p} is doing rather well.' }, { w: 'D', t: 'Shh! That one is sleepwalking!' }],
  'objection.no': [
    { w: 'R', t: 'Denied! But very moving.' }, { w: 'R', t: 'No. Absolutely not. Lovely speech, though.' }, { w: 'D', t: 'They do not believe you! I believe you! It does not matter!' },
  ],

  // ---------------------------------------------------------------- half time
  'makeover': [
    { w: 'D', t: 'Half time! Everybody gets a makeover!' }, { w: 'R', t: 'The wardrobe is open. Kindly leave some of it for the others.' }, { w: 'D', t: 'Makeover! Give them wings! Give them a hat! Give them both!' },
  ],
  'makeover.done': [
    { w: 'D', t: 'Look at them! Look at their little faces!' }, { w: 'R', t: 'Magnificent. The world is not ready.' }, { w: 'D', t: 'I want that one. And that one. And that one.' }, { w: 'R', t: 'I have never felt so many things at once.' },
  ],
  'draw.go': [{ w: 'R', t: 'Pencils ready. Draw!' }, { w: 'R', t: 'Your time starts now.' }],
  'draw.late': [{ w: 'R', t: 'Pencils down!' }, { w: 'R', t: 'Stop drawing!' }],

  // ---------------------------------------------------------------- the end
  'final.trap': [
    { w: 'R', t: 'With warm regards from {p}.' }, { w: 'R', t: 'Revenge, by {p}.' }, { w: 'D', t: 'Oh, that one was personal!' }, { w: 'R', t: 'Somebody has asked for this. It was {p}.' }, { w: 'D', t: 'Somebody has been waiting all evening for this!' }, { w: 'R', t: 'Kindly thank {p}.' },
  ],
  'final.next': [
    { w: 'R', t: 'One event remains. It is worth a fortune.' }, { w: 'D', t: 'The Grand Final! Anybody can still win this! Anybody!' }, { w: 'R', t: 'Everything is still possible. Unfortunately.' },
  ],
  'final.which': [
    { w: 'D', t: 'Ooh, which one, which one, which one!' }, { w: 'R', t: 'Round and round it goes. Nobody is safe.' }, { w: 'R', t: 'The final has been chosen by a chicken.' }, { w: 'D', t: 'Not that one! Not that one! Oh, any of them!' },
  ],
  'winner.wait': [{ w: 'R', t: 'And tonight, the very Best in Show.' }, { w: 'R', t: 'Your champion of the evening.' }],
  'winner': [{ w: 'R', t: '{p}! Who would have thought it!' }, { w: 'R', t: '{p}! I always knew!' }, { w: 'R', t: '{p}! Somebody ring the mayor!' }],
  'wreck': [{ w: 'R', t: 'And the highest honour of all. Worst in Show, {p}!' }, { w: 'R', t: 'And our most glorious disaster. {p}!' }],
  'encore': [
    { w: 'R', t: 'Nobody move. There is another show.' }, { w: 'D', t: 'Again! Again! Again!' }, { w: 'R', t: 'I am told we are going somewhere bigger.' }, { w: 'D', t: 'One more? Go on. One more!' }, { w: 'R', t: 'Stay where you are. The van is outside.' },
  ],
};
