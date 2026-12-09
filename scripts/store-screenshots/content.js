// The demo project behind the Store screenshots. Everything in it is made
// up: a supporter study for the 2026 State of Origin series, interviewed
// across Queensland and New South Wales.

export const PLACES = {
  Brisbane:    { lat: -27.4698, lon: 153.0251, name: 'Brisbane, Queensland, Australia', state: 'Queensland' },
  Townsville:  { lat: -19.2590, lon: 146.8169, name: 'Townsville, Queensland, Australia', state: 'Queensland' },
  Cairns:      { lat: -16.9186, lon: 145.7781, name: 'Cairns, Queensland, Australia', state: 'Queensland' },
  Toowoomba:   { lat: -27.5598, lon: 151.9507, name: 'Toowoomba, Queensland, Australia', state: 'Queensland' },
  Rockhampton: { lat: -23.3791, lon: 150.5100, name: 'Rockhampton, Queensland, Australia', state: 'Queensland' },
  Sydney:      { lat: -33.8688, lon: 151.2093, name: 'Sydney, New South Wales, Australia', state: 'New South Wales' },
  Newcastle:   { lat: -32.9283, lon: 151.7817, name: 'Newcastle, New South Wales, Australia', state: 'New South Wales' },
  Wollongong:  { lat: -34.4278, lon: 150.8931, name: 'Wollongong, New South Wales, Australia', state: 'New South Wales' },
  Dubbo:       { lat: -32.2569, lon: 148.6011, name: 'Dubbo, New South Wales, Australia', state: 'New South Wales' },
  Albury:      { lat: -36.0737, lon: 146.9135, name: 'Albury, New South Wales, Australia', state: 'New South Wales' }
}

// Codes: who they back, and the reasons they give.
export const CODES = [
  { name: 'Who they back', color: '#6B4FBB', children: [
    { name: 'Backs Queensland', color: '#D4616F' },
    { name: 'Backs New South Wales', color: '#6FA8DC' }
  ] },
  { name: 'Home advantage', color: '#4C9F70' },
  { name: 'Squad depth', color: '#E5674B' },
  { name: 'Key players', color: '#F2A65A' },
  { name: 'History and tradition', color: '#8A6FB0' },
  { name: 'Media coverage', color: '#2F9E9E' }
]

