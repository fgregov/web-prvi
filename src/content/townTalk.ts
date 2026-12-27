/** Shared local knowledge. Each pool is long enough that neighbours rarely say the same thing. */
export const TOWN_TALK: Record<string, string[]> = {
  last_ember: ['Last Ember grew twice in ten years. Founders Avenue is the old heart. Market Street is where the money goes now, and Courthouse Lane is where it goes to argue.', 'Seven quarters, one bell, and the bell is cracked. If you want people, try the market before noon. If you want quiet, try Cedar Row.', 'We were a wagon stop with a well. Then came the hotel, the court and the newspaper, in that order, and each one blamed the last.'],
  copper_bend: ['Copper Avenue runs from the road to the mine. Everything else was built by people who were tired of walking it.', 'The company had one gate and one ledger. Now there is a cooperative, two stores and an aid station. It is louder. I like it louder.', 'Ledger Street is where they kept the books. We kept the name so nobody forgets.'],
  willow_crossing: ['River Road is the long one. Orchard Lane is the pretty one. Haymarket Street is the one you will remember by the smell.', 'It is farmland all the way round. The Grange is our town hall, dance hall and weather office.', 'We have a bridge, a barn that belongs to everyone, and opinions about both.'],
  mercy_station: ['People came here with nothing written down in their own hand. That is why the first thing we built after the kitchen was the reading room.', 'Haven Court is the new part. Folks who stayed a night, then a week, then planted something.', 'You can eat here, sleep here and leave when you like. That last part matters most.'],
  rivermark: ['The river does the work and the town takes the credit. Dock Street for freight, Exchange Avenue for prices, Pearl Row for people who have both.', 'Everything that floats past here gets counted at least twice. Ask Bennett Vale. Better yet, do not, unless you have an hour.', 'We flood a little every spring. That is why the good chairs are upstairs.'],
  juniper: ['Up here you have wood, wind and neighbors. The first two you can have for free.', 'Ridge Road is the spine. Timber Street is the noise. Chapel Lane is where you go to hear yourself think.', 'Half the town works the yard, and the other half feeds them. In winter we swap.'],
  slatewater: ['The trains came first, then the town, then the reasons. Depot Avenue is the front room, Freight Road is the kitchen.', 'You can leave for anywhere from here. Funny how many of us stayed.', 'Set your watch by the depot, your prices by the wire, and your supper by whichever train is late.'],
  farm: ['There is not much to tell. Fields, a well, and a road to somewhere busier.', 'We see a wagon a day, two if it is market week. You make it three.'],
};
export const CONCERNS: Record<string, string[]> = {
  last_ember: ['The well rope is worn through again, and everyone thinks that somebody else has reported it.', 'My boy wants to ride the stage line. I want him to finish his letters first.'],
  copper_bend: ['The night shift comes home in the dark along Mill Road. A lamp or two would help us all.', 'My husband still wakes when a bell rings. He does not talk about it. I thought somebody should know.'],
  willow_crossing: ['The hay is in, but the buyer has not answered. It is only a letter. It is always only a letter.', 'The Hendersons have not been to the Grange in weeks. Somebody ought to bring them a pie.'],
  mercy_station: ['Some folks here jump when a stranger asks their name. If you ask, ask gently.', 'We have enough beds tonight. I count them every evening anyway.'],
  rivermark: ['The bank by Watermill Lane is soft again. One more wet week and we lose the fence.', 'My brother has been out on a boat for nine days. It is an eight-day trip.'],
  juniper: ['Frost came early on the ridge. The outlying places will feel it first.', 'A saw has no manners. I would like to see a guard rail on that one.'],
  slatewater: ['The rent went up again. The roof did not.', 'So many people pass through that nobody notices when one of them has not eaten.'],
  farm: ['A long dry week. I look at the sky more than I look at my supper.', 'If one of us gets sick out here, it is a day\'s ride to a doctor.'],
};
/** What people have heard about the missing tenth, by town, once the inquiry has begun. */
export const FREIGHT_TALK: Record<string, string> = {
  last_ember: 'Helen Price has a slate up at the market. "Sent" on the left, "Arrived" on the right. I have never seen a whole square go so quiet.',
  copper_bend: 'Pit props came short again. Vivian Locke measured them in front of everybody. She did not say a word. She just laid the ruler down.',
  willow_crossing: 'We were told that nobody wanted our wheat. Funny. I got a letter from a cousin in Rivermark asking why we had stopped sending it.',
  mercy_station: 'March was thin. We shared it out and called it Lent. Now I hear there was a sheet of paper behind it.',
  rivermark: 'It leaves the dock whole. I carried it myself. What happens after the last bend in the road is above my pay.',
  juniper: 'Twelve-foot boards go down the hill, nine-foot boards arrive. Either the road is sharp, or somebody down there owns a saw.',
  slatewater: 'The papers get here an hour after the train does. I only sweep the platform. But I can tell the time.',
  farm: 'We get what we are given and sign what we are sent. Lately I read it first.',
};
export const FREIGHT_AFTER: Record<string, string> = {
  formalInquiry: 'There is a court date. A real one, with a number on it. My aunt has framed the notice.', publicExposure: 'I was there on Depot Avenue when they read it out. You could hear the pages turn.',
  negotiatedAccord: 'The books are open on Mondays. I went. It was dull. I am going again.', incompleteAccountability: 'He still walks down Depot Avenue as if he owned it. Well. He does own some of it. Fewer hats come off, though.',
};
export const ENDING_TALK: Record<string, string[]> = {
  fairer: ['Got paid for forty sacks. Had sent forty. I counted twice, out of sheer surprise.', 'They check the scales now. Anyone can watch. Hardly anyone does, and that is how you know it works.'],
  accord: ['Seven towns in one room and nobody threw a chair. I would call that a government.', 'My cousin took the coach just to see the river. Half fare. Imagine traveling for no reason.'],
  costly: ['It did not come out clean. But I know who I can trust now, and so does everyone else.', 'We hang our own notices these days. Same nail as his. Bigger letters.'],
  long_road: ['The court is slow. So is a river, and look what that did to the canyon.', 'They say it could take a year. I have waited longer for less.'],
};
