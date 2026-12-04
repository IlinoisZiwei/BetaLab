import movementRoutes from "../../data/movementRoutes.json" with { type: "json" }
import gymBRoutes from "../../data/gymBRoutes.json" with { type: "json" }
import type { Level } from "./level.ts"

// Manually reviewed visible contact locations in each ORIGINAL image's pixels.
// Multiple points on a large rail/volume are separate game contact locations.
// These practice lines, endpoints and scales are not surveyed route rules.
// The two demo walls retain their existing authenticated image endpoints.
type Definition = {
  routeId: string
  size: readonly [number, number]
  scale: number
  points: readonly (readonly [number, number, number])[]
  start?: readonly [number, number, number, number]
  viewBox?: Level["viewBox"]
  color?: string
}
const definitions: readonly Definition[] = [
  { routeId: "demo-trial1", size: [720,1280], scale: 1.4, start: [9,9,1,2], color: "Teal", points: [
    [370,833,9],[434,821,24],[457,798,11],[485,775,12],[463,751,17],
    [437,708,11],[418,681,11],[395,639,16],[439,573,14],[465,548,10],
    [469,483,12],[467,461,10],[470,421,13],[446,399,12],[425,380,17],
  ] },
  { routeId: "demo-trial3", size: [720,1280], scale: 1.1, start: [4,4,1,2], color: "White", points: [
    [303,923,9],[395,856,9],[367,792,9],[382,604,13],[399,552,15],
    [408,478,12],[286,345,13],[349,289,10],
  ] },
  { routeId: "movement-7518-black-strips", size: [1448,1086], scale: .8, start: [3,3,2,1], points: [
    [210,643,13],[243,643,17],[308,316,22],[370,338,22],[423,358,22],
    [495,331,22],[557,353,23],[612,285,16],
  ] },
  { routeId: "movement-7518-blue", size: [1448,1086], scale: .7, points: [
    [833,879,11],[831,808,12],[799,630,28],[614,711,10],[600,723,9],
    [568,554,9],[493,363,12],[255,470,10],[307,642,12],[162,624,12],[128,254,10],
  ] },
  { routeId: "movement-7518-green", size: [1448,1086], scale: .52, points: [
    [490,906,7],[491,874,7],[444,726,14],[478,711,21],[701,342,8],[711,333,6],[1144,78,16],
  ] },
  { routeId: "movement-7518-red", size: [1448,1086], scale: .5, points: [
    [270,665,22],[368,598,10],[381,582,7],[277,410,8],[273,389,10],
    [731,599,7],[731,582,7],[740,501,8],[785,461,11],[747,135,10],
  ] },
  { routeId: "movement-7518-teal", size: [1448,1086], scale: 1, points: [
    [1196,962,27],[1184,887,27],[1180,785,26],[1174,719,26],[1027,678,27],
    [1125,609,21],[1084,578,23],[1121,576,23],[1114,484,21],[1145,480,25],
    [1180,482,23],[1107,395,24],[1145,392,26],[1132,304,28],
  ] },
  { routeId: "movement-7518-yellow", size: [1448,1086], scale: .8, points: [
    [642,748,23],[752,701,22],[703,575,10],[942,571,42],[1007,444,44],[837,443,9],[1018,140,43],
  ] },
  { routeId: "movement-7519-black", size: [1448,1086], scale: 1, points: [
    [938,901,26],[934,793,16],[926,658,29],[924,591,25],[920,526,24],
    [916,405,26],[914,344,26],[819,278,20],[998,199,18],
  ] },
  { routeId: "movement-7519-green", size: [1448,1086], scale: .85, points: [
    [385,896,31],[249,825,29],[195,756,30],[431,655,27],[292,566,17],
    [266,535,17],[178,393,20],[200,366,18],[316,214,22],
  ] },
  { routeId: "gymb-7759-blue", size: [1086,1448], scale: .85, points: [
    [310,1057,35],[349,987,23],[264,888,33],[222,826,38],[385,763,34],
    [505,721,9],[536,662,28],[455,543,7],[432,529,8],[325,448,37],
  ] },
  { routeId: "gymb-7759-maroon", size: [1086,1448], scale: .9, start: [3,3,1,2], points: [
    [54,1208,9],[232,1192,10],[39,1173,9],[145,1159,6],[240,1130,6],
    [238,1107,7],[82,1096,8],[35,1087,18],[174,1040,13],[216,911,6],
    [155,863,10],[172,691,28],
  ] },
  { routeId: "gymb-7759-orange", size: [1086,1448], scale: 1.35, points: [
    [389,1202,16],[419,1184,18],[534,1146,21],[578,1110,27],[376,1126,12],
    [450,1087,12],[552,1060,10],
  ] },
  { routeId: "gymb-7759-pink", size: [1086,1448], scale: .8, points: [
    [71,1129,15],[200,957,9],[623,1051,28],[679,1022,24],[1007,806,26],
    [980,688,30],[894,624,34],[752,677,34],[1055,596,14],[1038,499,35],
  ] },
  { routeId: "gymb-7759-red", size: [1086,1448], scale: 1.4, start: [2,3,1,1], points: [
    [115,975,18],[103,937,23],[202,955,20],[109,834,23],
  ] },
  { routeId: "gymb-7759-yellow", size: [1086,1448], scale: 1.1, points: [
    [318,918,9],[432,813,9],[477,759,10],[486,742,9],[337,666,16],
    [355,583,35],[121,559,31],[113,497,28],
  ] },
  { routeId: "gymb-7760-blue", size: [1086,1448], scale: .85, points: [
    [958,1042,36],[975,966,25],[871,866,33],[821,804,37],[987,724,35],
    [1041,461,8],[1013,453,9],[880,404,39],
  ] },
  { routeId: "gymb-7760-green", size: [1086,1448], scale: .8, points: [
    [235,1098,19],[173,1048,18],[547,1073,17],[483,1064,16],[598,1001,23],
    [553,786,27],[471,746,25],[500,633,31],[499,558,35],[339,444,42],
    [264,474,19],[128,592,20],[105,424,18],
  ] },
  { routeId: "gymb-7760-maroon", size: [1086,1448], scale: 1.1, points: [
    [677,1057,21],[802,1021,16],[777,862,10],[731,752,10],[746,733,12],[752,678,30],
  ] },
  { routeId: "gymb-7760-pink", size: [1086,1448], scale: 1, points: [
    [714,1102,16],[619,1057,12],[617,1034,14],[602,1003,21],[529,1000,12],
    [509,980,12],[489,958,12],[465,940,13],[433,954,16],[404,875,15],
    [380,847,17],[354,823,17],[300,776,24],[281,743,24],[345,642,22],[197,565,25],
  ] },
  // Keep the original level, even though it follows the first ten cards.
  { routeId: "movement-7520-blue", size: [1448,1086], scale: 1, viewBox: [0,0,900,1086], points: [
    [669,906,44],[502,786,23],[637,616,34],[425,537,47],[499,468,49],
    [539,369,49],[480,267,50],[218,117,57],[88,77,35],
  ] },
]
const photos = [...movementRoutes, ...gymBRoutes]
function makeLevel(definition: Definition): Level {
  const { routeId, scale, size, points } = definition
  const photo = photos.find(route => route.id === routeId)
  const holds = points.map(([x,y,radius], index) => ({ id: index+1, x: x*scale, y: y*scale, radius: radius*scale, finish: index === points.length-1 }))
  const left = Math.max(0, Math.min(...holds.map(hold => hold.x)) - 180)
  const top = Math.max(0, Math.min(...holds.map(hold => hold.y)) - 150)
  const viewBox: Level["viewBox"] = definition.viewBox ?? [left, top,
    Math.max(600, Math.max(...holds.map(hold => hold.x)) + 210 - left),
    Math.max(700, Math.max(...holds.map(hold => hold.y)) + 240 - top)]
  const [leftHand,rightHand,leftFoot,rightFoot] = definition.start ?? [3,3,2,1]
  return { routeId, image: photo?.image ?? `/api/demo-previews/route/${routeId}/wall`,
    width: size[0]*scale, height: size[1]*scale, holds, start: {leftHand,rightHand,leftFoot,rightFoot}, viewBox,
    color: definition.color ?? photo?.name.split(" · ")[0] ?? "Marked" }
}
export const PLAYGROUND_LEVELS: readonly Level[] = definitions.map(makeLevel)
export const playgroundLevel = (routeId: string) => PLAYGROUND_LEVELS.find(level => level.routeId === routeId)
export const BLUE_7520 = playgroundLevel("movement-7520-blue")!