// Each interview: where it was recorded, the text, and the phrases to
// code. A phrase with two codes gives the co-occurrence tool something
// real to count, so a reason is coded with the side the participant backs
// wherever it is that participant's reason for backing them: that is what
// fills the Code Co-Occurrences shot.
export const INTERVIEWS = [
  { place: 'Brisbane', participant: 'Participant 02', text:
      'Interviewer: Who do you think will win the series?\n' +
      'I think Queensland will win because we always find a way when nobody expects it. The crowd at Suncorp does half the work, honestly, you can hear it from the car park.\n' +
      'Interviewer: What about the Blues side?\n' +
      'They have good players, but they change the team every year. We keep ours together and that is why it works.',
    codes: [
      ['I think Queensland will win because we always find a way when nobody expects it', ['Backs Queensland', 'History and tradition']],
      ['The crowd at Suncorp does half the work', ['Home advantage', 'Backs Queensland']],
      ['they change the team every year', ['Squad depth']]
    ] },
  { place: 'Townsville', participant: 'Participant 07', text:
      'Interviewer: How are you feeling about game one?\n' +
      'I think Queensland will win because the forwards are meaner this year. People down south write us off every series and it never seems to teach them anything.\n' +
      'Interviewer: Does the venue matter?\n' +
      'Of course it matters. Playing at home in front of our own crowd is worth ten points before kick-off.',
    codes: [
      ['I think Queensland will win because the forwards are meaner this year', ['Backs Queensland', 'Key players']],
      ['People down south write us off every series', ['Media coverage', 'History and tradition']],
      ['Playing at home in front of our own crowd is worth ten points before kick-off', ['Home advantage', 'Backs Queensland']]
    ] },
  { place: 'Cairns', participant: 'Participant 11', text:
      'Interviewer: Tell me about the rivalry.\n' +
      'It is the whole year up here. I think Queensland will win again, the way we did when everyone had us beaten in the decider.\n' +
      'Interviewer: What would change your mind?\n' +
      'If we lost two of the big men to injury. The spine is what wins it and ours is settled.',
    codes: [
      ['I think Queensland will win again, the way we did when everyone had us beaten in the decider', ['Backs Queensland', 'History and tradition']],
      ['The spine is what wins it and ours is settled', ['Key players', 'Squad depth', 'Backs Queensland']]
    ] },
  { place: 'Toowoomba', participant: 'Participant 15', text:
      'Interviewer: Who takes the series?\n' +
      'I think Queensland will take it in two. Every Sydney paper has the Blues favourite, which is how I know we are travelling nicely.\n' +
      'Interviewer: Why does that help?\n' +
      'Because this side plays better when it is dismissed. That has been true my whole life.',
    codes: [
      ['I think Queensland will take it in two', ['Backs Queensland']],
      ['Every Sydney paper has the Blues favourite', ['Media coverage', 'Backs Queensland']],
      ['this side plays better when it is dismissed', ['History and tradition', 'Media coverage']]
    ] },
  { place: 'Rockhampton', participant: 'Participant 19', text:
      'Interviewer: Your prediction?\n' +
      'I think Queensland will win the series, but only just. The depth is not what it was, so one injury to the halves and it changes.\n' +
      'Interviewer: And the first game in Brisbane?\n' +
      'At home we are very hard to beat. That is where the series gets decided.',
    codes: [
      ['I think Queensland will win the series, but only just', ['Backs Queensland']],
      ['The depth is not what it was', ['Squad depth', 'Backs Queensland']],
      ['At home we are very hard to beat', ['Home advantage', 'Backs Queensland']]
    ] },
  { place: 'Sydney', participant: 'Participant 23', text:
      'Interviewer: Who wins?\n' +
      'I think the Blues will win because the squad is deeper than it has been for years. Every position has somebody in form, and that has not always been true.\n' +
      'Interviewer: Does history worry you?\n' +
      'People talk about Queensland spirit as if it is a tactic. It is not. The better side wins over three games.',
    codes: [
      ['I think the Blues will win because the squad is deeper than it has been for years', ['Backs New South Wales', 'Squad depth']],
      ['Every position has somebody in form', ['Squad depth', 'Key players']],
      ['People talk about Queensland spirit as if it is a tactic', ['History and tradition', 'Media coverage']]
    ] },
  { place: 'Newcastle', participant: 'Participant 27', text:
      'Interviewer: Your call on the series?\n' +
      'I think the Blues will take it three nil. Our halves are playing the best football of their careers and the pack is enormous.\n' +
      'Interviewer: What about Brisbane in game one?\n' +
      'The travel is the annoying part, not the crowd. Get through that week and we are fine.',
    codes: [
      ['I think the Blues will take it three nil', ['Backs New South Wales']],
      ['Our halves are playing the best football of their careers', ['Key players', 'Squad depth', 'Backs New South Wales']],
      ['The travel is the annoying part, not the crowd', ['Home advantage', 'Backs New South Wales']]
    ] },
  { place: 'Wollongong', participant: 'Participant 31', text:
      'Interviewer: Who do you back?\n' +
      'I think the Blues will win because we finally kept the same side together. The club form is there for anyone who looks at it.\n' +
      'Interviewer: Any doubts?\n' +
      'Only the usual one. We have lost deciders we should have had, and that sits with you.',
    codes: [
      ['I think the Blues will win because we finally kept the same side together', ['Backs New South Wales', 'Squad depth']],
      ['We have lost deciders we should have had', ['History and tradition', 'Backs New South Wales']]
    ] },
  { place: 'Dubbo', participant: 'Participant 35', text:
      'Interviewer: How does it look from out here?\n' +
      'I think the Blues will win, though nobody out here would say it loudly. The country players in this team are the ones I watch.\n' +
      'Interviewer: Do you get to a game?\n' +
      'Not often. It is six hours to the ground, so we watch it at the club.',
    codes: [
      ['I think the Blues will win, though nobody out here would say it loudly', ['Backs New South Wales']],
      ['The country players in this team are the ones I watch', ['Key players', 'Backs New South Wales']]
    ] },
  { place: 'Albury', participant: 'Participant 39', text:
      'Interviewer: Your prediction for the series?\n' +
      'I think the Blues will win because of the forward pack, simple as that. Queensland have the better story but we have the better team.\n' +
      'Interviewer: Is the coverage fair?\n' +
      'Down here we get almost nothing until the week of the game. All the talk is about Brisbane.',
    codes: [
      ['I think the Blues will win because of the forward pack', ['Backs New South Wales', 'Key players']],
      ['Queensland have the better story but we have the better team', ['History and tradition', 'Squad depth']],
      ['All the talk is about Brisbane', ['Media coverage', 'Backs New South Wales']]
    ] }
]

