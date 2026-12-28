/** Everyday talk by tone. A person answers in the tone that their character, their mood and their history with Elias call for. */
export type Tone = 'warm' | 'plain' | 'cold' | 'timid';
export const TONES: readonly Tone[] = ['warm', 'plain', 'cold', 'timid'];
export type Cat = 'greet' | 'praise' | 'taunt' | 'sorry' | 'bye' | 'busy' | 'ask' | 'hear';
type Pool = Record<Tone, readonly string[]>;
export const SAID: Record<Cat, Pool> = {
  greet: {
    warm: ['Well, good day to you! Pull up some shade.', 'There you are. I was hoping for better company than my own.', 'Howdy, stranger. You look like you could use a kind word.', 'Good to see a face that is not asking me for money.', 'Afternoon or morning, I lose track. Either way, welcome.', 'Hello there! Mind the step, it bites.', 'Come on over. I do not charge for talking.', 'Good day! You have road dust on you. That means stories.'],
    plain: ['Day to you.', 'Howdy.', 'Yes? What can I do for you?', 'Good day. Something you need?', 'Hello. Passing through?', 'Morning, noon, whichever it is. Hello.', 'I have a minute. Not two.', 'Mister. What will it be?'],
    cold: ['What do you want?', 'You are standing in my light.', 'If you are selling, I am not buying.', 'I do not know you. I like it that way.', 'Speak up or move along.', 'Make it short.', 'You again. Or one just like you.', 'I was having a good day until just now.'],
    timid: ['Oh. Hello. I did not see you there.', 'Yes? Is... is something wrong?', 'Good day, sir. I was only just leaving.', 'You startled me. It is all right. I startle easy.', 'Hello. Did somebody send you?', 'I have not done anything, if that is what this is about.', 'Um. Good day.', 'Please, not so loud. Hello.'],
  },
  praise: {
    warm: ['Now you are just being kind. Do not stop.', 'Well! That goes in the good drawer. Thank you.', 'You have manners. Your mother must be proud of half of you.', 'I will be telling that one at supper.', 'That is the nicest thing I have heard since Sunday.'],
    plain: ['Thank you kindly.', 'I will take it. Do not expect change.', 'Is that so? Well. Much obliged.', 'Decent of you to say.', 'Hm. All right. Thank you.'],
    cold: ['Save it for somebody who needs it.', 'What are you after?', 'Flattery is cheap. So is dirt.', 'I did not ask.', 'The last man who talked like that owed me six dollars.'],
    timid: ['Oh! I... nobody ever says that.', 'You are teasing me. Are you teasing me?', 'Thank you. I never know what to do with my hands now.', 'That is very kind. Please do not say it again, I will turn red.', 'Me? Are you sure?'],
  },
  taunt: {
    warm: ['Ha! I have been insulted by experts, son. Try again.', 'Now that was not worthy of you.', 'I will pretend the wind took that one.', 'And here I was, ready to like you.', 'You kiss your horse with that mouth?'],
    plain: ['Watch your tongue. This is a small town.', 'I would think twice about saying that again.', 'That is about enough out of you.', 'You must be tired of your teeth.', 'Go cool your head in the trough.'],
    cold: ['Say it once more. Slowly. I want to remember it.', 'Walk away while your legs still work.', 'I have buried better men than you, and I liked them more.', 'Keep talking. The undertaker needs the work.', 'You have ten steps. I would take them.'],
    timid: ['Please. I do not want any trouble.', 'Why would you say such a thing?', 'I will call the sheriff. I will.', 'Leave me be. Please.', 'I knew it. I knew today would be like this.'],
  },
  sorry: {
    warm: ['It is forgotten. Life is short and the winter is long.', 'Takes a big hat to hold a head that can say sorry. We are fine.', 'Well, now. Shake on it, and that is the end of it.', 'I have said worse to my own brother. Forget it.'],
    plain: ['All right. Do not let it happen twice.', 'I heard you. We will see.', 'Fair enough. We will call it even.', 'Words are a start. Good enough for today.'],
    cold: ['Sorry does not mend much. But I heard it.', 'Hm. You will have to do better than that.', 'Keep your sorry. Just keep your distance too.', 'I have a long memory. It is the only long thing I own.'],
    timid: ['Oh. That is... thank you. Truly.', 'It is all right. I had almost stopped shaking.', 'You mean it? Then I am glad.', 'I do not like it when people are cross. Let us forget it.'],
  },
  bye: {
    warm: ['Ride safe, now. And come back with a story.', 'You take care of yourself out there.', 'Do not be a stranger!', 'Good roads and cool water to you.', 'See you around, friend.', 'Mind the heat. And mind the cards.'],
    plain: ['Good day, then.', 'So long.', 'Watch the road.', 'All right. Back to it.', 'Safe travels.', 'Keep well.'],
    cold: ['About time.', 'Good. Go.', 'Do not hurry back.', 'And shut the gate behind you.', 'Finally.', 'Hm.'],
    timid: ['Goodbye. Be careful. Please.', 'Oh, good. I mean... goodbye.', 'Thank you for not shouting.', 'Good day, sir. I should go in now.', 'Goodbye. I hope nothing happens to you.', 'I will just... yes. Goodbye.'],
  },
  busy: {
    warm: ['I would talk all day, but the day would not get done.', 'Catch me later, friend. My hands are full.', 'Now you have had the best of me. Come by tomorrow.', 'I have run clean out of words. Try me tomorrow.'],
    plain: ['Not now. I have work.', 'I am busy. Some other time.', 'I have said what I have to say today.', 'That is all the talk I have in me.'],
    cold: ['No.', 'I do not feel like talking. Least of all to you.', 'Do I look like the welcome committee?', 'Keep walking.', 'Find somebody else to bother.', 'I have nothing to say to you.'],
    timid: ['I am sorry, I cannot. I really cannot.', 'Please, not today.', 'I should not be seen talking. Sorry.', 'Somebody is waiting for me. I think.', 'No, no. I have to go.', 'Not here. People look.'],
  },
  hear: {
    warm: ['Ha! I like that. I will be using it.', 'Well, I will be. Good for you.', 'That is a better answer than most I get.', 'I thought as much. You have that look.'], plain: ['Is that so.', 'Fair enough.', 'Hm. All right.', 'Makes sense, I suppose.'],
    cold: ['If you say so.', 'I did not believe the first half.', 'Sure.', 'We will see about that.'], timid: ['Oh. Good. That is good.', 'I only wondered. Forgive me.', 'All right. I believe you. I think.', 'Oh, I see. Thank you.'],
  },
  ask: {
    warm: ['And you? What brings you out this way?', 'How is the road treating you?', 'Say, do you play cards at all?', 'You ever think of settling down?', 'Tell me, is that horse as good as it looks?'],
    plain: ['Where did you ride in from?', 'You looking for work?', 'Staying long?', 'That your horse out there?', 'You carry the mail, do you not?'],
    cold: ['Who sent you?', 'How long do you mean to stay?', 'You got business here, or just boots?'],
    timid: ['You are not with the company, are you?', 'Is it true, what they say about the road?', 'You will not tell anybody I said that?'],
  },
};
/** When Elias comes back to his questions. */
export const MORE = ['Ask away.', 'What else?', 'Anything else on your mind?', 'Well?', 'Go on, then.', 'I am listening.', 'And?', 'What more do you want to know?'] as const;
/** What Elias can answer to a question that is put to him: the easy answer and the short one. */
export const BACK: Record<string, readonly [string, string]> = {
  'And you? What brings you out this way?': ['A letter with no answer. I came to find out why.', 'Business.'], 'How is the road treating you?': ['Better than I treat it. It never complains.', 'It is long.'], 'Say, do you play cards at all?': ['Only when I can afford to be humble.', 'No.'], 'You ever think of settling down?': ['Every time it rains.', 'No.'], 'Tell me, is that horse as good as it looks?': ['Better. And well aware of it.', 'It is a horse.'],
  'Where did you ride in from?': ['From the north road. Two days, and all of it uphill.', 'Around.'], 'You looking for work?': ['If it is honest and there is supper after it.', 'Maybe.'], 'Staying long?': ['Until the job is done, or the coffee runs out.', 'That depends.'], 'That your horse out there?': ['It is. Or I am his man. We never settled it.', 'It is.'], 'You carry the mail, do you not?': ['When there is mail, and when there is a road.', 'I do.'],
  'Who sent you?': ['Nobody. I send myself.', 'That is my affair.'], 'How long do you mean to stay?': ['No longer than I am welcome.', 'As long as I like.'], 'You got business here, or just boots?': ['A little of both.', 'Boots will do.'],
  'You are not with the company, are you?': ['No. I would sooner carry snakes.', 'No.'], 'Is it true, what they say about the road?': ['Half of it. Ride by daylight and you will be fine.', 'Mostly.'], 'You will not tell anybody I said that?': ['Said what?', 'We will see.'],
};
export type Topic = 'weather' | 'work' | 'town' | 'horses' | 'road' | 'food' | 'evening' | 'past';
export const TOPIC: readonly Topic[] = ['weather', 'work', 'town', 'horses', 'road', 'food', 'evening', 'past'];
/** Openers of Elias, by subject. */
export const OPEN: Record<Topic, readonly string[]> = {
  weather: ['Think it will hold, this weather?', 'Dry season, is it not?', 'That is some sky you have here.'], work: ['Keeping busy?', 'Hard day of work?', 'How is business?'], town: ['Seems a decent town.', 'Is it always like this around here?', 'What do folks do here on a Sunday?'], horses: ['You know anything about horses?', 'My horse has taken a liking to this place.', 'Seen many good horses pass through?'],
  road: ['How are the roads out there?', 'Many strangers come through?', 'The road in was rougher than I remember.'], food: ['Anywhere to get a decent supper?', 'Something smells good.', 'I have been living on hard biscuit for a week.'], evening: ['Any plans for the evening?', 'Is there music at night?', 'Long day. What do you do when it is over?'], past: ['Have you lived here long?', 'You must have seen this place change.', 'What was it like here, in the old days?'],
};
/** Answers to small talk: two for every subject and tone. */
export const TALKED: Record<Topic, Record<Tone, readonly [string, string]>> = {
  weather: {
    warm: ['My knee says rain by Thursday. My knee has been wrong since the war, but I admire its confidence.', 'I like it dry. The wash dries, the hay dries, and the preacher keeps it short.'], plain: ['It will do what it wants. It always has.', 'Dust today. Dust tomorrow. Then a flood, and everybody acts surprised.'],
    cold: ['Look up. There it is. That is the weather.', 'It was fine until people started talking about it.'], timid: ['I do not like that cloud. The one on the left. It has been there since noon.', 'When the wind stops all at once, that is when I bring the washing in.'] },
  work: {
    warm: ['Busy as a hen with one chick. I would not know what to do with a quiet day.', 'Work is work, but I have good people beside me. That is most of it.'], plain: ['It pays by the day, and the days are getting shorter.', 'Same as yesterday. A little more of it, maybe.'],
    cold: ['I was working. Then you came.', 'Some of us have to earn our supper. You might try it.'], timid: ['I try to stay out of the way. It is harder work than it sounds.', 'The foreman counts everything twice. I count it a third time, to be safe.'] },
  town: {
    warm: ['It grows on you. Like moss, and about as fast.', 'We have one good street, two bad ones, and everybody knows your business. You will like it.'], plain: ['It is a town. Folks come, folks go, and somebody sweeps up after.', 'Quiet, mostly. The kind of quiet you check on.'],
    cold: ['It was a decent town. Then the road was finished.', 'If you do not like it, the way out is the same as the way in.'], timid: ['It is safe in the daytime. On this street. Mostly.', 'People watch from the windows. I do it too, so I know.'] },
  horses: {
    warm: ['I had a mare once that could open gates. She never told me how, and I never told the neighbors.', 'Look at the eye, not the coat. A kind eye will bring you home in the dark.'], plain: ['Four legs, one end that bites. That is what I know.', 'Water before oats, and check the off hind shoe. That is all there is to it.'],
    cold: ['I walk. Nobody ever stole my feet.', 'Do not tie it near my door.'], timid: ['They are so tall. Why are they so tall?', 'One looked at me yesterday. I crossed the street.'] },
  road: {
    warm: ['Take the low road by the river. It is longer, but the shade is free.', 'We get all kinds. Last week a man came through with a piano and no wheels.'], plain: ['Ruts to the axle past the second bridge. Keep right.', 'Fewer riders than last year. More fences, though.'],
    cold: ['The road is fine. It is what comes down it that bothers me.', 'Strangers? One. He is standing here asking me questions.'], timid: ['They found a wagon with nobody in it. Out by the bend. I do not go there now.', 'If you see smoke with no chimney under it, turn around. That is what I heard.'] },
  food: {
    warm: ['Beans. But the way we do them here, you will write home about it.', 'My aunt bakes on Wednesdays. The whole street finds a reason to walk past.'], plain: ['The saloon does a stew. Do not ask what kind.', 'Bread is fresh before eight. After that it is a building material.'],
    cold: ['There is a trough by the stable.', 'I eat at home. Alone. On purpose.'], timid: ['I only eat what I cook. You hear things about sausages.', 'The hotel is nice, but they look at you when you chew.'] },
  evening: {
    warm: ['A fiddle, a porch and a bad joke. What more does a person need?', 'There is a piano at the saloon. Some nights it is even in tune.'], plain: ['Boots off, lamp out. The rooster does not care how late I stayed up.', 'Cards, if somebody has money. Sleep, if nobody does.'],
    cold: ['Lock my door. Twice.', 'My evenings are mine. Go and find your own.'], timid: ['I put the chair against the door and read. It is quite cozy, really.', 'I count the lamps in the street. If they are all lit, I can sleep.'] },
  past: {
    warm: ['I came for one summer. That was eleven years ago, and I still have not unpacked the good plates.', 'There were three tents and a dog here. The dog was mayor, more or less.'], plain: ['Long enough to know which neighbors to wave at.', 'It was smaller. Louder, too. I do not miss it, and I do.'],
    cold: ['Long enough. How long have you been asking questions?', 'The old days were just like these. Only we were younger and hungrier.'], timid: ['I was born two streets over. I have never been past the bridge. Is it nice?', 'I remember the fire. Everybody says I was too small to remember, but I do.'] },
};
/** Lines of Elias for the plain categories. */
export const ELIAS = {
  greet: { day: ['Good day.', 'Howdy. Fine day, is it not?', 'Hello there.', 'Afternoon. Elias Reed.', 'Good to see you.'], night: ['Good evening.', 'Evening. You are up late.', 'Evening, friend.'] },
  praise: { any: ['You strike me as somebody people can count on.', 'This town is lucky to have you.', 'You have an honest face. That is rare out here.', 'I wish I met more people like you on the road.'], man: ['That is a fine hat you are wearing.', 'You carry yourself like a man who knows his trade.'], woman: ['That is a lovely dress. The color suits you.', 'You have a sharp eye, ma\'am. I can tell.'], work: ['That is good work you do. I noticed.', 'You make it look easy. I know it is not.'] },
  taunt: ['Did somebody dress you, or did you lose a bet?', 'I have met fence posts with more to say.', 'Is that your face, or are you holding it for a friend?', 'You look like you were built from what was left over.', 'I have seen better posture on a drowned mule.', 'Careful. If you think any harder, somebody will ring the fire bell.'],
  sorry: ['I spoke out of turn. I am sorry.', 'I owe you an apology.', 'That was wrong of me. No excuse.', 'Forgive me. The road makes a man short.'],
  bye: ['Take care of yourself.', 'I should be going. Good day.', 'Thanks for your time.', 'I will leave you to it.', 'Until next time.', 'Mind how you go.'],
} as const;
