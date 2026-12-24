// Template-based creatures: sea (turtle, crab, seahorse, jellyfish) and farm (cow, sheep, pig, horse, prince and princess on horseback).
//
// Kids colour a printed outline. Because the outline is fixed, we know where each body part
// sits relative to the drawing's bounding box, so the cut-out sprite can be split into parts
// (flippers, claws, legs) that rotate independently. All geometry is in "sheet" units.
(function () {
  const SW = 1600;
  const ellipsePts = (cx, cy, rx, ry, a0 = 0, a1 = Math.PI * 2, step = 0.25) => {
    const p = []; for (let a = a0; a <= a1 + 1e-6; a += step) p.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); return p;
  };
  const mirror = (pts) => pts.map(([x, y]) => [SW - x, y]);
  // Catmull-Rom smoothing: turns a few control points into a smooth curve (closed or open).
  const smooth = (pts, closed = true, n = 6) => {
    const out = [], L = pts.length, at = (i) => pts[closed ? (i + L) % L : Math.max(0, Math.min(L - 1, i))];
    for (let i = 0; i < (closed ? L : L - 1); i++) {
      const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      for (let k = 0; k < n; k++) {
        const t = k / n, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map((d) => 0.5 * (2 * p1[d] + (-p0[d] + p2[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t2 + (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * t3)));
      }
    }
    if (!closed) out.push(pts[L - 1]);
    return out;
  };
  const there = (pts) => [...pts, ...pts.slice().reverse()]; // polyline as a (thin) closed path

  // ---------------------------------------------------------------- turtle (side view, facing right)
  const T = {
    shell: [...(() => { const p = []; for (let t = 0; t <= 1.0001; t += 0.05) {
        const u = 1 - t; p.push([u*u*u*440 + 3*u*u*t*480 + 3*u*t*t*1020 + t*t*t*1060, u*u*u*640 + 3*u*u*t*330 + 3*u*t*t*330 + t*t*t*640]); } return p; })(),
      [1000, 690], [760, 705], [520, 690]],
    head: ellipsePts(1150, 590, 95, 62),
    neck: [[1020, 600], [1085, 555], [1095, 640], [1030, 665]],
    front: [[915, 650], [990, 700], [970, 800], [880, 880], [835, 870], [870, 760], [870, 665]],
    back: [[565, 665], [545, 740], [470, 790], [440, 780], [490, 720], [505, 665]],
    tail: [[455, 640], [385, 672], [458, 684]],
    plates: [[620, 560], [770, 505], [915, 560], [770, 625]].map(([cx, cy]) => ellipsePts(cx, cy, 62, 42, 0, Math.PI * 2, Math.PI / 3)),
    rim: [[530, 665], [760, 678], [990, 665]],
    eye: [1180, 572], smile: [[1195, 615], [1222, 622], [1240, 610]],
  };

  // ---------------------------------------------------------------- crab (front view)
  const clawL = (() => {
    const cx = 420, cy = 390, rx = 100, ry = 75, n0 = -2.6, n1 = -1.75, p = [];
    for (let a = n1; a <= n0 + Math.PI * 2; a += 0.2) p.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
    p.push([cx + 10, cy - 5]); return p;
  })();
  const C = {
    body: ellipsePts(800, 620, 270, 160),
    armL: [[575, 570], [520, 520], [470, 470], [495, 445], [545, 492], [600, 540]],
    clawL,
    legsL: [[[565, 640], [450, 610], [390, 690]], [[560, 690], [440, 700], [400, 790]], [[590, 740], [490, 780], [470, 870]]],
    stalkL: [[740, 480], [705, 395]], eyeL: [700, 365],
    smile: [[720, 600], [760, 630], [840, 630], [880, 600]],
  };

  // ---------------------------------------------------------------- seahorse (side view, upright, facing right)
  const S = {
    head: ellipsePts(890, 300, 90, 78),
    snout: [[960, 275], [1095, 287], ...ellipsePts(1100, 301, 14, 15, -Math.PI / 2, Math.PI / 2, 0.5), [960, 335]],
    crown: [[850, 235], [870, 180], [895, 215], [915, 170], [935, 230]],
    body: smooth([[835, 360], [900, 380], [955, 430], [985, 520], [985, 620], [955, 720], [905, 790], [860, 820], [830, 780], [800, 700], [785, 600], [790, 500], [810, 420]]),
    fin: [[800, 540], ...smooth([[740, 548], [705, 610], [740, 675]], false, 5), [800, 680]],
    finRays: [[[790, 565], [725, 575]], [[790, 610], [708, 612]], [[790, 655], [722, 655]]],
    ridges: [[[880, 500], [982, 520]], [[875, 580], [985, 600]], [[868, 660], [968, 680]], [[858, 735], [935, 752]]],
    tail: smooth([[870, 790], [868, 880], [850, 950], [805, 995], [750, 1000], [715, 965], [725, 920], [765, 905], [790, 930]], false, 5),
    eye: [912, 285],
  };

  // ---------------------------------------------------------------- jellyfish (front view, upright)
  const J = (() => {
    const bell = [];
    for (let t = 0; t <= 1.0001; t += 0.05) { // dome as cubic bezier, left rim -> right rim
      const u = 1 - t;
      bell.push([u*u*u*560 + 3*u*u*t*560 + 3*u*t*t*1040 + t*t*t*1040, u*u*u*560 + 3*u*u*t*220 + 3*u*t*t*220 + t*t*t*560]);
    }
    for (let s = 6; s > 0; s--) { // scalloped rim back to the left
      const x0 = 560 + (s / 6) * 480, x1 = 560 + ((s - 1) / 6) * 480;
      bell.push([(x0 + x1) / 2, 598]); bell.push([x1, 560]);
    }
    const tent = [600, 690, 910, 1000].map((x) => [[x, 575], [x - 25, 680], [x + 20, 790], [x - 20, 900], [x + 10, 1000]]);
    // oral arms sway in parallel so they never touch (touching would trap white paper between them)
    const arms = [760, 840].map((x) => [[x, 580], [x - 15, 670], [x + 12, 760], [x - 12, 860]]);
    return {
      bell, tent, arms,
      spots: [ellipsePts(700, 420, 34, 26), ellipsePts(900, 420, 34, 26), ellipsePts(800, 345, 40, 26)],
      eyes: [[750, 480], [850, 480]], smile: [[770, 520], [800, 535], [830, 520]],
    };
  })();

  // ---------------------------------------------------------------- farm animals (side view, facing right)
  // All stand on the ground line G. Legs are separate limbs (walk), the head + neck turns down (graze),
  // the tail swishes. Legs are spaced apart so each one can be cut out on its own.
  const G = 860;
  const cloud = (cx, cy, rx, ry, bumps, depth = 0.07) => {
    const p = [];
    for (let a = 0; a < Math.PI * 2; a += 0.04) { const k = 1 + depth * Math.abs(Math.sin(a * bumps / 2)); p.push([cx + rx * k * Math.cos(a), cy + ry * k * Math.sin(a)]); }
    return p;
  };
  /** Builds a farm-animal definition from its shapes. */
  function farm(o) {
    const legNames = ['bF', 'bN', 'fF', 'fN']; // back-far, back-near, front-far, front-near
    // legs: straight bands (legX, legTop, legW) or drawn shapes (legShapes: [{ pts, pivot }] in the order above)
    const legs = o.legShapes ? o.legShapes.map((l, i) => ({ name: legNames[i], shape: l.pts, pivot: l.pivot }))
      : o.legX.map((x, i) => ({ name: legNames[i], line: [[x, o.legTop], [x, G - o.legW / 2]], w: o.legW }));
    const hooves = o.hooves && !o.legShapes ? legs.map((l) => ({ kind: 'line', pts: [[l.line[0][0] - o.legW / 2 + 3, G - 34], [l.line[0][0] + o.legW / 2 - 3, G - 34]], thin: true })) : [];
    return {
      label: o.label, grazeAngle: o.graze, land: true,
      still: [o.body, ...(o.under || [])],       // the parts of the drawing that never move
      outlines: [
        ...legs.map((l) => (l.shape ? { kind: 'shape', pts: l.shape } : { kind: 'band', pts: l.line, width: l.w })), ...hooves,
        o.tailShape ? { kind: 'shape', pts: o.tailShape } : { kind: 'band', pts: o.tail, width: o.tailW }, ...(o.tailExtra || []).map((pts) => ({ kind: 'shape', pts })),
        ...(o.under || []).map((pts) => ({ kind: 'shape', pts })),
        ...(o.neck || []).map((pts) => ({ kind: 'shape', pts })),           // under the body, so the join is hidden
        { kind: 'shape', pts: o.body }, ...(o.bodyDetail || []).map((pts) => ({ kind: 'shape', pts, thin: true })),
        ...o.headShapes.map((pts) => ({ kind: 'shape', pts })),
        ...(o.headDetail || []).map((d) => (d.r ? { kind: 'dot', at: d.at, r: d.r } : { kind: d.closed ? 'shape' : 'line', pts: d.pts, thin: true })),
        // rider items: { pts } a shape, { line, w } a limb, { at, r } a dot, { thin } a detail line
        ...(o.rider || []).map((d) => d.line ? { kind: 'band', pts: d.line, width: d.w } : d.at ? { kind: 'dot', at: d.at, r: d.r }
          : d.thin ? { kind: 'line', pts: d.thin, thin: true } : { kind: 'shape', pts: d.pts }),
      ],
      parts: [
        ...legs.map((l) => ({ name: l.name, paths: [l.shape ? { pts: l.shape, pad: 7 } : { line: l.line, w: l.w }], pivot: l.pivot || [l.line[0][0], o.legTop + 10], behind: true, keep: [o.body] })),
        { name: 'tail', paths: o.tailShape ? [{ pts: o.tailShape, pad: 7 }] : [{ line: o.tail, w: o.tailW }, ...(o.tailExtra || [])], pivot: o.tailPivot || o.tail[0], behind: true, keep: [o.body] },
        { name: 'head', paths: [...(o.neck || []), ...o.headShapes], pivot: o.headPivot, keep: [o.body],
          // the rider's hand can rest on the neck: leave it to the rider
          minus: o.riderDots ? o.rider.filter((d) => d.pts || d.line).map((d) => (d.line ? { line: d.line, w: d.w - 14 } : { pts: d.pts, pad: 2 })) : null },
        // the rider sways gently in the saddle
        ...(o.rider ? [{ name: 'rider', paths: o.rider.filter((d) => d.pts || d.line || (o.riderDots && d.at)).map((d) => (d.line ? { line: d.line, w: d.w } : d.at ? cloud(d.at[0], d.at[1], d.r + 4, d.r + 4, 1, 0) : d.pts)), pivot: o.seat, keep: [o.body] }] : []),
      ],
    };
  }

  const COW = farm({
    label: 'Cow', graze: 1.0, legTop: 640, legW: 54, legX: [540, 625, 905, 990], hooves: true,
    body: smooth([[480, 470], [620, 440], [800, 452], [980, 440], [1060, 500], [1070, 600], [1020, 690], [800, 705], [580, 700], [480, 660], [455, 560]]),
    bodyDetail: [smooth([[610, 500], [700, 480], [745, 540], [690, 600], [605, 575]]), smooth([[840, 560], [930, 535], [965, 610], [885, 650], [825, 610]])],
    under: [smooth([[715, 690], [775, 690], [770, 735], [742, 748], [718, 735]])],
    tail: smooth([[470, 500], [432, 580], [425, 680]], false, 4), tailW: 16, tailExtra: [smooth([[405, 680], [447, 680], [452, 735], [428, 760], [402, 735]])],
    headShapes: [
      [[1128, 480], [1058, 452], [1084, 492], [1130, 508]],                // ear
      [[1150, 470], [1135, 405], [1178, 460]], [[1212, 472], [1232, 410], [1244, 482]], // horns
      smooth([[1100, 470], [1180, 452], [1250, 480], [1300, 560], [1312, 630], [1262, 662], [1190, 642], [1128, 580]]),
    ],
    headDetail: [{ pts: ellipsePts(1272, 622, 40, 30), closed: true }, { at: [1200, 530], r: 13 }, { at: [1262, 618], r: 7 }, { at: [1290, 616], r: 7 }],
    neck: [smooth([[960, 470], [1080, 462], [1150, 520], [1120, 610], [1040, 660], [960, 640]])],
    headPivot: [1040, 560],
  });

  const SHEEP = farm({
    label: 'Sheep', graze: 1.05, legTop: 670, legW: 40, legX: [560, 640, 885, 965], hooves: true,
    body: cloud(760, 555, 285, 160, 16),
    tail: [[478, 520], [450, 565]], tailW: 40,
    headShapes: [
      [[1080, 500], [1000, 498], [1058, 532]],                               // ear
      smooth([[1050, 470], [1130, 452], [1192, 488], [1218, 560], [1182, 604], [1120, 594], [1066, 540]]),
      cloud(1112, 462, 58, 34, 10, 0.12),                                    // woolly fringe
    ],
    headDetail: [{ at: [1150, 520], r: 12 }, { pts: [[1186, 575], [1200, 582], [1212, 572]] }],
    headPivot: [990, 545],
  });

  const PIG = farm({
    label: 'Pig', graze: 0.85, legTop: 700, legW: 52, legX: [560, 640, 880, 960],
    body: ellipsePts(760, 590, 300, 165, 0, Math.PI * 2, 0.12),
    tail: smooth([[462, 560], [420, 538], [398, 575], [428, 598], [442, 566]], false, 4), tailW: 14,
    headShapes: [
      [[1028, 515], [1052, 438], [1108, 505]],                               // ear
      ellipsePts(1090, 592, 105, 95, 0, Math.PI * 2, 0.15),
      ellipsePts(1196, 625, 38, 44, 0, Math.PI * 2, 0.2),                    // snout
    ],
    headDetail: [{ at: [1205, 610], r: 8 }, { at: [1205, 640], r: 8 }, { at: [1112, 568], r: 12 }, { pts: [[1110, 655], [1135, 670], [1158, 662]] }],
    headPivot: [1010, 600],
  });

  const horseOpts = {
    label: 'Horse', graze: 1.25, legTop: 560, legW: 44, legX: [545, 620, 920, 995], hooves: true,
    body: smooth([[500, 420], [760, 400], [980, 420], [1040, 480], [1020, 580], [780, 612], [540, 600], [470, 540], [470, 460]]),
    tail: smooth([[478, 450], [432, 520], [420, 620], [440, 700]], false, 4), tailW: 46,
    headShapes: [
      [[1098, 252], [1106, 190], [1138, 246]],                               // ear

      smooth([[1070, 272], [1130, 240], [1180, 270], [1270, 350], [1282, 400], [1232, 422], [1150, 382], [1090, 332]]),

    ],
    headDetail: [{ at: [1152, 300], r: 12 }, { at: [1256, 388], r: 7 }],
    neck: [[[900, 470], [1000, 320], [1080, 255], [1140, 300], [1060, 420], [1030, 540], [920, 540]],
      [[905, 440], [975, 320], [1045, 258], [1084, 240], [1022, 336], [962, 450]]],  // neck, mane
    headPivot: [920, 500],
  };
  const HORSE = farm(horseOpts);

  // Riders sit on the horse's back (seat ~ [755, 420]), facing right like the horse.
  const riderFace = [{ at: [784, 246], r: 7 }, { thin: [[776, 272], [790, 279], [802, 270]] }];
  const crown = (y) => [[724, y + 50], [724, y], [743, y + 26], [760, y - 8], [777, y + 26], [796, y], [796, y + 52]];
  const PRINCE_RIDER = [
      { pts: smooth([[705, 292], [748, 288], [712, 400], [672, 478], [628, 462], [668, 380]]) },   // cape
      { line: [[748, 430], [808, 458], [804, 540]], w: 46 },                                      // leg
      { pts: [[778, 532], [834, 532], [846, 572], [772, 574]] },                                   // boot
      { pts: smooth([[716, 298], [792, 298], [808, 360], [802, 442], [718, 442], [704, 370]]) },   // tunic
      { thin: [[710, 400], [806, 400]] },                                                          // belt
      { line: [[788, 322], [832, 372], [878, 382]], w: 34 },                                      // arm
      { pts: ellipsePts(886, 382, 20, 20, 0, Math.PI * 2, 0.4) },                                 // hand
      { pts: ellipsePts(758, 250, 44, 46, 0, Math.PI * 2, 0.2) },                                 // head
      { pts: [[714, 250], [718, 212], [760, 198], [802, 212], [806, 234], [762, 224], [742, 254], [728, 280]] }, // hair
      { pts: crown(162) }, ...riderFace,
  ];
  const PRINCE = farm({ ...horseOpts, label: 'Prince', graze: 0.9, seat: [755, 430], rider: PRINCE_RIDER });
  const PRINCESS_RIDER = [
      { pts: smooth([[712, 236], [722, 198], [766, 190], [806, 214], [800, 252], [772, 244], [754, 300], [740, 366], [702, 362], [698, 296]]) }, // long hair
      { pts: smooth([[720, 300], [792, 300], [806, 370], [850, 470], [864, 560], [742, 578], [656, 556], [688, 452], [712, 370]]) },        // gown
      { thin: [[710, 382], [806, 382]] },                                                         // waist
      { line: [[788, 322], [828, 370], [876, 380]], w: 30 },                                     // arm
      { pts: ellipsePts(882, 380, 18, 18, 0, Math.PI * 2, 0.4) },                                // hand
      { pts: ellipsePts(758, 250, 42, 44, 0, Math.PI * 2, 0.2) },                                // head
      { pts: [[722, 240], [730, 208], [770, 200], [800, 218], [797, 234], [768, 222], [744, 234]] }, // fringe
      { pts: crown(166) }, ...riderFace,
  ];
  const PRINCESS = farm({ ...horseOpts, label: 'Princess', graze: 0.9, seat: [755, 430], rider: PRINCESS_RIDER });

  // ---- the realistic horse (sheet design 2), traced from "Standing Horse Outline Drawing" (OpenClipart, CC0,
  // freesvg.org/standing-horse-outline-drawing), mirrored to face right and split into pieces. The tail is redrawn to hang
  // clear of the hind legs. Its sheet shows only the outer outline. Drawings made on the first horse sheets keep the
  // HORSE / PRINCE / PRINCESS rigs above.
  const horse2Opts = {
    label: 'Horse', graze: 1.4,
    body: [[359, 387], [371, 369], [383, 357], [406, 341], [449, 305], [470, 292], [493, 282], [510, 279], [545, 275], [562, 275], [669, 290], [746, 297], [821, 297], [871, 288], [905, 302], [942, 362], [972, 430], [975, 472], [967, 484], [968, 487], [960, 502], [953, 511], [936, 523], [880, 540], [833, 534], [789, 535], [731, 539], [685, 536], [650, 527], [614, 511], [587, 494], [573, 491], [540, 565], [480, 592], [420, 578], [352, 556], [351, 523], [342, 475], [342, 446], [345, 428]],
    legShapes: [
      { pts: [[454, 597], [401, 657], [385, 682], [386, 726], [375, 768], [380, 783], [398, 810], [401, 819], [393, 822], [377, 823], [355, 815], [352, 811], [349, 803], [349, 795], [352, 792], [352, 788], [344, 770], [342, 745], [339, 722], [336, 700], [340, 670], [346, 630], [352, 590], [360, 550], [380, 520], [430, 540], [450, 580]], pivot: [400, 570] },
      { pts: [[573, 491], [565, 502], [558, 519], [548, 576], [543, 591], [525, 630], [510, 654], [495, 690], [496, 712], [504, 748], [525, 801], [552, 830], [563, 846], [562, 850], [552, 853], [536, 853], [520, 850], [508, 844], [509, 839], [506, 829], [507, 820], [502, 814], [494, 813], [488, 804], [449, 660], [460, 630], [459, 604], [454, 597], [440, 560], [470, 505], [540, 470]], pivot: [510, 560] },
      { pts: [[936, 523], [919, 572], [908, 644], [898, 691], [896, 723], [898, 762], [905, 788], [920, 813], [920, 820], [918, 822], [910, 825], [890, 823], [880, 818], [874, 808], [872, 797], [876, 788], [867, 781], [864, 777], [869, 746], [870, 701], [870, 680], [865, 674], [860, 640], [858, 580], [862, 535]], pivot: [900, 560] },
      { pts: [[861, 678], [852, 697], [843, 736], [837, 777], [833, 781], [838, 785], [840, 797], [842, 800], [840, 805], [843, 817], [861, 842], [865, 857], [862, 860], [828, 860], [817, 853], [813, 845], [812, 830], [816, 825], [816, 821], [813, 814], [809, 809], [802, 807], [801, 796], [813, 749], [822, 687], [823, 650], [828, 626], [838, 546], [838, 538], [833, 534], [880, 530], [885, 560], [878, 620]], pivot: [850, 565] },
    ],
    tailShape: [[362, 385], [320, 425], [285, 480], [258, 550], [240, 630], [232, 715], [238, 785], [255, 828], [278, 842], [296, 826], [290, 770], [287, 700], [290, 625], [300, 555], [320, 495], [345, 445], [372, 405], [396, 368]],
    tailPivot: [380, 380], tail: [[380, 380]],
    headShapes: [],
    neck: [[[871, 288], [901, 275], [925, 260], [991, 234], [1016, 221], [1043, 215], [1072, 205], [1101, 199], [1148, 160], [1151, 160], [1148, 180], [1152, 184], [1188, 160], [1190, 168], [1185, 188], [1180, 200], [1174, 209], [1188, 225], [1191, 224], [1206, 256], [1227, 281], [1266, 336], [1266, 361], [1256, 375], [1250, 380], [1227, 379], [1223, 377], [1207, 359], [1181, 346], [1150, 327], [1142, 324], [1119, 320], [1104, 314], [1072, 336], [1053, 353], [1014, 405], [1001, 419], [975, 472], [930, 470], [880, 380], [870, 300]]],
    headPivot: [915, 360],   // high at the withers, so the topline stays smooth while grazing
  };
  const shiftRider = (items, dx, dy) => { const m = (p) => p.map(([x, y]) => [x + dx, y + dy]);
    return items.map((d) => d.pts ? { ...d, pts: m(d.pts) } : d.line ? { ...d, line: m(d.line) } : d.at ? { ...d, at: [d.at[0] + dx, d.at[1] + dy] } : d.thin ? { ...d, thin: m(d.thin) } : d); };
  const HORSE2 = farm(horse2Opts);
  const PRINCE2 = farm({ ...horse2Opts, label: 'Prince', graze: 0.9, seat: [720, 290], rider: [...shiftRider(PRINCE_RIDER, -35, -143), { pts: [[640, 310], [672, 262], [690, 268], [700, 305]] }], riderDots: true });
  const PRINCESS2 = farm({ ...horse2Opts, label: 'Princess', graze: 0.9, seat: [720, 290], rider: shiftRider(PRINCESS_RIDER, -35, -143), riderDots: true });

  // outlines: what the printed template shows. kind: 'shape' (closed), 'line', 'band' (a thick limb), 'dot'
  const DEFS = {
    turtle: {
      label: 'Turtle',
      outlines: [
        { kind: 'shape', pts: T.back }, { kind: 'shape', pts: T.tail }, { kind: 'shape', pts: T.shell },
        ...T.plates.map((pts) => ({ kind: 'shape', pts, thin: true })),
        { kind: 'line', pts: T.rim, thin: true },
        { kind: 'shape', pts: T.neck }, { kind: 'shape', pts: T.head }, { kind: 'shape', pts: T.front },
        { kind: 'dot', at: T.eye, r: 15 }, { kind: 'line', pts: T.smile, thin: true },
      ],
      parts: [
        { name: 'back', paths: [T.back], pivot: [535, 665], behind: true, keep: [T.shell] },
        { name: 'front', paths: [T.front], pivot: [895, 660], keep: [T.shell] },
      ],
    },
    crab: {
      label: 'Crab',
      outlines: [
        ...[0, 1].flatMap((s) => {
          const m = s ? mirror : (p) => p;
          return [
            ...C.legsL.map((l) => ({ kind: 'band', pts: m(l), width: 30 })),
            { kind: 'band', pts: m(C.stalkL), width: 16 },
            { kind: 'shape', pts: m(C.armL) }, { kind: 'shape', pts: m(C.clawL) },
            { kind: 'shape', pts: ellipsePts(m([C.eyeL])[0][0], C.eyeL[1], 34, 34) },
          ];
        }),
        { kind: 'shape', pts: C.body }, { kind: 'line', pts: C.smile, thin: true },
      ],
      parts: [
        { name: 'clawL', paths: [C.armL, C.clawL], pivot: [585, 560], keep: [C.body] },
        { name: 'clawR', paths: [mirror(C.armL), mirror(C.clawL)], pivot: mirror([[585, 560]])[0], keep: [C.body] },
        { name: 'legsL', paths: C.legsL.map(there), pivot: [575, 690], behind: true, keep: [C.body] },
        { name: 'legsR', paths: C.legsL.map((l) => there(mirror(l))), pivot: mirror([[575, 690]])[0], behind: true, keep: [C.body] },
      ],
    },
    seahorse: {
      label: 'Seahorse',
      outlines: [
        { kind: 'band', pts: S.tail, width: 46 },
        { kind: 'shape', pts: S.fin }, ...S.finRays.map((pts) => ({ kind: 'line', pts, thin: true })),
        { kind: 'shape', pts: S.crown }, { kind: 'shape', pts: S.snout },
        { kind: 'shape', pts: S.body }, { kind: 'shape', pts: S.head },
        ...S.ridges.map((pts) => ({ kind: 'line', pts, thin: true })),
        { kind: 'dot', at: S.eye, r: 14 },
      ],
      parts: [
        { name: 'fin', paths: [S.fin], pivot: [800, 610], behind: true, keep: [S.body] },
        { name: 'tail', paths: [{ line: S.tail, w: 46 }], pivot: [868, 800], behind: true, keep: [S.body] },
      ],
    },
    jelly: {
      label: 'Jellyfish',
      outlines: [
        ...J.tent.map((pts) => ({ kind: 'band', pts, width: 26 })),
        ...J.arms.map((pts) => ({ kind: 'band', pts, width: 44 })),
        { kind: 'shape', pts: J.bell },
        ...J.spots.map((pts) => ({ kind: 'shape', pts, thin: true })),
        ...J.eyes.map((at) => ({ kind: 'dot', at, r: 14 })),
        { kind: 'line', pts: J.smile, thin: true },
      ],
      parts: [
        ...J.tent.map((pts, i) => ({ name: 't' + i, paths: [there(pts)], pivot: pts[0], behind: true, keep: [J.bell] })),
        ...J.arms.map((pts, i) => ({ name: 'a' + i, paths: [{ line: pts, w: 44 }], pivot: pts[0], behind: true, keep: [J.bell] })),
      ],
      squashPivot: [800, 450], // bell pulses around here
    },
    cow: COW, sheep: SHEEP, pig: PIG, horse: HORSE, prince: PRINCE, princess: PRINCESS,
    // second sheet design of the same kinds: printed for new drawings (see DESIGNS)
    horse2: { ...HORSE2, kind: 'horse', outlineOnly: true }, prince2: { ...PRINCE2, kind: 'prince', outlineOnly: true },
    princess2: { ...PRINCESS2, kind: 'princess', outlineOnly: true },
  };
  // bounding box of each outline = bounding box of a well-coloured cut-out
  for (const def of Object.values(DEFS)) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const o of def.outlines) {
      const m = o.kind === 'band' ? o.width / 2 + 4 : o.kind === 'dot' ? o.r : 6;
      for (const [x, y] of o.pts || [o.at]) { x0 = Math.min(x0, x - m); y0 = Math.min(y0, y - m); x1 = Math.max(x1, x + m); y1 = Math.max(y1, y + m); }
    }
    def.bbox = { x0, y0, x1, y1 };
  }

  const pathOf = (g, pts) => { g.beginPath(); g.moveTo(...pts[0]); for (const p of pts.slice(1)) g.lineTo(...p); g.closePath(); };

  /** Split a cut-out sprite of a coloured template into a rig of moving parts. */
  function buildRig(sprite, type) {
    const def = DEFS[type], b = def.bbox;
    const W = sprite.width, H = sprite.height;
    const kx = W / (b.x1 - b.x0), ky = H / (b.y1 - b.y0);
    const toSprite = ([x, y]) => [(x - b.x0) * kx, (y - b.y0) * ky];
    const sheetXf = (g) => g.setTransform(kx, 0, 0, ky, -b.x0 * kx, -b.y0 * ky);
    // a part path is a closed shape (array of points; padded a little) or a limb { line, w } (stroked a bit wider than drawn)
    const mask = (g, path) => {
      sheetXf(g); g.lineJoin = 'round'; g.lineCap = 'round';
      if (path.line) { g.beginPath(); g.moveTo(...path.line[0]); for (const q of path.line.slice(1)) g.lineTo(...q); g.lineWidth = path.w + 14; g.stroke(); }
      else { pathOf(g, path.pts || path); g.fill(); g.lineWidth = path.pad ? path.pad * 2 : 34; g.stroke(); }
    };
    const base = document.createElement('canvas'); base.width = W; base.height = H;
    const bg = base.getContext('2d'); bg.drawImage(sprite, 0, 0);
    bg.globalCompositeOperation = 'destination-out';
    const parts = [];
    for (const p of def.parts) {
      for (const path of p.paths) mask(bg, path);
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d');
      for (const path of p.paths) mask(g, path);
      if (p.minus) { g.globalCompositeOperation = 'destination-out'; for (const path of p.minus) mask(g, path); }
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-in'; g.drawImage(sprite, 0, 0);
      parts.push({ name: p.name, canvas: c, pivot: toSprite(p.pivot), behind: !!p.behind });
    }
    // restore the body ("keep" areas) so moving parts never leave holes in it
    for (const p of def.parts) for (const keep of p.keep || []) {
      bg.save(); bg.globalCompositeOperation = 'source-over';
      sheetXf(bg); pathOf(bg, keep); bg.clip();
      bg.setTransform(1, 0, 0, 1, 0, 0); bg.drawImage(sprite, 0, 0); bg.restore();
    }
    const sw = sweepSlivers(base, parts, W, H,
      (g) => { for (const p of def.parts) for (const keep of p.keep || []) { sheetXf(g); pathOf(g, keep); g.fill(); } },
      def.still && ((g) => { for (const st of def.still) { sheetXf(g); pathOf(g, st); g.fill(); } }));
    return { type, base: sw.base.canvas, baseX: sw.base.x, baseY: sw.base.y, parts, swept: sw.moved, width: W, height: H, squashPivot: def.squashPivot ? toSprite(def.squashPivot) : null };
  }

  // A drawing never lines up with the sheet perfectly, so a moving part's cut can miss a thin strip
  // of its outline (or a crumb at a hoof). Left on the body, it stays put while the leg swings and
  // shows as a hairline. Hand every such sliver next to a moving part over to that part.
  // drawStill (optional) paints what never moves; anything outside it is fair game, however thick.
  function sweepSlivers(base, parts, W, H, drawKeep, drawStill) {
    // Pixels are read once, worked on as arrays, then written into brand-new canvases: a canvas that
    // has been read back gets moved off the graphics card by the browser, and these are drawn every frame.
    const N = W * H;
    const bd = base.getContext('2d').getImageData(0, 0, W, H), A = new Uint8Array(N);
    for (let i = 0; i < N; i++) A[i] = bd.data[i * 4 + 3] > 0 ? 1 : 0;        // soft edge pixels too
    const D = new Int32Array(N);
    const grow = (m, r, on) => {              // dilate (on = 1) or erode (on = 0) by r steps of 4-neighbours
      const BIG = 1 << 29;                    // two-pass city-block distance to the nearest "on" pixel
      for (let i = 0; i < N; i++) D[i] = m[i] === on ? 0 : BIG;
      for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) if (D[i]) {
        let d = D[i]; if (x > 0 && D[i - 1] + 1 < d) d = D[i - 1] + 1; if (y > 0 && D[i - W] + 1 < d) d = D[i - W] + 1; D[i] = d; }
      for (let y = H - 1, i = N - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--, i--) if (D[i]) {
        let d = D[i]; if (x < W - 1 && D[i + 1] + 1 < d) d = D[i + 1] + 1; if (y < H - 1 && D[i + W] + 1 < d) d = D[i + W] + 1; D[i] = d; }
      const out = new Uint8Array(N);
      for (let i = 0; i < N; i++) out[i] = D[i] <= r ? on : 1 - on;
      return out;
    };
    // thin bits: what an opening (shrink 3px, grow back) removes: lines up to a marker's width
    const solid = grow(grow(A, 3, 0), 3, 1);
    const cand = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (A[i] && !solid[i]) cand[i] = 1;
    // crumbs: pieces not joined to the main body
    const lab = new Int32Array(N), sizes = [0];
    for (let i = 0; i < N; i++) if (A[i] && !lab[i]) {
      const id = sizes.length; let n = 0; const st = [i]; lab[i] = id;
      while (st.length) { const j = st.pop(); n++; const x = j % W;
        for (const k of [x > 0 ? j - 1 : -1, x < W - 1 ? j + 1 : -1, j - W, j + W]) if (k >= 0 && k < N && A[k] && !lab[k]) { lab[k] = id; st.push(k); } }
      sizes.push(n);
    }
    let main = 1; for (let k = 2; k < sizes.length; k++) if (sizes[k] > sizes[main]) main = k;
    for (let i = 0; i < N; i++) if (A[i] && lab[i] !== main) cand[i] = 1;
    if (drawStill) {
      const sc = document.createElement('canvas'); sc.width = W; sc.height = H;
      const sg = sc.getContext('2d'); drawStill(sg);
      const sd = sg.getImageData(0, 0, W, H).data, still = new Uint8Array(N);
      for (let i = 0; i < N; i++) still[i] = sd[i * 4 + 3] > 0 ? 1 : 0;
      const grown = grow(still, Math.max(4, Math.round(Math.max(W, H) * 0.012)), 1);   // + the outline drawn around it
      for (let i = 0; i < N; i++) cand[i] = A[i] && !grown[i] ? 1 : 0;      // only what lies outside it
    } else {
    // never take the joints the body keeps on purpose
    const kc = document.createElement('canvas'); kc.width = W; kc.height = H;
    const kg = kc.getContext('2d'); drawKeep(kg);
    const kd = kg.getImageData(0, 0, W, H).data;
    for (let i = 0; i < N; i++) if (kd[i * 4 + 3] > 0) cand[i] = 0;
    }
    const R = Math.max(5, Math.round(Math.max(W, H) * 0.02));
    let moved = 0;
    // Each piece is cropped to the pixels it has (a leg is a small fraction of the whole animal) and
    // remembers where it sits: the screen draws every piece of every animal each frame, and without a
    // graphics card doing the work, drawing whole-animal-sized, mostly empty pictures is what slows it down.
    const fresh = (data) => {
      const a = data.data; let x0 = W, y0 = H, x1 = -1, y1 = -1;
      for (let y = 0, i = 3; y < H; y++) for (let x = 0; x < W; x++, i += 4) if (a[i]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      const c = document.createElement('canvas');
      if (x1 < 0) { c.width = c.height = 1; return { canvas: c, x: 0, y: 0 }; }
      x0 = Math.max(0, x0 - 2); y0 = Math.max(0, y0 - 2); x1 = Math.min(W - 1, x1 + 2); y1 = Math.min(H - 1, y1 + 2);   // a clear margin, so scaled edges blend as before
      c.width = x1 - x0 + 1; c.height = y1 - y0 + 1;
      c.getContext('2d').putImageData(data, -x0, -y0, x0, y0, c.width, c.height);
      return { canvas: c, x: x0, y: y0 };
    };
    for (const p of parts) {
      const pd = p.canvas.getContext('2d').getImageData(0, 0, W, H);
      const M = new Uint8Array(N); for (let i = 0; i < N; i++) M[i] = pd.data[i * 4 + 3] > 40 ? 1 : 0;
      const near = grow(M, R, 1);
      let n = 0;
      for (let i = 0; i < N; i++) if (cand[i] && near[i]) {
        const q = i * 4;
        for (let c = 0; c < 4; c++) pd.data[q + c] = bd.data[q + c];
        bd.data[q + 3] = 0; cand[i] = 0; n++;
      }
      const f = fresh(pd); p.canvas = f.canvas; p.ox = f.x; p.oy = f.y; moved += n;
    }
    return { base: fresh(bd), moved };   // base: { canvas, x, y }
  }

  /** squash: optional [sx, sy] applied around the rig's squashPivot (jellyfish bell pulse). */
  function drawRig(ctx, rig, x, y, w, facing, angles, tilt = 0, alpha = 1, squash = null) {
    const s = w / rig.width;
    ctx.save();
    if (alpha !== 1) ctx.globalAlpha *= alpha;
    ctx.translate(x, y); ctx.rotate(tilt); ctx.scale((facing || 0.001) * s, s); ctx.translate(-rig.width / 2, -rig.height / 2);
    if (squash && rig.squashPivot) {
      const [px, py] = rig.squashPivot;
      ctx.translate(px, py); ctx.scale(squash[0], squash[1]); ctx.translate(-px, -py);
    }
    const part = (p) => {
      ctx.save(); ctx.translate(...p.pivot); ctx.rotate(angles[p.name] || 0); ctx.translate(-p.pivot[0], -p.pivot[1]);
      ctx.drawImage(p.canvas, p.ox || 0, p.oy || 0); ctx.restore();
    };
    for (const p of rig.parts) if (p.behind) part(p);
    ctx.drawImage(rig.base, rig.baseX || 0, rig.baseY || 0);
    for (const p of rig.parts) if (!p.behind) part(p);
    ctx.restore();
  }

  // Poses. Turtle: phase advances ~1.4 rad/s. Crab: step advances while walking.
  const turtlePose = (phase) => ({ front: Math.sin(phase) * 0.55 + 0.1, back: Math.sin(phase + 1.2) * 0.3 });
  function crabPose(step, walking, snap, t) {
    const legs = walking ? Math.sin(step) * 0.22 : 0;          // same direction both sides = sideways scuttle
    const snapA = snap > 0 ? Math.abs(Math.sin(snap * 14)) * 0.35 : 0;
    const wave = Math.sin(t * 1.5) * 0.08;
    return { legsL: legs, legsR: legs, clawL: wave + snapA, clawR: -wave - snapA };
  }

  // Seahorse: fin flutters fast, tail curls slowly.
  const seahorsePose = (t, phase) => ({ fin: Math.sin(t * 22) * 0.18, tail: Math.sin(phase * 0.6) * 0.16 });
  // Jellyfish: squeeze 0..1 = bell contraction; tentacles sway with a lag, and stream back while rising.
  function jellyPose(t, squeeze) {
    const a = {};
    for (let i = 0; i < 4; i++) a['t' + i] = Math.sin(t * 1.6 + i * 1.3) * 0.09 + (i < 2 ? -1 : 1) * squeeze * 0.06;
    for (let i = 0; i < 2; i++) a['a' + i] = Math.sin(t * 2.1 + i * 2.5) * 0.08;
    return a;
  }
  const jellySquash = (squeeze) => [1 - 0.16 * squeeze, 1 + 0.1 * squeeze];

  /**
   * Farm animals. walk 0..1 (blends legs in/out), step = stride phase, graze 0..1 (head down),
   * t = time. Diagonal leg pairs move together, like a real walk.
   */
  function farmPose(type, step, walk, graze, t, seed = 0) {
    const a = Math.sin(step) * 0.34 * walk;
    const nibble = graze > 0.85 ? Math.sin(t * 7 + seed) * 0.05 : 0;
    return {
      fN: a, bF: a, fF: -a, bN: -a,
      head: graze * DEFS[type].grazeAngle + nibble + Math.sin(step * 2) * 0.035 * walk + Math.sin(t * 0.7 + seed) * 0.04 * (1 - graze),
      tail: Math.sin(t * 2.4 + seed) * 0.22 + Math.sin(t * 5.1 + seed) * 0.06,
      rider: Math.sin(step * 2) * 0.025 * walk + graze * 0.05,   // bobs with the stride, leans forward while the horse grazes
    };
  }

  /** SVG markup of a printable template. */
  function templateSVG(type, { outlineOnly } = {}) {
    const def = DEFS[type], b = def.bbox, pad = 70;
    if (outlineOnly === undefined) outlineOnly = !!def.outlineOnly;
    const vb = [b.x0 - pad, b.y0 - pad, b.x1 - b.x0 + pad * 2, b.y1 - b.y0 + pad * 2];
    const d = (pts, closed) => 'M' + pts.map((p) => p.map(Math.round).join(' ')).join(' L') + (closed ? ' Z' : '');
    const ink = '#8c8c8c';
    let s = `<svg viewBox="${vb.join(' ')}" xmlns="http://www.w3.org/2000/svg" fill="none" stroke="${ink}" stroke-linejoin="round" stroke-linecap="round">`;
    if (outlineOnly) {
      // every piece stroked first, then every piece filled white on top: only the outer edge of the whole animal is left
      const solid = def.outlines.filter((o) => o.kind === 'shape' && !o.thin || o.kind === 'band');
      for (const o of solid) s += o.kind === 'band' ? `<path d="${d(o.pts)}" stroke-width="${o.width + 8}"/>` : `<path d="${d(o.pts, true)}" stroke-width="12"/>`;
      for (const o of solid) s += o.kind === 'band' ? `<path d="${d(o.pts)}" stroke="#fff" stroke-width="${o.width - 2}"/>` : `<path d="${d(o.pts, true)}" fill="#fff" stroke="none"/>`;
      return s + '</svg>';
    }
    for (const o of def.outlines) {
      if (o.kind === 'dot') s += `<circle cx="${o.at[0]}" cy="${o.at[1]}" r="${o.r}" fill="${ink}" stroke="none"/>`;
      else if (o.kind === 'band') s += `<path d="${d(o.pts)}" stroke-width="${o.width + 8}"/><path d="${d(o.pts)}" stroke="#fff" stroke-width="${o.width - 2}"/>`;
      else s += `<path d="${d(o.pts, o.kind === 'shape')}" fill="${o.kind === 'shape' ? '#fff' : 'none'}" stroke-width="${o.thin ? 4 : 6}"/>`;
    }
    return s + '</svg>';
  }

  window.Creatures = {
    DEFS, buildRig, drawRig, turtlePose, crabPose, seahorsePose, jellyPose, jellySquash, farmPose, templateSVG,
    TYPES: ['fish', 'turtle', 'crab', 'seahorse', 'jelly', 'cow', 'sheep', 'pig', 'horse', 'prince', 'princess', 'animal'],
    OCEAN: ['fish', 'turtle', 'crab', 'seahorse', 'jelly'],
    LAND: ['cow', 'sheep', 'pig', 'horse', 'prince', 'princess', 'animal'],   // 'animal' = any freehand land animal
    // A kind can have more than one sheet design. DESIGNS names the one printed now; older sheets keep working.
    DESIGNS: { horse: 'horse2', prince: 'prince2', princess: 'princess2' },
    /** every printable sheet: the kinds plus their other designs */
    get SHEETS() { return [...this.TYPES.filter((k) => DEFS[k]), ...Object.keys(DEFS).filter((k) => DEFS[k].kind)]; },
    /** the kind a sheet belongs to (horse2 -> horse) */
    kindOf: (sheet) => (DEFS[sheet] && DEFS[sheet].kind) || sheet,
    /** the sheet printed now for a kind */
    sheetFor(kind) { return this.DESIGNS[kind] || kind; },
    /** the rig of a saved drawing: its own design, or the first design for drawings saved before designs existed */
    rigType: (item) => (item.design && DEFS[item.design] && DEFS[item.design].kind === item.type ? item.design : item.type),
  };
})();