// The survey: the first four questions are one of each type Magnolia
// detects, so the overview shows how each is displayed. RespondentID and
// State have no subhead, which is what makes them metadata.
export const SURVEY_NAME = 'Supporter survey 2026'
export const SURVEY_ROWS = [
  ['RespondentID', 'State', 'Who will win the 2026 series?', 'Where do you follow the series?', '', '', '',
    'How many Origin games have you attended?', 'What do you think will decide the series?'],
  ['', '', 'Response', 'Free-to-air TV', 'Streaming', 'At the ground', 'Social media clips',
    'Response', 'Open-Ended Response'],
  ['4101', 'Queensland', 'Queensland', 'Free-to-air TV', '', 'At the ground', '', '6', 'The crowd in Brisbane, and the fact we never give up when we are behind.'],
  ['4102', 'Queensland', 'Queensland', 'Free-to-air TV', 'Streaming', '', 'Social media clips', '2', 'Experience in the big moments. Our spine has played together for years.'],
  ['4103', 'Queensland', 'Queensland', '', 'Streaming', '', 'Social media clips', '0', 'Home advantage in game one will set up the whole series.'],
  ['4104', 'Queensland', 'Not sure', 'Free-to-air TV', '', '', '', '11', 'Injuries, honestly. Both sides are one bad week from a different series.'],
  ['4105', 'Queensland', 'Queensland', '', '', 'At the ground', 'Social media clips', '4', 'Tradition counts for more than the pundits in Sydney admit.'],
  ['4106', 'New South Wales', 'New South Wales', 'Free-to-air TV', 'Streaming', '', '', '1', 'Squad depth. Every position has a player in form this season.'],
  ['4107', 'New South Wales', 'New South Wales', '', 'Streaming', '', 'Social media clips', '0', 'The forward pack. We are bigger and younger through the middle.'],
  ['4108', 'New South Wales', 'New South Wales', 'Free-to-air TV', '', 'At the ground', '', '8', 'Keeping the same halves together instead of changing them every year.'],
  ['4109', 'New South Wales', 'Not sure', '', 'Streaming', '', 'Social media clips', '3', 'Whoever handles the first twenty minutes in Brisbane.'],
  ['4110', 'New South Wales', 'New South Wales', 'Free-to-air TV', 'Streaming', 'At the ground', '', '5', 'Club form going into camp, which is clearly with the Blues.']
]

// Phrases to code in the open-ended answers.
export const SURVEY_CODES = [
  ['The crowd in Brisbane', ['Home advantage']],
  ['we never give up when we are behind', ['History and tradition']],
  ['Our spine has played together for years', ['Key players']],
  ['Home advantage in game one', ['Home advantage']],
  ['Tradition counts for more than the pundits in Sydney admit', ['History and tradition', 'Media coverage']],
  ['Squad depth. Every position has a player in form this season', ['Squad depth']],
  ['The forward pack. We are bigger and younger through the middle', ['Key players', 'Squad depth']],
  ['Keeping the same halves together', ['Squad depth']],
  ['Club form going into camp', ['Squad depth']]
]

