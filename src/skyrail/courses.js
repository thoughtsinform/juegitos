const gates = (z, ...values) => values.map((value, index) => ({
  kind: 'gate', z, x: index - 1, value
}));
const cache = (z, x, hp, reward) => ({ kind: 'cache', z, x, hp, reward });
const sentry = (z, x, hp, loss) => ({ kind: 'sentry', z, x, hp, loss });

export const COURSES = [
  {
    name: 'Copper Canyon', boss: 'Track Warden', hp: 700, speed: 21,
    start: 5, stop: 575, palette: 'copper',
    rows: [
      gates(110, '+5', '−3', '+3'),
      [cache(180, 0, 44, 'Twin pulse'), sentry(185, -1, 50, 4)],
      gates(255, '−4', '+6', '×2'),
      [cache(329, -1, 85, '+8 bots'), sentry(323, 1, 90, 6)],
      gates(394, '×2', '−6', '+8'),
      [sentry(470, -1, 130, 10), cache(458, 0, 120, 'Arc pulse')],
      gates(519, '−8', '×2', '+7')
    ]
  },
  {
    name: 'Saffron Switchback', boss: 'Railbreaker', hp: 845, speed: 23,
    start: 5, stop: 590, palette: 'saffron',
    rows: [
      gates(96, '−3', '+4', '+6'),
      [cache(162, 1, 56, 'Twin pulse'), sentry(168, 0, 52, 5)],
      gates(226, '×2', '+3', '−8'),
      [sentry(283, -1, 105, 10), cache(302, 1, 82, '+8 bots')],
      gates(349, '×2', '−10', '+6'),
      [cache(422, -1, 128, 'Arc pulse'), sentry(436, 1, 132, 12)],
      gates(477, '−12', '−8', '×2'),
      [sentry(535, 0, 245, 16)]
    ]
  },
  {
    name: 'Violet Basin', boss: 'Basin Sentinel', hp: 870, speed: 24,
    start: 6, stop: 605, palette: 'violet',
    rows: [
      gates(91, '+5', '−5', '+4'),
      [cache(156, -1, 60, 'Twin pulse'), sentry(161, 0, 75, 6)],
      gates(224, '−10', '+5', '×2'),
      [sentry(287, 1, 130, 11), cache(305, -1, 96, '+8 bots')],
      gates(366, '×2', '+8', '−13'),
      [cache(430, 0, 145, 'Arc pulse'), sentry(410, -1, 174, 15), sentry(435, 1, 130, 13)],
      gates(511, '+6', '−16', '×2'),
      [sentry(566, 0, 280, 18)]
    ]
  },
  {
    name: 'Saltglass Flats', boss: 'Glass Guardian', hp: 1015, speed: 25,
    start: 6, stop: 625, palette: 'salt',
    rows: [
      gates(86, '+3', '+7', '−6'),
      [cache(155, 0, 72, 'Twin pulse'), sentry(149, -1, 100, 7)],
      gates(220, '×2', '−11', '+7'),
      [cache(281, 1, 125, '+8 bots'), sentry(276, -1, 160, 15)],
      gates(344, '−16', '×2', '+8'),
      [sentry(403, 0, 190, 16), cache(415, -1, 160, 'Arc pulse')],
      gates(500, '+9', '−19', '×2'),
      [sentry(553, 1, 260, 20), sentry(566, -1, 195, 15)]
    ]
  },
  {
    name: 'Ember Pass', boss: 'Furnace Engine', hp: 1140, speed: 26,
    start: 7, stop: 644, palette: 'ember',
    rows: [
      gates(90, '−7', '+4', '+6'),
      [cache(151, 1, 83, 'Twin pulse'), sentry(145, 0, 95, 8)],
      gates(215, '+7', '×2', '−12'),
      [sentry(278, 0, 165, 14), cache(294, -1, 120, '+8 bots')],
      gates(349, '×2', '+10', '−17'),
      [sentry(405, -1, 215, 17), cache(426, 1, 190, 'Arc pulse'), sentry(432, 0, 240, 19)],
      gates(503, '+8', '−14', '×2'),
      [sentry(571, 0, 360, 22), sentry(585, -1, 245, 18)]
    ]
  },
  {
    name: 'The Sunline', boss: 'Solar Colossus', hp: 1240, speed: 27,
    start: 7, stop: 662, palette: 'sun',
    rows: [
      gates(96, '+8', '−9', '+6'),
      [cache(159, -1, 95, 'Twin pulse'), sentry(162, 1, 125, 10)],
      gates(223, '−15', '+7', '×2'),
      [cache(287, 1, 145, '+8 bots'), sentry(305, 0, 200, 17)],
      gates(355, '×2', '−20', '+10'),
      [sentry(421, -1, 265, 21), cache(439, 0, 218, 'Arc pulse'), sentry(447, 1, 280, 19)],
      gates(515, '+10', '×2', '−26'),
      [sentry(584, 0, 440, 25), sentry(598, 1, 300, 20)]
    ]
  }
];