// The PDF report's coded passages, by the phrase as its text layer has it.
export const PDF_CODES = [
  ['Expectation divided almost entirely along state lines', ['Who they back']],
  ['nineteen named Queensland', ['Backs Queensland']],
  ['seventeen named New South Wales', ['Backs New South Wales']],
  ['Queensland participants spoke about character and continuity', ['Backs Queensland', 'History and tradition']],
  ['the team performs best when written off by commentators in Sydney', ['Media coverage', 'History and tradition']],
  ['reasoned from form and squad depth', ['Backs New South Wales', 'Squad depth']],
  ['the strength of the forward pack', ['Key players']],
  ['the number of players available in form at the right time', ['Squad depth']],
  ['Home advantage was raised without prompting in thirty-one interviews', ['Home advantage']],
  ['Queensland participants treated the Brisbane crowd as a direct contributor to the result', ['Home advantage']],
  ['more likely to treat the venue as a scheduling matter', ['Home advantage']],
  ['Participants in both states described the media as working against them', ['Media coverage']],
  ['This mirrored sense of grievance appears to be a durable feature of the rivalry', ['History and tradition']]
]

// Framework Matrix: the two states against the reasons they give. The
// Queensland row is opened in the shot, so its five interviews each have
// their own cells; `members` holds those, by the place interviewed.
export const MATRIX = {
  columns: ['Home advantage', 'Squad depth', 'History and tradition'],
  members: {
    Brisbane: {
      'Home advantage': 'Suncorp "does half the work" — audible from the car park, and counted as part of the result.',
      'Squad depth': 'A settled side is the difference: the Blues "change the team every year".',
      'History and tradition': 'Queensland "always find a way when nobody expects it".'
    },
    Townsville: {
      'Home advantage': 'Playing at home is "worth ten points before kick-off".',
      'Squad depth': 'Strength put in the forwards rather than in numbers.',
      'History and tradition': 'Being written off down south "never seems to teach them anything".'
    },
    Cairns: {
      'Home advantage': 'Not raised: the rivalry runs all year, wherever the game is played.',
      'Squad depth': 'The spine is settled; two injuries to the big men would change the call.',
      'History and tradition': 'The decider everyone had them losing is the reference point.'
    },
    Toowoomba: {
      'Home advantage': 'Not raised. The Sydney papers matter more than the venue does.',
      'Squad depth': '"Travelling nicely", with no detail offered.',
      'History and tradition': 'The side "plays better when it is dismissed" — true his whole life.'
    },
    Rockhampton: {
      'Home advantage': 'At home they are "very hard to beat", and that is where the series is decided.',
      'Squad depth': 'The one doubt: depth "is not what it was", one injury to the halves from trouble.',
      'History and tradition': 'Predicts a win "but only just", with no appeal to past series.'
    }
  },
  summaries: {
    Queensland: {
      'Home advantage': 'Treated as a cause of results, not a venue. The Brisbane crowd is described as doing part of the work, "worth ten points before kick-off".',
      'Squad depth': 'Raised mostly as a risk rather than a strength: a settled spine, but little behind it. One injury to the halves is the common caveat.',
      'Key players': 'Named around the forwards and a settled spine. Continuity matters more than individual form.',
      'History and tradition': 'The dominant reason. Past comebacks are offered as evidence about this series, and being written off is treated as an advantage.'
    },
    'New South Wales': {
      'Home advantage': 'Reframed as travel and recovery. The crowd is dismissed as noise; the away week is the real inconvenience.',
      'Squad depth': 'The dominant reason. Every position has a player in form, and keeping one side together is new enough to be remarked on.',
      'Key players': 'Halves and the forward pack, judged on club form this season rather than Origin history.',
      'History and tradition': 'Acknowledged but resented. Queensland "spirit" is treated as a story rather than a tactic, though lost deciders still sting.'
    }
  }
}
